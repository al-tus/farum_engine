export type ModelBrandKey =
  | "deepseek"
  | "gemini"
  | "openai"
  | "claude"
  | "qwen"
  | "llama"
  | "mistral"
  | "grok"
  | "kimi"
  | "glm"
  | "minimax"
  | "cohere"
  | "perplexity"
  | "generic";

export interface ModelBrandInfo {
  label: string;
  iconKey: ModelBrandKey;
}

const OPENAI_O_SERIES_RE = /(^|[-_/])o[134]([-_.]|$)/i;
const GEMMA_SERIES_RE = /(^|[-_./\s])g[234]([-_./\s]|$)/i;

/**
 * Strips leading provider / resource path prefixes such as `models/`, `model/`,
 * `google/`, `openai/`, `openrouter/.../` so model pills display cleanly.
 */
export function formatModelDisplayName(
  modelId?: string | null,
  fallback = "Локальная модель"
): string {
  const raw = (modelId ?? "").trim();
  if (!raw) return fallback;
  const cleaned = raw.includes("/")
    ? raw.slice(raw.lastIndexOf("/") + 1).trim()
    : raw;
  return cleaned || raw;
}

/**
 * Resolves a canonical brand label and icon key from a model ID,
 * ignoring provider path prefixes (e.g. `openai/`, `openrouter/`) and versions.
 */
export function resolveModelBrand(modelId?: string | null): ModelBrandInfo {
  const raw = (modelId ?? "").trim().toLowerCase();
  if (!raw) {
    return { label: "Модель", iconKey: "generic" };
  }

  const withoutPrefix = raw.includes("/")
    ? raw.slice(raw.lastIndexOf("/") + 1)
    : raw;
  const candidate = withoutPrefix.replace(/[:@].*$/, "");

  if (candidate.includes("deepseek")) {
    return { label: "DeepSeek", iconKey: "deepseek" };
  }
  if (candidate.includes("gemma") || GEMMA_SERIES_RE.test(candidate)) {
    return { label: "Gemma", iconKey: "gemini" };
  }
  if (candidate.includes("gemini")) {
    return { label: "Gemini", iconKey: "gemini" };
  }
  if (candidate.includes("claude")) {
    return { label: "Claude", iconKey: "claude" };
  }
  if (
    candidate.includes("chatgpt") ||
    candidate.includes("gpt") ||
    OPENAI_O_SERIES_RE.test(candidate)
  ) {
    return { label: "ChatGPT", iconKey: "openai" };
  }
  if (candidate.includes("qwen") || candidate.includes("qwq")) {
    return { label: "Qwen", iconKey: "qwen" };
  }
  if (
    candidate.includes("mistral") ||
    candidate.includes("mixtral") ||
    candidate.includes("codestral") ||
    candidate.includes("pixtral")
  ) {
    return { label: "Mistral", iconKey: "mistral" };
  }
  if (candidate.includes("grok")) {
    return { label: "Grok", iconKey: "grok" };
  }
  if (candidate.includes("kimi") || candidate.includes("moonshot")) {
    return { label: "Kimi", iconKey: "kimi" };
  }
  if (candidate.includes("chatglm") || candidate.includes("glm")) {
    return { label: "GLM", iconKey: "glm" };
  }
  if (candidate.includes("minimax")) {
    return { label: "MiniMax", iconKey: "minimax" };
  }
  if (candidate.includes("command-r") || candidate.includes("cohere")) {
    return { label: "Cohere", iconKey: "cohere" };
  }
  if (candidate.includes("perplexity") || candidate.includes("sonar")) {
    return { label: "Perplexity", iconKey: "perplexity" };
  }
  if (candidate.includes("llama")) {
    return { label: "Llama", iconKey: "llama" };
  }

  return { label: "Модель", iconKey: "generic" };
}
