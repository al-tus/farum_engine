import type { SVGProps } from "react";

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
}

function SvgIcon({
  size = 24,
  strokeWidth = 1.5,
  children,
  ...props
}: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function AdventureIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M16 8l-2.6 5.6L8 16l2.6-5.6Z" fill="currentColor" />
    </SvgIcon>
  );
}

export function AiImportIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 4h-.5A2.5 2.5 0 0 0 5 6.5v2.7c0 1.5-.8 2.3-2 2.8 1.2.5 2 1.3 2 2.8v2.7A2.5 2.5 0 0 0 7.5 20H8M16 4h.5A2.5 2.5 0 0 1 19 6.5v2.7c0 1.5.8 2.3 2 2.8-1.2.5-2 1.3-2 2.8v2.7a2.5 2.5 0 0 1-2.5 2.5H16" />
      <path d="M10 10v4M14 10v4" />
    </SvgIcon>
  );
}

export function AppearanceIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path
        d="M18.364 5.636A9 9 0 0 1 5.636 18.364Z"
        fill="var(--accent)"
        stroke="none"
      />
      <circle cx="12" cy="12" r="9" />
    </SvgIcon>
  );
}

export function AssistantsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 4h8a5 5 0 0 1 5 5v4a5 5 0 0 1-5 5h-4l-4 3v-3a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5Z" />
      <path d="M9.5 9.5v3M14.5 9.5v3" />
    </SvgIcon>
  );
}

export function CharacterIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5a7.5 6.5 0 0 1 15 0" />
    </SvgIcon>
  );
}

export function CharacterPanelIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="4.5" />
      <path d="M16.5 8.5v7" />
    </SvgIcon>
  );
}

export function CharacterSettingsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="10" cy="7.5" r="3.75" />
      <path d="M3 20a7 6 0 0 1 8-5.9M12.5 18.5h2.75M19.75 18.5h1.75" />
      <circle cx="17.5" cy="18.5" r="2.25" />
    </SvgIcon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 9.5l5 5 5-5" />
    </SvgIcon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M9.5 7l5 5-5 5" />
    </SvgIcon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 7l10 10M17 7 7 17" />
    </SvgIcon>
  );
}

export function ConnectionsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M2 12h2M9.5 6v12H9a5 5 0 0 1-5-5v-2a5 5 0 0 1 5-5ZM9.5 9.5h2M9.5 14.5h2" />
      <path d="M22 12h-2M14.5 6v12h.5a5 5 0 0 0 5-5v-2a5 5 0 0 0-5-5Z" />
    </SvgIcon>
  );
}

export function ContextIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="4" y="3" width="16" height="18" rx="4.5" />
      <rect
        x="7"
        y="11.5"
        width="10"
        height="6.5"
        rx="1.75"
        fill="currentColor"
        stroke="none"
      />
    </SvgIcon>
  );
}

export function ContinueIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 7.2v9.6c0 .9 1 1.4 1.7.8l5.6-4.8a1.05 1.05 0 0 0 0-1.6L5.7 6.4C5 5.8 4 6.3 4 7.2ZM12.5 7.2v9.6c0 .9 1 1.4 1.7.8l5.6-4.8a1.05 1.05 0 0 0 0-1.6L14.2 6.4C13.5 5.8 12.5 6.3 12.5 7.2Z" />
    </SvgIcon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="8.5" y="8.5" width="12" height="12" rx="3.5" />
      <path d="M5.5 15.5a2.6 2.6 0 0 1-2-2.5V7A3.5 3.5 0 0 1 7 3.5h6a2.6 2.6 0 0 1 2.5 2" />
    </SvgIcon>
  );
}

export function DataBackupsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="3.5" width="18" height="4.5" rx="1.5" />
      <path d="M4.5 8v10A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8" />
      <path d="M9 12.5a3.5 3.5 0 1 1-.2 3M8.7 10.2v2.5h2.5" />
    </SvgIcon>
  );
}

