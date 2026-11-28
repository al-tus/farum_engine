import type { GenerationSettings, SamplerKey } from "../types";

const KNOWN_SAMPLER_KEYS: SamplerKey[] = [
  "frequency_penalty",
  "presence_penalty",
  "min_p",
  "top_k",
  "top_p",
  "repetition_penalty",
  "temperature",
  "max_tokens",
];

const UNSUPPORTED_HINT_REGEX =
  /(declares\s+[a-z_]+|no_worker_supports_features|unsupported\s+parameter|unrecognized\s+request\s+argument|unknown\s+field|extra_forbidden|invalid\s+parameter|not\s+supported)/i;

export function detectUnsupportedSampler(
  errorMessage: string,
  generation: GenerationSettings
): SamplerKey | null {
  if (!errorMessage) return null;

  // Direct "declares <param>" pattern (e.g. AI Horde)
  const declaresMatch = errorMessage.match(
    /declares\s+(frequency_penalty|presence_penalty|min_p|top_k|top_p|repetition_penalty|temperature|max_tokens)/i
  );
  if (declaresMatch) {
    const key = declaresMatch[1].toLowerCase() as SamplerKey;
    if (generation[key]?.enabled) {
      return key;
    }
  }

  if (!UNSUPPORTED_HINT_REGEX.test(errorMessage)) {
    return null;
  }

  const lower = errorMessage.toLowerCase();
  for (const key of KNOWN_SAMPLER_KEYS) {
    if (!generation[key]?.enabled) continue;
    const spaced = key.replace(/_/g, " ");
    const pattern = new RegExp(`\\b(${key}|${spaced})\\b`, "i");
    if (pattern.test(lower)) {
      return key;
    }
  }

  return null;
}
