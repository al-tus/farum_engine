import type { JSONContent } from "@tiptap/core";
import { markdownProseToParagraphNodes } from "../components/story/editor/markdownToProseMirror";

export type StoryImportFormat = "txt" | "md" | "docx" | "pdf";

export interface ParsedStoryChapter {
  title: string;
  paragraphs: string[];
  wordCount: number;
}

export interface ParsedStoryDocument {
  title: string;
  format: StoryImportFormat;
  fileName: string;
  chapters: ParsedStoryChapter[];
  totalWords: number;
  warnings: string[];
}

const CHAPTER_HEADING_RE =
  /^(глава|часть|пролог|эпилог|интерлюдия|акт|книга|chapter|part|prologue|epilogue|interlude|act|book)(?:\s+[\dIVXLCDM]+|\b)(?:[.:—–-]\s*.*)?$/i;

function countWords(paragraphs: string[]): number {
  let count = 0;
  for (const p of paragraphs) {
    const tokens = p
      .replace(/[*_`>#]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    count += tokens.length;
  }
  return count;
}

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.(txt|md|markdown|docx|pdf)$/i, "").trim() || "Импортированная история";
}

export function detectStoryImportFormat(file: File): StoryImportFormat {
  const lowerName = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();

  if (lowerName.endsWith(".docx") || mime.includes("wordprocessingml")) {
    return "docx";
  }
  if (lowerName.endsWith(".pdf") || mime === "application/pdf") {
    return "pdf";
  }
  if (
    lowerName.endsWith(".md") ||
    lowerName.endsWith(".markdown") ||
    mime === "text/markdown"
  ) {
    return "md";
  }
  if (lowerName.endsWith(".txt") || mime.startsWith("text/")) {
    return "txt";
  }

  throw new Error(
    "Неподдерживаемый формат файла. Поддерживаются TXT, Markdown (.md), Word (.docx) и PDF (.pdf)."
  );
}

function looksLikeChapterLine(line: string): boolean {
  const trimmed = line.replace(/^[*_]+|[*_]+$/g, "").trim();
  if (!trimmed || trimmed.length > 110) return false;
  if (/[;,!?]$/.test(trimmed)) return false;
  return CHAPTER_HEADING_RE.test(trimmed);
}

function cleanHeadingText(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/, "")
    .replace(/^\*{1,3}(.+?)\*{1,3}$/, "$1")
    .replace(/^_{1,2}(.+?)_{1,2}$/, "$1")
    .trim();
}

function finalizeChapters(
  rawChapters: Array<{ title: string; paragraphs: string[] }>
): ParsedStoryChapter[] {
  const nonEmpty = rawChapters.filter((ch) => ch.paragraphs.length > 0);
  if (nonEmpty.length === 0) return [];
  return nonEmpty.map((ch, idx) => ({
    title: ch.title.trim() || `Глава ${idx + 1}`,
    paragraphs: ch.paragraphs,
    wordCount: countWords(ch.paragraphs),
  }));
}

function splitPlainOrMarkdownText(
  rawText: string,
  defaultTitle: string,
  isMarkdown: boolean
): { title: string; chapters: ParsedStoryChapter[] } {
  const normalized = rawText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  let detectedTitle = defaultTitle;
  const chapters: Array<{ title: string; paragraphs: string[] }> = [];
  let current: { title: string; paragraphs: string[] } | null = null;

  const ensureChapter = () => {
    if (!current) {
      current = { title: "Глава 1", paragraphs: [] };
      chapters.push(current);
    }
    return current;
  };

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];

    // Skip decorative underline lines like "======" right after title
    if (/^[=]{4,}$/.test(block)) {
      continue;
    }

    const lines = block.split("\n").map((l) => l.trim());
    const firstLine = lines[0] ?? "";

    // Check Markdown headings (# / ## / ###)
    const mdHeadingMatch = isMarkdown ? firstLine.match(/^(#{1,3})\s+(.+)$/) : null;
    if (mdHeadingMatch) {
      const level = mdHeadingMatch[1].length;
      const headingText = cleanHeadingText(mdHeadingMatch[2]);
      const restBody = lines.slice(1).join("\n").trim();

      // Top-level `# Book Title` before any content becomes the Story title
      if (
        level === 1 &&
        i === 0 &&
        !looksLikeChapterLine(headingText) &&
        blocks.length > 1
      ) {
        detectedTitle = headingText;
        if (restBody) {
          ensureChapter().paragraphs.push(restBody);
        }
        continue;
      }

      current = { title: headingText, paragraphs: [] };
      chapters.push(current);
      if (restBody) {
        current.paragraphs.push(restBody);
      }
      continue;
    }

    // Check explicit chapter title line (`Глава 1...`, `Chapter 1...`, `Пролог`, `Эпилог`)
    if (looksLikeChapterLine(firstLine)) {
      const headingText = cleanHeadingText(firstLine);
      const restBody = lines.slice(1).join("\n").trim();
      current = { title: headingText, paragraphs: [] };
      chapters.push(current);
      if (restBody) {
        current.paragraphs.push(restBody);
      }
      continue;
    }

    // Check if first single short line in a TXT file is followed by `======`
    if (
      i === 0 &&
      lines.length === 1 &&
      firstLine.length <= 90 &&
      blocks[1] &&
      /^[=]{4,}$/.test(blocks[1])
    ) {
      detectedTitle = firstLine;
      continue;
    }

    // Normalize blockquote prefix in Markdown so prose stays clean
    const cleanedBlock = isMarkdown
      ? block.replace(/^>\s?/gm, "").trim()
      : block;

    if (cleanedBlock) {
      ensureChapter().paragraphs.push(cleanedBlock);
    }
  }

  return {
    title: detectedTitle,
    chapters: finalizeChapters(chapters),
  };
}

function serializeHtmlInlineToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? "").replace(/\u00A0/g, " ");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === "br") return "\n";

  let inner = "";
  el.childNodes.forEach((child) => {
    inner += serializeHtmlInlineToMarkdown(child);
  });

  if (!inner) return "";

  if (tag === "strong" || tag === "b") {
    const trimmed = inner.trim();
    if (!trimmed) return inner;
    return inner.replace(trimmed, `**${trimmed}**`);
  }
  if (tag === "em" || tag === "i") {
    const trimmed = inner.trim();
    if (!trimmed) return inner;
    return inner.replace(trimmed, `*${trimmed}*`);
  }

  return inner;
}