export function DeleteIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 6.5h16M9 6.5v-1a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1M6 6.5l.8 11.2a3 3 0 0 0 3 2.8h4.4a3 3 0 0 0 3-2.8L18 6.5M10 11v5M14 11v5" />
    </SvgIcon>
  );
}

export function EditIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M15.6 4.6a2.4 2.4 0 0 1 3.4 0l.4.4a2.4 2.4 0 0 1 0 3.4L8.9 18.9 4 20l1.1-4.9ZM13.5 6.7l3.8 3.8" />
    </SvgIcon>
  );
}

export function ExpandIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5" />
    </SvgIcon>
  );
}

export function ExportIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 14.5v-11M8 7.5l4-4 4 4M4 15v1.5a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4V15" />
    </SvgIcon>
  );
}

export function GeneralIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 8h9.5M17.5 8H21M3 16h3.5M11.5 16H21" />
      <circle cx="15" cy="8" r="2.5" />
      <circle cx="9" cy="16" r="2.5" />
    </SvgIcon>
  );
}

export function GenerationIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M15.5 4C17 4 18 4.7 18 6v12c0 1.3-1 2-2.5 2M20.5 4C19 4 18 4.7 18 6M18 18c0 1.3 1 2 2.5 2" />
      <path d="M3 9.5h11M7.5 14.5H14" />
    </SvgIcon>
  );
}

export function HelpIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.4 9.6a2.6 2.6 0 1 1 3.9 2.25c-.9.5-1.3 1-1.3 1.85" />
      <circle cx="12" cy="16.6" r="1" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}

export function HintIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M9 17c0-1.6-.8-2.5-1.7-3.5a6.2 6.2 0 1 1 9.4 0c-.9 1-1.7 1.9-1.7 3.5ZM10 20.5h4M9 9.5a3 3 0 0 1 3-3" />
    </SvgIcon>
  );
}

export function HotkeysIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <rect x="6.5" y="5.5" width="11" height="11" rx="3" />
    </SvgIcon>
  );
}

export function ImportIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 3.5v11M8 10.5l4 4 4-4M4 15v1.5a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4V15" />
    </SvgIcon>
  );
}

export function LibraryIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="4" width="4.5" height="16" rx="1.5" />
      <rect x="7.5" y="7" width="4.5" height="13" rx="1.5" />
      <rect
        x="16.6"
        y="6"
        width="4.4"
        height="14"
        rx="1.5"
        transform="rotate(-12 18.8 20)"
      />
    </SvgIcon>
  );
}

export function MoreIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <g fill="currentColor" stroke="none">
        <circle cx="5.5" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <circle cx="18.5" cy="12" r="1.5" />
      </g>
    </SvgIcon>
  );
}

export function MoreVerticalIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <g fill="currentColor" stroke="none">
        <circle cx="12" cy="5.5" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <circle cx="12" cy="18.5" r="1.5" />
      </g>
    </SvgIcon>
  );
}

export function NewChatIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 4h8a5 5 0 0 1 5 5v4a5 5 0 0 1-5 5h-4l-4 3v-3a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5Z" />
      <path d="M12 8v6M9 11h6" />
    </SvgIcon>
  );
}

export function OpenCardIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M11 5H8a4 4 0 0 0-4 4v7a4 4 0 0 0 4 4h7a4 4 0 0 0 4-4v-3M14.5 4H20v5.5M20 4l-8.5 8.5" />
    </SvgIcon>
  );
}

export function ParametersIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M6 4v8.75M6 17.25V20M12 4v1.75M12 10.25V20M18 4v6.75M18 15.25V20" />
      <circle cx="6" cy="15" r="2.25" />
      <circle cx="12" cy="8" r="2.25" />
      <circle cx="18" cy="13" r="2.25" />
    </SvgIcon>
  );
}

export function PasteIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8.5 5H8a3.5 3.5 0 0 0-3.5 3.5V17A3.5 3.5 0 0 0 8 20.5h8a3.5 3.5 0 0 0 3.5-3.5V8.5A3.5 3.5 0 0 0 16 5h-.5" />
      <rect x="8.5" y="3" width="7" height="4" rx="1.5" />
      <path d="M12 10.5v6M9.5 14l2.5 2.5 2.5-2.5" />
    </SvgIcon>
  );
}

