import { useEffect, useState } from "react";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";

const FALLBACK_GRADIENTS: readonly string[] = [
  "linear-gradient(155deg, color-mix(in srgb, var(--bg-elevated) 92%, var(--accent) 8%) 0%, var(--bg-surface) 52%, var(--bg-recessed) 100%)",
  "linear-gradient(155deg, color-mix(in srgb, var(--bg-elevated) 94%, var(--text-primary) 6%) 0%, var(--bg-surface) 52%, var(--bg-recessed) 100%)",
  "linear-gradient(155deg, color-mix(in srgb, var(--bg-elevated) 90%, var(--xray-pinned) 10%) 0%, var(--bg-surface) 52%, var(--bg-recessed) 100%)",
  "linear-gradient(155deg, color-mix(in srgb, var(--bg-elevated) 90%, var(--xray-lore) 10%) 0%, var(--bg-surface) 52%, var(--bg-recessed) 100%)",
  "linear-gradient(155deg, color-mix(in srgb, var(--bg-elevated) 88%, var(--xray-scenes) 12%) 0%, var(--bg-surface) 52%, var(--bg-recessed) 100%)",
  "linear-gradient(155deg, color-mix(in srgb, var(--bg-elevated) 90%, var(--xray-world-state) 10%) 0%, var(--bg-surface) 52%, var(--bg-recessed) 100%)",
];

export function getPersonaGradient(seed: string): string {
  const normalized = seed.trim() || "persona";
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_GRADIENTS[hash % FALLBACK_GRADIENTS.length];
}

export function getPersonaInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "П";
  return Array.from(trimmed)[0]?.toUpperCase() ?? "П";
}

interface PersonaAvatarCircleProps {
  name: string;
  avatarPath?: string | null;
  previewUrl?: string | null;
  size?: "xs" | "sm" | "md";
  className?: string;
}

const CIRCLE_SIZE: Record<"xs" | "sm" | "md", string> = {
  xs: "w-6 h-6 text-[11px]",
  sm: "w-7 h-7 text-[12px]",
  md: "w-8 h-8 text-[12px]",
};

export function PersonaAvatarCircle({
  name,
  avatarPath,
  previewUrl,
  size = "sm",
  className = "",
}: PersonaAvatarCircleProps) {
  const loadedUrl = useAvatarUrl(previewUrl ? null : avatarPath);
  const src = previewUrl || loadedUrl;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showImage = Boolean(src && !imgFailed);
  const initial = getPersonaInitial(name);

  return (
    <span
      className={[
        "relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 select-none border border-hairline",
        CIRCLE_SIZE[size],
        className,
      ].join(" ")}
      style={
        showImage
          ? undefined
          : { backgroundImage: getPersonaGradient(name) }
      }
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-[50%_22%]"
          draggable={false}
        />
      ) : (
        <span className="font-medium tracking-tight text-primary leading-none">
          {initial}
        </span>
      )}
    </span>
  );
}

interface PersonaPortraitCardVisualProps {
  name: string;
  avatarPath?: string | null;
  previewUrl?: string | null;
  compactLabel?: boolean;
  showLabel?: boolean;
  hideLabelOnGroupHover?: boolean;
}

export function PersonaPortraitCardVisual({
  name,
  avatarPath,
  previewUrl,
  compactLabel = false,
  showLabel = true,
  hideLabelOnGroupHover = false,
}: PersonaPortraitCardVisualProps) {
  const loadedUrl = useAvatarUrl(previewUrl ? null : avatarPath);
  const src = previewUrl || loadedUrl;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showImage = Boolean(src && !imgFailed);
  const displayName = name.trim() || "Без имени";

  if (showImage) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-recessed">
        <img
          src={src ?? undefined}
          alt={displayName}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-[50%_22%] select-none"
          draggable={false}
        />
        {showLabel && (
          <>
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-14"
              style={{
                background:
                  "linear-gradient(to top, rgba(5,5,5,0.92) 0%, rgba(5,5,5,0.52) 55%, rgba(5,5,5,0) 100%)",
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 px-2 pb-1.5 pt-4">
              <div
                className={[
                  "font-medium text-white leading-tight truncate scrim-text-shadow",
                  compactLabel ? "text-[11px]" : "text-[12.5px]",
                ].join(" ")}
              >
                {displayName}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-full flex items-center justify-center px-2 py-6 text-center overflow-hidden select-none"
      style={{ backgroundImage: getPersonaGradient(displayName) }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(circle at 50% 28%, color-mix(in srgb, var(--text-primary) 6%, transparent) 0%, transparent 65%)",
        }}
      />
      {showLabel && (
        <span
          className={[
            "relative z-10 max-w-full font-medium text-primary leading-[1.3] line-clamp-3 break-normal [overflow-wrap:normal] text-ellipsis overflow-hidden",
            hideLabelOnGroupHover
              ? "transition-opacity duration-150 can-hover:group-hover:opacity-0 group-focus-visible:opacity-0"
              : "",
            compactLabel ? "text-[12px]" : "text-[13px]",
          ].join(" ")}
        >
          {displayName}
        </span>
      )}
    </div>
  );
}