async function parseDocxFile(
  file: File,
  defaultTitle: string
): Promise<{ title: string; chapters: ParsedStoryChapter[]; warnings: string[] }> {
  const mammothMod = await import("mammoth/mammoth.browser");
  const mammoth = ((
    mammothMod as unknown as {
      default?: {
        convertToHtml: (input: {
          arrayBuffer: ArrayBuffer;
        }) => Promise<{ value: string }>;
      };
    }
  ).default ?? mammothMod) as {
    convertToHtml: (input: {
      arrayBuffer: ArrayBuffer;
    }) => Promise<{ value: string }>;
  };

  const arrayBuffer = await file.arrayBuffer();
  const res = await mammoth.convertToHtml({ arrayBuffer });
  const html = res.value || "";

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  let detectedTitle = defaultTitle;
  const chapters: Array<{ title: string; paragraphs: string[] }> = [];
  let current: { title: string; paragraphs: string[] } | null = null;
  let seenAnyBody = false;

  const ensureChapter = () => {
    if (!current) {
      current = { title: "Глава 1", paragraphs: [] };
      chapters.push(current);
    }
    return current;
  };

  const walkBlockContainer = (container: Element) => {
    for (const child of Array.from(container.children)) {
      const tag = child.tagName.toLowerCase();

      if (tag === "h1" || tag === "h2" || tag === "h3") {
        const headingText = (child.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!headingText) continue;

        if (
          tag === "h1" &&
          !seenAnyBody &&
          chapters.length === 0 &&
          !looksLikeChapterLine(headingText)
        ) {
          detectedTitle = headingText;
          continue;
        }

        current = { title: headingText, paragraphs: [] };
        chapters.push(current);
        continue;
      }

      if (tag === "hr") {
        ensureChapter().paragraphs.push("* * *");
        seenAnyBody = true;
        continue;
      }

      if (tag === "ul" || tag === "ol") {
        for (const li of Array.from(child.querySelectorAll(":scope > li"))) {
          const text = serializeHtmlInlineToMarkdown(li).trim();
          if (text) {
            ensureChapter().paragraphs.push(text);
            seenAnyBody = true;
          }
        }
        continue;
      }

      if (tag === "blockquote" || tag === "div" || tag === "section") {
        if (child.children.length > 0) {
          walkBlockContainer(child);
        } else {
          const text = serializeHtmlInlineToMarkdown(child).trim();
          if (text) {
            ensureChapter().paragraphs.push(text);
            seenAnyBody = true;
          }
        }
        continue;
      }

      if (tag === "p" || tag === "h4" || tag === "h5" || tag === "h6") {
        const rawText = (child.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!rawText) continue;

        if (looksLikeChapterLine(rawText)) {
          current = { title: cleanHeadingText(rawText), paragraphs: [] };
          chapters.push(current);
          continue;
        }

        const mdText = serializeHtmlInlineToMarkdown(child)
          .replace(/[ \t]+\n/g, "\n")
          .replace(/\n[ \t]+/g, "\n")
          .trim();
        if (mdText) {
          ensureChapter().paragraphs.push(mdText);
          seenAnyBody = true;
        }
      }
    }
  };

  walkBlockContainer(doc.body);

  return {
    title: detectedTitle,
    chapters: finalizeChapters(chapters),
    warnings: [],
  };
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  height?: number;
  hasEOL?: boolean;
}