export function PersonasIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 8.5C9.5 6.8 6 6.3 3.5 7c-.8.25-1 1-1 2 0 4.5 2.3 8 5.5 8 2 0 2.6-2.2 4-2.2s2 2.2 4 2.2c3.2 0 5.5-3.5 5.5-8 0-1-.2-1.75-1-2-2.5-.7-6-.2-8.5 1.5Z" />
      <path
        d="M6 11.1c1-1.3 3-1.2 3.8.7-1.3 1-3.1.7-3.8-.7ZM18 11.1c-1-1.3-3-1.2-3.8.7 1.3 1 3.1.7 3.8-.7Z"
        fill="currentColor"
        stroke="none"
      />
    </SvgIcon>
  );
}

export function PinIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8.5 3.5h7M9.5 3.5v6l-3 3.7c-.5.7 0 1.6.8 1.6h9.4c.8 0 1.3-.9.8-1.6l-3-3.7v-6M12 14.8v5.7" />
    </SvgIcon>
  );
}

export function RenameIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12.5 7H6a3 3 0 0 0-3 3v4a3 3 0 0 0 3 3h6.5M19.7 7.3A3 3 0 0 1 21 10v4a3 3 0 0 1-1.3 2.7" />
      <path d="M14 4c1.3 0 2.2.6 2.2 1.7v12.6c0 1.1-.9 1.7-2.2 1.7M18.4 4c-1.3 0-2.2.6-2.2 1.7M16.2 18.3c0 1.1.9 1.7 2.2 1.7" />
    </SvgIcon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="M15.5 15.5 20.5 20.5M7.3 10.5a3.2 3.2 0 0 1 3.2-3.2" />
    </SvgIcon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10.05 3.73Q12 2.6 13.95 3.73L18.19 6.17Q20.14 7.3 20.14 9.56L20.14 14.44Q20.14 16.7 18.19 17.83L13.95 20.27Q12 21.4 10.05 20.27L5.81 17.83Q3.86 16.7 3.86 14.44L3.86 9.56Q3.86 7.3 5.81 6.17Z" />
      <circle cx="12" cy="12" r="3.2" />
    </SvgIcon>
  );
}

export function SidebarIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="4.5" />
      <path d="M7.5 8.5v7" />
    </SvgIcon>
  );
}

export function StoryIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M20 4C13 3.5 7 7.5 7 14.5V17h2.5C16.5 17 20.5 11 20 4Z" />
      <path d="M4 20 14.5 9.5" />
    </SvgIcon>
  );
}

export function SystemPromptsIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13.5 3h-6A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-10Z" />
      <path d="M13.5 3v3.5a2 2 0 0 0 2 2H19M10.5 11.5l3 2.75-3 2.75" />
    </SvgIcon>
  );
}

export function VoiceIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 10v4M8 7v10M12 3.5v17M16 8v8M20 10.5v3" />
    </SvgIcon>
  );
}

export function CodexIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 7C10.2 5.3 7.7 4.7 4.8 4.8A1.8 1.8 0 0 0 3 6.6v10.2a1.8 1.8 0 0 0 1.8 1.8c2.9 0 5.4.6 7.2 2.2 1.8-1.6 4.3-2.2 7.2-2.2a1.8 1.8 0 0 0 1.8-1.8V6.6a1.8 1.8 0 0 0-1.8-1.8C16.3 4.7 13.8 5.3 12 7ZM12 7v13.8" />
    </SvgIcon>
  );
}

export function ConsoleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="4.5" />
      <path d="M7.5 9l3 3-3 3M13 15h3.5" />
    </SvgIcon>
  );
}

export function HideIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 9.5c2 3.6 5.2 5.5 9 5.5s7-1.9 9-5.5M12 15v3.25M6.9 13.7l-1.7 2.6M17.1 13.7l1.7 2.6" />
    </SvgIcon>
  );
}

