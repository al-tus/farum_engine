import type { Editor, JSONContent } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { findAiSpanRanges, getAiSpanBounds } from "./AiSpanMark";

export const EMPTY_PROSEMIRROR_DOC: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export function parseDocumentJson(raw: string | null | undefined): JSONContent {
  if (!raw || !raw.trim()) return EMPTY_PROSEMIRROR_DOC;
  try {
    const parsed = JSON.parse(raw) as JSONContent;
    if (parsed && parsed.type === "doc" && Array.isArray(parsed.content)) {
      if (parsed.content.length === 0) return EMPTY_PROSEMIRROR_DOC;
      // Ensure there is always a clean trailing empty manual paragraph when the chapter ends
      // with an AI-generated paragraph so users (especially on Android) can tap below and type freely.
      const lastNode = parsed.content[parsed.content.length - 1];
      const lastHasAiMark =
        lastNode?.type === "paragraph" &&
        Array.isArray(lastNode.content) &&
        lastNode.content.length > 0 &&
        lastNode.content.some(
          (child) =>
            Array.isArray(child.marks) &&
            child.marks.some((m) => m.type === "aiSpan")
        );
      if (lastHasAiMark) {
        return {
          ...parsed,
          content: [...parsed.content, { type: "paragraph" }],
        };
      }
      return parsed;
    }
  } catch {
    // Fall back to empty doc
  }
  return EMPTY_PROSEMIRROR_DOC;
}

/**
 * Parses lightweight literary inline markdown (`*italic*`, `**bold**`) into TipTap inline JSON nodes,
 * optionally tagging every text node with `aiSpan(spanId)`.
 */
export function parseInlineMarkdownToJson(
  line: string,
  spanId?: string | null
): JSONContent[] {
  const nodes: JSONContent[] = [];
  const len = line.length;
  let i = 0;
  let plain = "";

  const pushText = (text: string, bold: boolean, italic: boolean) => {
    if (!text) return;
    const marks: Array<{ type: string; attrs?: Record<string, unknown> }> = [];
    if (spanId) {
      marks.push({ type: "aiSpan", attrs: { spanId } });
    }
    if (bold) {
      marks.push({ type: "bold" });
    }
    if (italic) {
      marks.push({ type: "italic" });
    }
    nodes.push(
      marks.length > 0
        ? { type: "text", text, marks }
        : { type: "text", text }
    );
  };

  while (i < len) {
    if (line[i] === "*" && line[i + 1] === "*") {
      const end = line.indexOf("**", i + 2);
      if (end > i + 2) {
        if (plain) {
          pushText(plain, false, false);
          plain = "";
        }
        pushText(line.slice(i + 2, end), true, false);
        i = end + 2;
        continue;
      }
    }
    if (line[i] === "*") {
      const end = line.indexOf("*", i + 1);
      if (end > i + 1) {
        if (plain) {
          pushText(plain, false, false);
          plain = "";
        }
        pushText(line.slice(i + 1, end), false, true);
        i = end + 1;
        continue;
      }
    }
    plain += line[i];
    i += 1;
  }

  if (plain) {
    pushText(plain, false, false);
  }

  return nodes;
}

/**
 * Converts multi-paragraph literary prose into TipTap paragraph JSON nodes (or inline nodes
 * when replacing a sub-sentence selection inside a single paragraph).
 */
export function markdownProseToParagraphNodes(
  prose: string,
  spanId?: string | null
): JSONContent[] {
  const normalized = prose.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const paragraphs: JSONContent[] = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    const lines = trimmed.split("\n");
    const content: JSONContent[] = [];
    lines.forEach((line, idx) => {
      if (idx > 0) {
        content.push({ type: "hardBreak" });
      }
      content.push(...parseInlineMarkdownToJson(line, spanId));
    });
    paragraphs.push(
      content.length > 0
        ? { type: "paragraph", content }
        : { type: "paragraph" }
    );
  }

  return paragraphs;
}

/**
 * Extracts clean plain text with `\n\n` paragraph breaks for persistence (`document_text`),
 * search, summaries, and LLM prompt building.
 */
export function extractDocPlainText(doc: PMNode): string {
  return doc.textBetween(0, doc.content.size, "\n\n", "\n").trim();
}

