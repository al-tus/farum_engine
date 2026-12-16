import type { JSONContent } from "@tiptap/core";
import type { Scene } from "../types";
import {
  exportBinaryFile,
  exportTextFile,
  type ExportFileResult,
} from "./fileExport";

export type StoryExportFormat = "txt" | "md" | "docx" | "pdf";
export type StoryExportScope = "all" | "chapter";

export interface StoryExportOptions {
  title: string;
  synopsis?: string;
  scenes: Scene[];
  format: StoryExportFormat;
  scope: StoryExportScope;
  chapterSceneId?: string;
  includeSynopsis?: boolean;
}

export interface StoryExportOutcome {
  result: ExportFileResult;
  fileName: string;
}

interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  isBreak?: boolean;
}

type StructuredBlock =
  | { kind: "paragraph"; runs: InlineRun[]; isQuote?: boolean }
  | { kind: "divider" };

interface StructuredChapter {
  orderIndex: number;
  heading: string;
  blocks: StructuredBlock[];
}

function sanitizeFileName(raw: string, fallback = "story"): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

function formatChapterHeading(scene: Scene): string {
  const title = scene.title.trim();
  if (!title) return `Глава ${scene.orderIndex}`;
  if (/^(глава|часть|пролог|эпилог|chapter|part|prologue|epilogue)\b/i.test(title)) {
    return title;
  }
  return `Глава ${scene.orderIndex}. ${title}`;
}

function parsePlainInlineRuns(line: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let i = 0;
  let plain = "";

  const flushPlain = () => {
    if (plain) {
      runs.push({ text: plain });
      plain = "";
    }
  };

  while (i < line.length) {
    if (line[i] === "*" && line[i + 1] === "*") {
      const end = line.indexOf("**", i + 2);
      if (end > i + 2) {
        flushPlain();
        runs.push({ text: line.slice(i + 2, end), bold: true });
        i = end + 2;
        continue;
      }
    }
    if (line[i] === "*") {
      const end = line.indexOf("*", i + 1);
      if (end > i + 1) {
        flushPlain();
        runs.push({ text: line.slice(i + 1, end), italic: true });
        i = end + 1;
        continue;
      }
    }
    plain += line[i];
    i += 1;
  }
  flushPlain();
  return runs;
}

function collectInlineRuns(nodes: JSONContent[] | undefined): InlineRun[] {
  if (!Array.isArray(nodes)) return [];
  const runs: InlineRun[] = [];

  for (const node of nodes) {
    if (node.type === "hardBreak") {
      runs.push({ text: "\n", isBreak: true });
      continue;
    }
    if (node.type === "text" && typeof node.text === "string" && node.text.length > 0) {
      const marks = Array.isArray(node.marks) ? node.marks : [];
      const bold = marks.some((m) => m.type === "bold");
      const italic = marks.some((m) => m.type === "italic");
      runs.push({
        text: node.text,
        bold: bold || undefined,
        italic: italic || undefined,
      });
      continue;
    }
    if (Array.isArray(node.content)) {
      runs.push(...collectInlineRuns(node.content));
    }
  }

  return runs;
}

function runsHaveVisibleText(runs: InlineRun[]): boolean {
  return runs.some((r) => !r.isBreak && r.text.trim().length > 0);
}