export function JournalIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 3.5h10.5A1.5 1.5 0 0 1 19 5v15.5H7.5A2.5 2.5 0 0 1 5 18V5.5a2 2 0 0 1 2-2ZM5 18a2.5 2.5 0 0 1 2.5-2.5H19" />
      <path d="M9.75 3.5V10L12 8.25 14.25 10V3.5" />
    </SvgIcon>
  );
}

export function JournalCountIcon({
  count,
  ...props
}: IconProps & { count?: number }) {
  const display = count !== undefined ? (count > 99 ? "99" : String(count)) : "";
  return (
    <SvgIcon {...props}>
      <path d="M7 3.5h10.5A1.5 1.5 0 0 1 19 5v15.5H7.5A2.5 2.5 0 0 1 5 18V5.5a2 2 0 0 1 2-2ZM5 18a2.5 2.5 0 0 1 2.5-2.5H19" />
      {count !== undefined && (
        <text
          x="12"
          y="9.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--accent)"
          stroke="none"
          fontSize={count > 9 ? "8" : "9.5"}
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {display}
        </text>
      )}
    </SvgIcon>
  );
}

export function RegenerateIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5l2.4 2.3M19.5 4.3v4.5H15" />
    </SvgIcon>
  );
}

export function SyncMemoryIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 10.5a8.2 8.2 0 0 1 14.2-4L20 8.5M20 4.8v3.7h-3.7M20 13.5a8.2 8.2 0 0 1-14.2 4L4 15.5M4 19.2v-3.7h3.7" />
      <path
        d="M10.25 9.25h3.5v5.5L12 13.4l-1.75 1.35Z"
        fill="currentColor"
        strokeWidth={1}
      />
    </SvgIcon>
  );
}

export function AiGenerateIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12.5 4.5H9A5.5 5.5 0 0 0 3.5 10v5A5.5 5.5 0 0 0 9 20.5h5a5.5 5.5 0 0 0 5.5-5.5v-3.5" />
      <path d="M9.25 11v3.5M13.75 11v3.5M18.25 2.75v6M15.25 5.75h6" />
    </SvgIcon>
  );
}

export function AlertCircleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.25" />
      <circle cx="12" cy="16.25" r="1" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}

export function AlertTriangleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10.1 4.6a2.2 2.2 0 0 1 3.8 0l7 12.2a2.2 2.2 0 0 1-1.9 3.3H5a2.2 2.2 0 0 1-1.9-3.3Z" />
      <path d="M12 9v4.25" />
      <circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M19.5 12h-15M10.5 6l-6 6 6 6" />
    </SvgIcon>
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8.2 6.5l.9-1.6A2 2 0 0 1 10.8 4h2.4a2 2 0 0 1 1.7.9l.9 1.6h1.7A3.5 3.5 0 0 1 21 10v6.5a3.5 3.5 0 0 1-3.5 3.5h-11A3.5 3.5 0 0 1 3 16.5V10a3.5 3.5 0 0 1 3.5-3.5Z" />
      <circle cx="12" cy="13" r="3.5" />
    </SvgIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 12.5 9.5 17 19 7.5" />
    </SvgIcon>
  );
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.3l2.8 2.8L16 9.7" />
    </SvgIcon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M14.5 7l-5 5 5 5" />
    </SvgIcon>
  );
}

export function ChevronUpIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 14.5l5-5 5 5" />
    </SvgIcon>
  );
}

export function CollapseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M14 4v6h6M20.5 3.5 14 10M10 20v-6H4M3.5 20.5 10 14" />
    </SvgIcon>
  );
}

export function ImagePlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12.5 4.5H8A4.5 4.5 0 0 0 3.5 9v7A4.5 4.5 0 0 0 8 20.5h7.5A4.5 4.5 0 0 0 20 16v-4.5" />
      <circle cx="8.75" cy="9.75" r="1.5" />
      <path d="M4.8 19l5.6-5a2.2 2.2 0 0 1 3 0l5.4 5M18.25 2.75v6M15.25 5.75h6" />
    </SvgIcon>
  );
}