function isStandalonePageNumberLine(line: string): boolean {
  const trimmed = line.trim();
  return /^[-—–\s]*\d{1,4}(?:\s*\/\s*\d{1,4})?[-—–\s]*$/.test(trimmed);
}

async function parsePdfFile(
  file: File,
  defaultTitle: string
): Promise<{ title: string; chapters: ParsedStoryChapter[]; warnings: string[] }> {
  const [pdfjs, workerUrlMod] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);

  if (workerUrlMod?.default) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;

  const pageParagraphs: string[] = [];
  let totalRawChars = 0;

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const rawItems = (textContent.items as PdfTextItemLike[]).filter(
        (item) => typeof item.str === "string" && item.str.length > 0
      );

      if (rawItems.length === 0) continue;

      // Group items into visual lines by Y coordinate
      const lines: Array<{ y: number; x: number; height: number; text: string }> =
        [];

      for (const item of rawItems) {
        const str = item.str ?? "";
        const x = item.transform?.[4] ?? 0;
        const y = item.transform?.[5] ?? 0;
        const height = Math.abs(item.height || item.transform?.[0] || 11);

        const lastLine = lines[lines.length - 1];
        if (lastLine && Math.abs(lastLine.y - y) <= Math.max(2.5, height * 0.45)) {
          // Join on same line with smart spacing
          const needsSpace =
            lastLine.text.length > 0 &&
            !lastLine.text.endsWith(" ") &&
            !str.startsWith(" ");
          lastLine.text += needsSpace ? ` ${str}` : str;
        } else {
          lines.push({ y, x, height, text: str });
        }
      }

      const cleanedLines = lines
        .map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() }))
        .filter((l) => l.text.length > 0);

      if (cleanedLines.length === 0) continue;

      // Strip trivial page number footer/header on multi-page PDFs
      if (pdf.numPages > 1) {
        if (
          cleanedLines.length > 1 &&
          isStandalonePageNumberLine(cleanedLines[cleanedLines.length - 1].text)
        ) {
          cleanedLines.pop();
        }
        if (
          cleanedLines.length > 1 &&
          isStandalonePageNumberLine(cleanedLines[0].text)
        ) {
          cleanedLines.shift();
        }
      }

      // Estimate typical vertical line step for paragraph gap detection
      const deltas: number[] = [];
      for (let i = 1; i < cleanedLines.length; i++) {
        const dy = Math.abs(cleanedLines[i - 1].y - cleanedLines[i].y);
        if (dy > 2 && dy < 60) deltas.push(dy);
      }
      deltas.sort((a, b) => a - b);
      const medianStep =
        deltas.length > 0 ? deltas[Math.floor(deltas.length / 2)] : 14;
      const minX = cleanedLines.reduce((acc, l) => Math.min(acc, l.x), Infinity);

      let buf = "";
      const flushBuf = () => {
        const trimmed = buf.trim();
        if (trimmed) {
          pageParagraphs.push(trimmed);
          totalRawChars += trimmed.length;
        }
        buf = "";
      };

      for (let i = 0; i < cleanedLines.length; i++) {
        const line = cleanedLines[i];
        const prev = i > 0 ? cleanedLines[i - 1] : null;

        const isHeading = looksLikeChapterLine(line.text);
        const gap = prev ? Math.abs(prev.y - line.y) : 0;
        const isLargeGap = prev !== null && gap > medianStep * 1.48;
        const isIndentedNewPara =
          prev !== null &&
          line.x - minX > 10 &&
          /[.!?»"…]$/.test(prev.text);

        if (isHeading) {
          flushBuf();
          pageParagraphs.push(line.text);
          totalRawChars += line.text.length;
          continue;
        }

        if (isLargeGap || isIndentedNewPara) {
          flushBuf();
        }

        if (!buf) {
          buf = line.text;
        } else if (/[A-Za-zА-Яа-яЁё]-$/.test(buf)) {
          // De-hyphenate wrapped words across PDF lines
          buf = buf.slice(0, -1) + line.text;
        } else {
          buf += " " + line.text;
        }
      }
      flushBuf();
    }
  } finally {
    await loadingTask.destroy();
  }

  if (totalRawChars < 5) {
    throw new Error(
      "В этом PDF нет текстового слоя (похоже, это скан или изображения). Импорт поддерживает PDF с выделяемым текстом."
    );
  }

  const combinedText = pageParagraphs.join("\n\n");
  const { title, chapters } = splitPlainOrMarkdownText(
    combinedText,
    defaultTitle,
    false
  );

  const warnings: string[] = [];
  if (pdf.numPages > 1) {
    warnings.push(`Извлечён текст со всех ${pdf.numPages} стр. PDF.`);
  }

  return { title, chapters, warnings };
}