function extractBlocksFromScene(scene: Scene): StructuredBlock[] {
  const blocks: StructuredBlock[] = [];

  if (scene.documentJson && scene.documentJson.trim()) {
    try {
      const parsed = JSON.parse(scene.documentJson) as JSONContent;
      if (parsed && parsed.type === "doc" && Array.isArray(parsed.content)) {
        for (const node of parsed.content) {
          if (node.type === "horizontalRule") {
            blocks.push({ kind: "divider" });
          } else if (node.type === "blockquote" && Array.isArray(node.content)) {
            for (const child of node.content) {
              if (child.type === "paragraph") {
                const runs = collectInlineRuns(child.content);
                if (runsHaveVisibleText(runs)) {
                  blocks.push({ kind: "paragraph", runs, isQuote: true });
                }
              }
            }
          } else if (node.type === "paragraph") {
            const runs = collectInlineRuns(node.content);
            if (runsHaveVisibleText(runs)) {
              blocks.push({ kind: "paragraph", runs });
            }
          } else if (Array.isArray(node.content)) {
            const runs = collectInlineRuns(node.content);
            if (runsHaveVisibleText(runs)) {
              blocks.push({ kind: "paragraph", runs });
            }
          }
        }
      }
    } catch {
      // Fallback to documentText below
    }
  }

  if (blocks.length > 0) {
    return blocks;
  }

  const fallbackText = (scene.documentText ?? "").replace(/\r\n/g, "\n").trim();
  if (!fallbackText) return [];

  for (const rawBlock of fallbackText.split(/\n{2,}/)) {
    const trimmed = rawBlock.trim();
    if (!trimmed) continue;
    if (/^(\*\s*\*\s*\*|-{3,}|—{3,})$/.test(trimmed)) {
      blocks.push({ kind: "divider" });
      continue;
    }
    const lines = trimmed.split("\n");
    const runs: InlineRun[] = [];
    lines.forEach((line, idx) => {
      if (idx > 0) runs.push({ text: "\n", isBreak: true });
      runs.push(...parsePlainInlineRuns(line));
    });
    if (runsHaveVisibleText(runs)) {
      blocks.push({ kind: "paragraph", runs });
    }
  }

  return blocks;
}

function runsToPlainText(runs: InlineRun[]): string {
  return runs.map((r) => (r.isBreak ? "\n" : r.text)).join("");
}

function runsToMarkdown(runs: InlineRun[]): string {
  return runs
    .map((r) => {
      if (r.isBreak) return "  \n";
      const text = r.text;
      if (r.bold && r.italic) return `***${text}***`;
      if (r.bold) return `**${text}**`;
      if (r.italic) return `*${text}*`;
      return text;
    })
    .join("");
}