export function LoaderIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="8" opacity={0.25} />
      <path d="M12 4a8 8 0 0 1 8 8" />
    </SvgIcon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="3.5" />
      <path d="M8 10.5v-3a4 4 0 0 1 8 0v3M12 14.5v2" />
    </SvgIcon>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="6" y="5" width="4" height="14" rx="1.5" />
      <rect x="14" y="5" width="4" height="14" rx="1.5" />
    </SvgIcon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 5.8v12.4c0 1.2 1.3 1.9 2.3 1.3l9.7-6.2a1.55 1.55 0 0 0 0-2.6L9.3 4.5C8.3 3.9 7 4.6 7 5.8Z" />
    </SvgIcon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 5v14M5 12h14" />
    </SvgIcon>
  );
}

export function PolishIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 7c1.35-2.5 2.65-2.5 4 0s2.65 2.5 4 0 2.65-2.5 4 0 2.65 2.5 4 0M4 13h16M4 18.5h10" />
    </SvgIcon>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 10.5a8.2 8.2 0 0 1 14.2-4L20 8.5M20 4v4.5h-4.5M20 13.5a8.2 8.2 0 0 1-14.2 4L4 15.5M4 20v-4.5h4.5" />
    </SvgIcon>
  );
}

export function ResetIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 8.8M4.5 4.3v4.5H9" />
      <circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}

export function SendIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 19.5v-15M6 10.5l6-6 6 6" />
    </SvgIcon>
  );
}

export function ShowIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M2.5 12C4.5 8 8 5.75 12 5.75S19.5 8 21.5 12C19.5 16 16 18.25 12 18.25S4.5 16 2.5 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </SvgIcon>
  );
}

export function StarIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M11.39 4.38Q12 3.1 12.61 4.38L14.76 8.9L19.73 9.55Q21.13 9.73 20.1 10.71L16.47 14.15L17.38 19.08Q17.64 20.47 16.4 19.79L12 17.4L7.6 19.79Q6.36 20.47 6.62 19.08L7.53 14.15L3.9 10.71Q2.87 9.73 4.27 9.55L9.24 8.9Z" />
    </SvgIcon>
  );
}

export function StarFilledIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path
        d="M11.39 4.38Q12 3.1 12.61 4.38L14.76 8.9L19.73 9.55Q21.13 9.73 20.1 10.71L16.47 14.15L17.38 19.08Q17.64 20.47 16.4 19.79L12 17.4L7.6 19.79Q6.36 20.47 6.62 19.08L7.53 14.15L3.9 10.71Q2.87 9.73 4.27 9.55L9.24 8.9Z"
        fill="currentColor"
      />
    </SvgIcon>
  );
}

export function StopIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="5.5" y="5.5" width="13" height="13" rx="3.5" />
    </SvgIcon>
  );
}

export function ThinkingIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="3.5" width="18" height="12" rx="6" />
      <g fill="currentColor" stroke="none">
        <circle cx="8" cy="9.5" r="1.1" />
        <circle cx="12" cy="9.5" r="1.1" />
        <circle cx="16" cy="9.5" r="1.1" />
        <circle cx="7.75" cy="18.5" r="1.5" />
        <circle cx="4.75" cy="21" r="0.9" />
      </g>
    </SvgIcon>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8.5 4.5 4 9l4.5 4.5M4 9h10.25a5.25 5.25 0 0 1 0 10.5H10.5" />
    </SvgIcon>
  );
}

export function UnpinIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8.5 3.5h7M9.5 3.5v2.6M14.5 3.5v6l3 3.7M8 11.35l-1.5 1.85c-.5.7 0 1.6.8 1.6H12v5.7M4 4l16 16" />
    </SvgIcon>
  );
}

export function XCircleIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9l6 6M15 9l-6 6" />
    </SvgIcon>
  );
}

