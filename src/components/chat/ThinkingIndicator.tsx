import {
  Claude,
  Cohere,
  DeepSeek,
  Gemini,
  Grok,
  Kimi,
  Meta,
  Minimax,
  Mistral,
  OpenAI,
  Perplexity,
  Qwen,
  Zhipu,
} from "@lobehub/icons";
import { ThinkingIcon } from "../ui/Icons";
import { resolveModelBrand, type ModelBrandKey } from "../../lib/modelBrand";

interface ThinkingIndicatorProps {
  modelId?: string | null;
}

function renderBrandIcon(iconKey: ModelBrandKey) {
  const iconProps = {
    size: 15,
    className: "shrink-0",
    "aria-hidden": true as const,
  };

  switch (iconKey) {
    case "deepseek":
      return <DeepSeek {...iconProps} />;
    case "gemini":
      return <Gemini {...iconProps} />;
    case "openai":
      return <OpenAI {...iconProps} />;
    case "claude":
      return <Claude {...iconProps} />;
    case "qwen":
      return <Qwen {...iconProps} />;
    case "llama":
      return <Meta {...iconProps} />;
    case "mistral":
      return <Mistral {...iconProps} />;
    case "grok":
      return <Grok {...iconProps} />;
    case "kimi":
      return <Kimi {...iconProps} />;
    case "glm":
      return <Zhipu {...iconProps} />;
    case "minimax":
      return <Minimax {...iconProps} />;
    case "cohere":
      return <Cohere {...iconProps} />;
    case "perplexity":
      return <Perplexity {...iconProps} />;
    default:
      return (
        <ThinkingIcon
          className="w-[15px] h-[15px] shrink-0"
          strokeWidth={1.6}
          aria-hidden="true"
        />
      );
  }
}

export function ThinkingIndicator({ modelId }: ThinkingIndicatorProps) {
  const { label, iconKey } = resolveModelBrand(modelId);

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 py-1 text-[13px] font-medium select-none"
    >
      <span
        className="thinking-icon-pulse inline-flex shrink-0"
      >
        {renderBrandIcon(iconKey)}
      </span>
      <span className="thinking-shimmer-text">{label} думает...</span>
    </div>
  );
}