/**
 * Splits chapter text into `prefixText`, `selectedText`, and `suffixText` around `[from, to]`.
 */
export function extractInfillContext(
  doc: PMNode,
  from: number,
  to: number
): { prefixText: string; selectedText: string; suffixText: string } {
  const size = doc.content.size;
  const safeFrom = Math.max(0, Math.min(from, size));
  const safeTo = Math.max(safeFrom, Math.min(to, size));

  return {
    prefixText: doc.textBetween(0, safeFrom, "\n\n", "\n").trim(),
    selectedText: doc.textBetween(safeFrom, safeTo, "\n\n", "\n").trim(),
    suffixText: doc.textBetween(safeTo, size, "\n\n", "\n").trim(),
  };
}

/**
 * Replaces an exact `[from, to]` range atomically in a single TipTap/ProseMirror transaction
 * (so one `Ctrl+Z` undoes the entire AI generation cleanly!).
 * Automatically chooses inline insertion when replacing a partial span inside one paragraph
 * with single-paragraph output, or paragraph blocks when multi-paragraph/full-paragraph.
 */
export function commitProseReplacement(
  editor: Editor,
  from: number,
  to: number,
  prose: string,
  spanId?: string | null
): void {
  const normalized = prose.replace(/\r\n/g, "\n").trim();
  if (!normalized) return;

  const doc = editor.state.doc;
  const safeFrom = Math.max(0, Math.min(from, doc.content.size));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
  const $from = doc.resolve(safeFrom);
  const $to = doc.resolve(safeTo);

  const isSingleParagraphSelection =
    $from.sameParent($to) && $from.parent.type.name === "paragraph";
  const isSingleParagraphOutput = !normalized.includes("\n\n");
  const isPartialInlineSelection =
    isSingleParagraphSelection &&
    ($from.parentOffset > 0 || $to.parentOffset < $to.parent.content.size);

  if (isPartialInlineSelection && isSingleParagraphOutput) {
    const lines = normalized.split("\n");
    const inlineContent: JSONContent[] = [];
    lines.forEach((line, idx) => {
      if (idx > 0) inlineContent.push({ type: "hardBreak" });
      inlineContent.push(...parseInlineMarkdownToJson(line, spanId));
    });
    editor
      .chain()
      .focus()
      .insertContentAt({ from: safeFrom, to: safeTo }, inlineContent, {
        updateSelection: true,
      })
      .run();
    return;
  }

  const paragraphNodes = markdownProseToParagraphNodes(normalized, spanId);
  if (paragraphNodes.length === 0) return;

  // When inserting an AI span at the very end of the document, append an empty manual paragraph
  // underneath so the user can always tap below and continue writing manually without sticking to the AI span.
  const isAtDocEnd = safeTo >= doc.content.size - 1;
  const contentToInsert: JSONContent[] =
    spanId && isAtDocEnd
      ? [...paragraphNodes, { type: "paragraph" }]
      : paragraphNodes;

  editor
    .chain()
    .focus()
    .insertContentAt({ from: safeFrom, to: safeTo }, contentToInsert, {
      updateSelection: true,
    })
    .run();
}

/**
 * Replaces all text currently marked with `aiSpan(spanId)` with `newProse`.
 * When `keepAiMark` is false (e.g. "Вернуть к сырому биту"), the `aiSpan` mark is removed.
 */
export function replaceAiSpanContent(
  editor: Editor,
  spanId: string,
  newProse: string,
  keepAiMark: boolean
): boolean {
  const bounds = getAiSpanBounds(editor.state.doc, spanId);
  if (!bounds) return false;
  commitProseReplacement(
    editor,
    bounds.from,
    bounds.to,
    newProse,
    keepAiMark ? spanId : null
  );
  return true;
}

/**
 * Strips the `aiSpan(spanId)` mark from the document while keeping the prose intact
 * ("Сделать обычным текстом").
 */
export function flattenAiSpanMark(editor: Editor, spanId: string): boolean {
  const ranges = findAiSpanRanges(editor.state.doc, spanId);
  if (ranges.length === 0) return false;

  const markType = editor.state.schema.marks.aiSpan;
  if (!markType) return false;

  const tr = editor.state.tr;
  for (const r of ranges) {
    tr.removeMark(r.from, r.to, markType);
  }
  editor.view.dispatch(tr);
  return true;
}
