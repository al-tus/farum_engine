import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { getInitials } from "../../lib/format";

interface CharacterAvatarProps {
  name: string;
  avatarPath?: string | null;
  size?: "xs" | "compact" | "sm" | "md" | "lg";
  active?: boolean;
}

const SIZE_CLASSES = {
  xs: "w-5 h-5 text-[11px] rounded-[var(--radius-xs)]",
  compact: "w-[26px] h-[26px] text-[11px] rounded-[var(--radius-sm)]",
  sm: "w-8 h-8 text-[11px] rounded-[var(--radius-sm)]",
  md: "w-10 h-10 text-[13px] rounded-[var(--radius-sm)]",
  lg: "w-12 h-12 text-[14px] rounded-[var(--radius-md)]",
};

export function CharacterAvatar({
  name,
  avatarPath,
  size = "sm",
  active = false,
}: CharacterAvatarProps) {
  const avatarUrl = useAvatarUrl(avatarPath);
  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={[
          sizeClass,
          "object-cover shrink-0 border border-hairline bg-recessed select-none",
        ].join(" ")}
        draggable={false}
      />
    );
  }

  return (
    <div
      className={[
        sizeClass,
        "shrink-0 flex items-center justify-center font-medium border transition-colors duration-150 select-none",
        active
          ? "bg-accent-subtle text-accent border-accent/30"
          : "bg-canvas text-secondary border-hairline",
      ].join(" ")}
    >
      {getInitials(name)}
    </div>
  );
}