export function AnchorIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="5.5" r="2" />
      <path d="M12 7.5v13M8.5 11h7M4 13.25c.3 4.2 3.6 7.25 8 7.25s7.7-3.05 8-7.25M2.5 15.25l1.5-2 2 1.25M21.5 15.25l-1.5-2-2 1.25" />
    </SvgIcon>
  );
}

export function ArchiveIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="3" y="3.5" width="18" height="4.5" rx="1.5" />
      <path d="M4.5 8v10A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8M10 12h4" />
    </SvgIcon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4.5 12h15M13.5 6l6 6-6 6" />
    </SvgIcon>
  );
}

export function BoldIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path
        d="M7 4.5h6a3.75 3.75 0 0 1 0 7.5H7ZM7 12h7a3.75 3.75 0 0 1 0 7.5H7Z"
        strokeWidth={2.25}
      />
    </SvgIcon>
  );
}

export function FileCodeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13.5 3h-6A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-10Z" />
      <path d="M13.5 3v3.5a2 2 0 0 0 2 2H19M10 11.75 7.75 14 10 16.25M14 11.75 16.25 14 14 16.25" />
    </SvgIcon>
  );
}

export function FilePlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13.5 3h-6A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-10Z" />
      <path d="M13.5 3v3.5a2 2 0 0 0 2 2H19M12 11.5v5M9.5 14h5" />
    </SvgIcon>
  );
}

export function FileTextIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13.5 3h-6A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-10Z" />
      <path d="M13.5 3v3.5a2 2 0 0 0 2 2H19M8.5 12.5h7M8.5 16.5h4.5" />
    </SvgIcon>
  );
}

export function FileTypeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13.5 3h-6A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-10Z" />
      <path d="M13.5 3v3.5a2 2 0 0 0 2 2H19M9 13.5V12h6v1.5M12 12v5.5" />
    </SvgIcon>
  );
}

export function FolderOpenIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3.5 17V7.5a3 3 0 0 1 3-3h2.4a2.5 2.5 0 0 1 1.9.9l.8.9a2 2 0 0 0 1.5.7H16a3 3 0 0 1 3 3v.5" />
      <path d="M3.5 17l2.2-5A2.5 2.5 0 0 1 8 10.5h11.6a1.75 1.75 0 0 1 1.6 2.45l-2.2 5a2.5 2.5 0 0 1-2.3 1.55H6A2.5 2.5 0 0 1 3.5 17Z" />
    </SvgIcon>
  );
}

export function FolderPlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 7.5a3 3 0 0 1 3-3h2.9a2.5 2.5 0 0 1 1.9.9l.8.9a2 2 0 0 0 1.5.7H18a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" />
      <path d="M12 10.75v5M9.5 13.25h5" />
    </SvgIcon>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </SvgIcon>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3.5 11.2l6.9-6.3a2.4 2.4 0 0 1 3.2 0l6.9 6.3M5.5 9.5V17A3.5 3.5 0 0 0 9 20.5h6a3.5 3.5 0 0 0 3.5-3.5V9.5M10 20.5v-4a2 2 0 0 1 4 0v4" />
    </SvgIcon>
  );
}

export function HourglassIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M6 3.5h12M6 20.5h12M7.5 3.5v3c0 2.5 3.75 3.6 3.75 5.5S7.5 15 7.5 17.5v3M16.5 3.5v3c0 2.5-3.75 3.6-3.75 5.5s3.75 3 3.75 5.5v3" />
      <path
        d="M9.75 18.75c.3-1.3 1.2-2 2.25-2s1.95.7 2.25 2Z"
        fill="currentColor"
        stroke="none"
      />
    </SvgIcon>
  );
}

export function ItalicIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 4.5h8M6 19.5h8M14 4.5l-4 15" />
    </SvgIcon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M9.5 7H8a5 5 0 0 0 0 10h1.5M14.5 7H16a5 5 0 0 1 0 10h-1.5M8.5 12h7" />
    </SvgIcon>
  );
}

