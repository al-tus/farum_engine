import { Mark, mergeAttributes } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";

export interface AiSpanRange {
  from: number;
  to: number;
}

export const AiSpanMark = Mark.create({
  name: "aiSpan",

  // Typing immediately after an AI-generated span continues as normal manual prose
  inclusive: false,

  // Prevent nested aiSpan marks
  excludes: "aiSpan",

  addAttributes() {
    return {
      spanId: {
        default: null,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-span-id"),
        renderHTML: (attributes: { spanId?: string | null }) => {
          if (!attributes.spanId) return {};
          return { "data-span-id": attributes.spanId };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-span-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes({ class: "story-ai-span" }, HTMLAttributes),
      0,
    ];
  },
});

export function getAiSpanIdFromMarks(
  marks: readonly { type: { name: string }; attrs: Record<string, unknown> }[]
): string | null {
  const found = marks.find((m) => m.type.name === "aiSpan");
  const id = found?.attrs?.spanId;
  return typeof id === "string" && id.trim() ? id : null;
}

/**
 * Returns the `spanId` if the cursor position sits strictly inside an `aiSpan` mark.
 * Avoids "sticking" to an AI span when tapping past the end of a paragraph/line.
 */
export function getAiSpanAtPos(state: EditorState, pos: number): string | null {
  const $pos = state.doc.resolve(
    Math.max(0, Math.min(pos, state.doc.content.size))
  );

  // If the cursor sits past the end of a paragraph (no text after it), do NOT stick to the AI span
  const isAtParagraphEnd =
    $pos.parent.isTextblock && $pos.parentOffset === $pos.parent.content.size;
  if (isAtParagraphEnd) {
    return null;
  }

  // Check marks directly at cursor
  const direct = getAiSpanIdFromMarks($pos.marks());
  if (direct) return direct;

  const afterId = $pos.nodeAfter?.isText
    ? getAiSpanIdFromMarks($pos.nodeAfter.marks)
    : null;
  if (afterId) return afterId;

  // Only fall back to nodeBefore when there is also text after it with the same spanId (strictly interior)
  const beforeId = $pos.nodeBefore?.isText
    ? getAiSpanIdFromMarks($pos.nodeBefore.marks)
    : null;
  if (beforeId && afterId && beforeId === afterId) {
    return beforeId;
  }

  return null;
}

/**
 * Finds all text ranges carrying `aiSpan(spanId)` across the chapter document.
 */
export function findAiSpanRanges(doc: PMNode, spanId: string): AiSpanRange[] {
  const ranges: AiSpanRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const id = getAiSpanIdFromMarks(node.marks);
    if (id !== spanId) return;
    const from = pos;
    const to = pos + node.nodeSize;
    const prev = ranges[ranges.length - 1];
    if (prev && prev.to === from) {
      prev.to = to;
    } else {
      ranges.push({ from, to });
    }
  });
  return ranges;
}

/**
 * Returns the bounding `[from, to]` covering the entire `aiSpan(spanId)` in the document.
 */
export function getAiSpanBounds(
  doc: PMNode,
  spanId: string
): AiSpanRange | null {
  const ranges = findAiSpanRanges(doc, spanId);
  if (ranges.length === 0) return null;
  return {
    from: ranges[0].from,
    to: ranges[ranges.length - 1].to,
  };
}