export async function parseStoryImportFile(
  file: File
): Promise<ParsedStoryDocument> {
  const format = detectStoryImportFormat(file);
  const defaultTitle = stripFileExtension(file.name);

  let title = defaultTitle;
  let chapters: ParsedStoryChapter[] = [];
  const warnings: string[] = [];

  if (format === "txt" || format === "md") {
    const text = await file.text();
    const parsed = splitPlainOrMarkdownText(text, defaultTitle, format === "md");
    title = parsed.title;
    chapters = parsed.chapters;
  } else if (format === "docx") {
    const parsed = await parseDocxFile(file, defaultTitle);
    title = parsed.title;
    chapters = parsed.chapters;
    warnings.push(...parsed.warnings);
  } else if (format === "pdf") {
    const parsed = await parsePdfFile(file, defaultTitle);
    title = parsed.title;
    chapters = parsed.chapters;
    warnings.push(...parsed.warnings);
  }

  if (chapters.length === 0) {
    throw new Error("Файл пустой или не содержит распознаваемого текста.");
  }

  const totalWords = chapters.reduce((sum, ch) => sum + ch.wordCount, 0);

  return {
    title,
    format,
    fileName: file.name,
    chapters,
    totalWords,
    warnings,
  };
}

export function mergeChaptersIntoSingle(
  chapters: ParsedStoryChapter[],
  fallbackTitle = "Глава 1"
): ParsedStoryChapter {
  const paragraphs: string[] = [];
  chapters.forEach((ch, idx) => {
    if (idx > 0 && ch.title.trim()) {
      paragraphs.push(`* * *`);
    }
    paragraphs.push(...ch.paragraphs);
  });
  return {
    title: chapters[0]?.title?.trim() || fallbackTitle,
    paragraphs,
    wordCount: countWords(paragraphs),
  };
}

/**
 * Builds ProseMirror JSON + plain text from imported paragraphs (preserving *italic*, **bold**, and `* * *` dividers).
 */
export function buildChapterDocFromParagraphs(paragraphs: string[]): {
  documentJson: string;
  documentText: string;
  contentNodes: JSONContent[];
} {
  const contentNodes: JSONContent[] = [];
  const plainBlocks: string[] = [];

  for (const raw of paragraphs) {
    const trimmed = raw.replace(/\r\n/g, "\n").trim();
    if (!trimmed) continue;

    if (/^(\*\s*\*\s*\*|-{3,}|—{3,})$/.test(trimmed)) {
      contentNodes.push({ type: "horizontalRule" });
      plainBlocks.push("* * *");
      continue;
    }

    const nodes = markdownProseToParagraphNodes(trimmed, null);
    contentNodes.push(...nodes);
    plainBlocks.push(trimmed.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1"));
  }

  if (contentNodes.length === 0) {
    contentNodes.push({ type: "paragraph" });
  }

  const doc: JSONContent = {
    type: "doc",
    content: contentNodes,
  };

  return {
    documentJson: JSON.stringify(doc),
    documentText: plainBlocks.join("\n\n").trim(),
    contentNodes,
  };
}