export function MapPinIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 21c4.2-3.9 7-7.2 7-10.8a7 7 0 0 0-14 0C5 13.8 7.8 17.1 12 21Z" />
      <circle cx="12" cy="10.2" r="2.5" />
    </SvgIcon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </SvgIcon>
  );
}

export function MessageTextIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8 4h8a5 5 0 0 1 5 5v4a5 5 0 0 1-5 5h-4l-4 3v-3a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5Z" />
      <path d="M8 9.25h8M8 12.75h5" />
    </SvgIcon>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 12h14" />
    </SvgIcon>
  );
}

export function MoveToTopIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 4h14M12 20V8M6.5 13.5 12 8l5.5 5.5" />
    </SvgIcon>
  );
}

export function OutlineIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M4 5h11M5.5 8.5V16a3 3 0 0 0 3 3M5.5 9a3 3 0 0 0 3 3M12 12h8M12 19h8" />
    </SvgIcon>
  );
}

export function PackageIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10.05 3.73Q12 2.6 13.95 3.73L18.19 6.17Q20.14 7.3 20.14 9.56L20.14 14.44Q20.14 16.7 18.19 17.83L13.95 20.27Q12 21.4 10.05 20.27L5.81 17.83Q3.86 16.7 3.86 14.44L3.86 9.56Q3.86 7.3 5.81 6.17Z" />
      <path d="M4.5 7.7 12 12l7.5-4.3M12 12v8.75" />
    </SvgIcon>
  );
}

export function PowerIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 3.5v8M7.2 6.2a8 8 0 1 0 9.6 0" />
    </SvgIcon>
  );
}

export function QuoteIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M10 12.5H6A1.5 1.5 0 0 1 4.5 11V8A1.5 1.5 0 0 1 6 6.5h2.5A1.5 1.5 0 0 1 10 8v5c0 2.4-1.3 3.9-3.5 4.5M19.5 12.5h-4A1.5 1.5 0 0 1 14 11V8a1.5 1.5 0 0 1 1.5-1.5H18A1.5 1.5 0 0 1 19.5 8v5c0 2.4-1.3 3.9-3.5 4.5" />
    </SvgIcon>
  );
}

export function ScrollIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M6 3.5h10A2.5 2.5 0 0 1 18.5 6v9.5M8.5 8.5h-4a1 1 0 0 1-1-1V6a2.5 2.5 0 0 1 5 0v12a2.5 2.5 0 0 0 5 0v-1.5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1V18a2.5 2.5 0 0 1-2.5 2.5h-8M12 7.5h3M12 11.5h3" />
    </SvgIcon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 3.2l6.4 2.3a1.75 1.75 0 0 1 1.1 1.6v4.4c0 4.4-3 7.7-7.5 9.3-4.5-1.6-7.5-4.9-7.5-9.3V7.1a1.75 1.75 0 0 1 1.1-1.6Z" />
    </SvgIcon>
  );
}

export function ShieldAlertIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M12 3.2l6.4 2.3a1.75 1.75 0 0 1 1.1 1.6v4.4c0 4.4-3 7.7-7.5 9.3-4.5-1.6-7.5-4.9-7.5-9.3V7.1a1.75 1.75 0 0 1 1.1-1.6Z" />
      <path d="M12 8v4.25" />
      <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}

export function TargetIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.75" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}

export function TypeIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 7.5V5h14v2.5M12 5v14M9.5 19h5" />
    </SvgIcon>
  );
}

export function UserPlusIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="9.5" cy="8" r="3.75" />
      <path d="M2.75 20.5a6.75 6.5 0 0 1 13.5 0M18.75 3v5.5M16 5.75h5.5" />
    </SvgIcon>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 19.5a6.5 6 0 0 1 13 0M15 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.2a6 6 0 0 1 4 5.3" />
    </SvgIcon>
  );
}

export function WifiIcon(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M8.6 15a4.9 4.9 0 0 1 6.8 0M5.6 11.7a9.2 9.2 0 0 1 12.8 0M2.6 8.4a13.5 13.5 0 0 1 18.8 0" />
      <circle cx="12" cy="18.5" r="1.25" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}