function buildTxtContent(
  title: string,
  synopsis: string | undefined,
  chapters: StructuredChapter[],
  isSingleChapter: boolean
): string {
  const parts: string[] = [];

  if (!isSingleChapter) {
    parts.push(title.trim());
    if (synopsis?.trim()) {
      parts.push(synopsis.trim());
    }
    parts.push("=".repeat(Math.min(Math.max(title.trim().length, 16), 48)));
  }

  chapters.forEach((ch, idx) => {
    if (idx > 0) {
      parts.push("");
    }
    parts.push(ch.heading);
    parts.push("");
    if (ch.blocks.length === 0) {
      return;
    }
    for (const block of ch.blocks) {
      if (block.kind === "divider") {
        parts.push("* * *");
      } else {
        const line = runsToPlainText(block.runs);
        parts.push(block.isQuote ? `«${line}»` : line);
      }
    }
  });

  return parts.join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function buildMarkdownContent(
  title: string,
  synopsis: string | undefined,
  chapters: StructuredChapter[],
  isSingleChapter: boolean
): string {
  const parts: string[] = [];

  if (!isSingleChapter) {
    parts.push(`# ${title.trim()}`);
    if (synopsis?.trim()) {
      parts.push(
        synopsis
          .trim()
          .split(/\n+/)
          .map((line) => `> *${line.trim()}*`)
          .join("\n")
      );
    }
  }

  chapters.forEach((ch) => {
    parts.push(isSingleChapter ? `# ${ch.heading}` : `## ${ch.heading}`);
    for (const block of ch.blocks) {
      if (block.kind === "divider") {
        parts.push("---");
      } else {
        const md = runsToMarkdown(block.runs);
        if (block.isQuote) {
          parts.push(
            md
              .split("\n")
              .map((line) => `> ${line}`)
              .join("\n")
          );
        } else {
          parts.push(md);
        }
      }
    }
  });

  return parts.join("\n\n").trim() + "\n";
}

async function buildDocxBlob(
  title: string,
  synopsis: string | undefined,
  chapters: StructuredChapter[],
  isSingleChapter: boolean
): Promise<Blob> {
  const docx = await import("docx");
  const { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } =
    docx;

  const children: InstanceType<typeof Paragraph>[] = [];

  if (!isSingleChapter) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: title.trim(),
            bold: true,
            size: 40,
            font: "Georgia",
          }),
        ],
      })
    );

    if (synopsis?.trim()) {
      children.push(
        new Paragraph({
          spacing: { after: 320 },
          children: [
            new TextRun({
              text: synopsis.trim(),
              italics: true,
              size: 22,
              color: "555555",
              font: "Georgia",
            }),
          ],
        })
      );
    }
  }

  chapters.forEach((ch, chapterIdx) => {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: chapterIdx > 0,
        spacing: { before: chapterIdx === 0 ? 120 : 0, after: 220 },
        children: [
          new TextRun({
            text: ch.heading,
            bold: true,
            size: 30,
            font: "Georgia",
          }),
        ],
      })
    );

    for (const block of ch.blocks) {
      if (block.kind === "divider") {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 200 },
            children: [
              new TextRun({
                text: "*   *   *",
                size: 24,
                color: "666666",
                font: "Georgia",
              }),
            ],
          })
        );
        continue;
      }

      const textRuns = block.runs.map((run) => {
        if (run.isBreak) {
          return new TextRun({ break: 1 });
        }
        return new TextRun({
          text: run.text,
          bold: run.bold,
          italics: run.italic || block.isQuote,
          size: 24,
          font: "Georgia",
        });
      });

      children.push(
        new Paragraph({
          spacing: { after: 160, line: 312 },
          indent: block.isQuote ? { left: 480 } : undefined,
          children: textRuns,
        })
      );
    }
  });

  const doc = new Document({
    creator: "Fatum",
    title: title.trim(),
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

interface PdfMakeRuntime {
  vfs?: Record<string, string>;
  addVirtualFileSystem?: (vfs: Record<string, string>) => void;
  createPdf: (docDef: Record<string, unknown>) => {
    getBlob: (cb?: (blob: Blob) => void) => Promise<Blob> | void;
  };
}

async function buildPdfBlob(
  title: string,
  synopsis: string | undefined,
  chapters: StructuredChapter[],
  isSingleChapter: boolean
): Promise<Blob> {
  const [pdfMakeMod, vfsFontsMod] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);

  const pdfMake = ((pdfMakeMod as unknown as { default?: PdfMakeRuntime })
    .default ?? pdfMakeMod) as unknown as PdfMakeRuntime;
  const vfs = ((vfsFontsMod as unknown as { default?: Record<string, string> })
    .default ?? vfsFontsMod) as unknown as Record<string, string>;

  if (typeof pdfMake.addVirtualFileSystem === "function") {
    pdfMake.addVirtualFileSystem(vfs);
  } else {
    pdfMake.vfs = vfs;
  }

  const content: Array<Record<string, unknown>> = [];

  if (!isSingleChapter) {
    content.push({
      text: title.trim(),
      style: "bookTitle",
      margin: [0, 0, 0, synopsis?.trim() ? 12 : 24],
    });
    if (synopsis?.trim()) {
      content.push({
        text: synopsis.trim(),
        style: "synopsis",
        margin: [0, 0, 0, 26],
      });
    }
  }

  chapters.forEach((ch, chapterIdx) => {
    content.push({
      text: ch.heading,
      style: "chapterTitle",
      pageBreak: chapterIdx > 0 ? "before" : undefined,
      margin: [0, chapterIdx === 0 ? 4 : 0, 0, 14],
    });

    for (const block of ch.blocks) {
      if (block.kind === "divider") {
        content.push({
          text: "*   *   *",
          alignment: "center",
          color: "#666666",
          margin: [0, 10, 0, 10],
        });
        continue;
      }

      const inlineFragments = block.runs.map((run) => {
        if (run.isBreak) return "\n";
        if (!run.bold && !run.italic && !block.isQuote) return run.text;
        return {
          text: run.text,
          bold: Boolean(run.bold),
          italics: Boolean(run.italic || block.isQuote),
        };
      });

      content.push({
        text: inlineFragments,
        style: block.isQuote ? "quote" : "body",
        margin: block.isQuote ? [20, 4, 12, 10] : [0, 0, 0, 9],
      });
    }
  });

  const docDefinition: Record<string, unknown> = {
    info: {
      title: title.trim(),
      creator: "Fatum",
    },
    pageSize: "A4",
    pageMargins: [56, 58, 56, 58],
    defaultStyle: {
      font: "Roboto",
      fontSize: 11.5,
      lineHeight: 1.48,
      color: "#1b1b1e",
    },
    footer: (currentPage: number, pageCount: number) => ({
      text: `${currentPage} / ${pageCount}`,
      alignment: "center",
      fontSize: 9,
      color: "#77777d",
      margin: [0, 18, 0, 0],
    }),
    styles: {
      bookTitle: {
        fontSize: 22,
        bold: true,
        lineHeight: 1.22,
        color: "#111114",
      },
      synopsis: {
        fontSize: 10.5,
        italics: true,
        lineHeight: 1.45,
        color: "#4a4a52",
      },
      chapterTitle: {
        fontSize: 15.5,
        bold: true,
        lineHeight: 1.3,
        color: "#111114",
      },
      body: {
        alignment: "justify",
      },
      quote: {
        italics: true,
        color: "#33333a",
      },
    },
    content,
  };

  const pdfDoc = pdfMake.createPdf(docDefinition);
  return new Promise<Blob>((resolve, reject) => {
    try {
      let settled = false;
      const maybePromise = pdfDoc.getBlob((blob: Blob) => {
        if (!settled) {
          settled = true;
          resolve(blob);
        }
      });
      if (maybePromise && typeof (maybePromise as Promise<Blob>).then === "function") {
        (maybePromise as Promise<Blob>).then(
          (blob) => {
            if (!settled) {
              settled = true;
              resolve(blob);
            }
          },
          (err) => {
            if (!settled) {
              settled = true;
              reject(err);
            }
          }
        );
      }
    } catch (err) {
      reject(err);
    }
  });
}

export async function exportStoryDocument(
  options: StoryExportOptions
): Promise<StoryExportOutcome> {
  const sortedScenes = [...options.scenes].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );

  const targetScenes =
    options.scope === "chapter" && options.chapterSceneId
      ? sortedScenes.filter((s) => s.id === options.chapterSceneId)
      : sortedScenes;

  if (targetScenes.length === 0) {
    throw new Error("Нет глав для экспорта.");
  }

  const isSingleChapter = options.scope === "chapter" && targetScenes.length === 1;
  const chapters: StructuredChapter[] = targetScenes.map((scene) => ({
    orderIndex: scene.orderIndex,
    heading: formatChapterHeading(scene),
    blocks: extractBlocksFromScene(scene),
  }));

  const storyTitle = options.title.trim() || "История";
  const synopsis = options.includeSynopsis ? options.synopsis : undefined;

  const baseName = isSingleChapter
    ? sanitizeFileName(`${storyTitle} — ${chapters[0].heading}`, "chapter")
    : sanitizeFileName(storyTitle, "story");

  switch (options.format) {
    case "txt": {
      const fileName = `${baseName}.txt`;
      const content = buildTxtContent(
        storyTitle,
        synopsis,
        chapters,
        isSingleChapter
      );
      const result = exportTextFile(fileName, content, "text/plain");
      return { result, fileName };
    }
    case "md": {
      const fileName = `${baseName}.md`;
      const content = buildMarkdownContent(
        storyTitle,
        synopsis,
        chapters,
        isSingleChapter
      );
      const result = exportTextFile(fileName, content, "text/markdown");
      return { result, fileName };
    }
    case "docx": {
      const fileName = `${baseName}.docx`;
      const blob = await buildDocxBlob(
        storyTitle,
        synopsis,
        chapters,
        isSingleChapter
      );
      const result = await exportBinaryFile(
        fileName,
        blob,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      return { result, fileName };
    }
    case "pdf": {
      const fileName = `${baseName}.pdf`;
      const blob = await buildPdfBlob(
        storyTitle,
        synopsis,
        chapters,
        isSingleChapter
      );
      const result = await exportBinaryFile(fileName, blob, "application/pdf");
      return { result, fileName };
    }
  }
}
