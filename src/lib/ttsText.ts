import type { TtsFilterMode } from "../types";

const DEFAULT_MAX_CHUNK_CHARS = 360;

/**
 * Strips `<think>...</think>` blocks and markdown syntax so TTS reads natural prose
 * rather than asterisks, backticks, or raw URLs.
 */
function stripThinkAndCode(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, " ")
    .replace(/<think>[\s\S]*$/gi, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ");
}

function cleanMarkdownFormatting(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*([-*+])\s+(?=\S)/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/(^|[\s([{"«])_([^_\n]+)_(?=$|[\s.,!?;:)\]}"»])/g, "$1$2")
    .replace(/[*_`~]/g, "");
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/([!?.,])\1{3,}/g, "$1$1$1")
    .trim();
}

/**
 * Extracts direct speech from RP text in `dialogue_only` mode:
 * - Removes `*action / narration*` spans first.
 * - Keeps Russian dash-prefixed dialogue lines (`— ...` / `– ...`) without author remarks.
 * - Keeps quoted speech (`«...»`, `"..."`, `“...”`).
 */
function extractDialogueOnly(raw: string): string {
  // Unwrap bold (**text** / __text__) first so double asterisks do not break single-asterisk *action* matching
  const withoutActions = raw
    .replace(/\r\n/g, "\n")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/\*[^*\n]+\*/g, " ");

  const segments: string[] = [];
  const lines = withoutActions.split("\n");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Russian literary dash dialogue: "— Вы опоздали, — — Если искали..."
    if (/^[—–-]\s+\S/.test(line)) {
      const cleaned = line
        .replace(/^[—–-]\s+/, "")
        .replace(/\s+[—–]\s+(?=[—–])/g, " ")
        .replace(/\s*[—–]\s*$/g, "")
        .replace(/\s+[—–]\s+/g, " ")
        .trim();
      if (cleaned) {
        segments.push(cleaned);
        continue;
      }
    }

    // Quoted dialogue: «...», "...", “...”
    const quoteRegex = /[«"“]([^»"”\n]{2,})[»"”]/g;
    let match: RegExpExecArray | null;
    while ((match = quoteRegex.exec(line)) !== null) {
      const spoken = match[1].trim();
      if (spoken) {
        segments.push(spoken);
      }
    }
  }

  return normalizeWhitespace(cleanMarkdownFormatting(segments.join("\n")));
}

/**
 * Prepares a display message for speech synthesis according to the user's RP filter mode.
 */
export function prepareTtsText(
  rawText: string,
  filterMode: TtsFilterMode = "all"
): string {
  if (!rawText || !rawText.trim()) return "";
  const base = stripThinkAndCode(rawText);
  if (filterMode === "dialogue_only") {
    return extractDialogueOnly(base);
  }
  return normalizeWhitespace(cleanMarkdownFormatting(base));
}

function splitLongUnit(unit: string, maxChars: number): string[] {
  const trimmed = unit.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  // Try splitting on clause boundaries (; : , —) first
  const parts: string[] = [];
  let remaining = trimmed;

  while (remaining.length > maxChars) {
    const slice = remaining.slice(0, maxChars);
    let breakIdx = -1;

    // Prefer clause boundary in the second half of the slice
    const minClausePos = Math.floor(maxChars * 0.4);
    for (let i = slice.length - 1; i >= minClausePos; i -= 1) {
      const ch = slice[i];
      if (ch === ";" || ch === ":" || ch === "," || ch === "—" || ch === "–") {
        breakIdx = i + 1;
        break;
      }
    }

    // Fallback to last whitespace
    if (breakIdx === -1) {
      const lastSpace = slice.lastIndexOf(" ");
      breakIdx = lastSpace > 0 ? lastSpace : maxChars;
    }

    const head = remaining.slice(0, breakIdx).trim();
    if (head) parts.push(head);
    remaining = remaining.slice(breakIdx).trim();
  }

  if (remaining) parts.push(remaining);
  return parts;
}

/**
 * Splits cleaned text into natural speech chunks (~250–360 chars) along paragraph
 * and sentence boundaries so the first chunk starts speaking quickly while
 * subsequent chunks prefetch in the background.
 */
export function splitTtsChunks(
  cleanText: string,
  maxChunkChars = DEFAULT_MAX_CHUNK_CHARS
): string[] {
  const limit = Math.max(80, maxChunkChars);
  const normalized = normalizeWhitespace(cleanText);
  if (!normalized) return [];

  const chunks: string[] = [];
  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    const rawSentences = para
      .split(/(?<=[.!?…])\s+(?=[A-ZА-ЯЁ0-9«"“—–-])|(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const units: string[] = [];
    for (const sentence of rawSentences) {
      units.push(...splitLongUnit(sentence, limit));
    }

    let current = "";
    for (const unit of units) {
      if (!current) {
        current = unit;
      } else if (current.length + 1 + unit.length <= limit) {
        current = `${current} ${unit}`;
      } else {
        chunks.push(current);
        current = unit;
      }
    }
    if (current) {
      chunks.push(current);
    }
  }

  return chunks;
}
