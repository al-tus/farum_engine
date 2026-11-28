import { PanelLeft, PanelRight } from "lucide-react";

interface ChatHeaderProps {
  characterName: string;
  modelName: string;
  isSidebarOpen: boolean;
  isInspectorOpen: boolean;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
}

export function ChatHeader({
  characterName,
  modelName,
  isSidebarOpen,
  isInspectorOpen,
  onToggleSidebar,
  onToggleInspector,
}: ChatHeaderProps) {
  return (
    <header className="h-12 shrink-0 border-b border-hairline bg-canvas px-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={isSidebarOpen ? "Скрыть сайдбар" : "Показать сайдбар"}
          title={isSidebarOpen ? "Скрыть сайдбар" : "Показать сайдбар"}
          className="w-8 h-8 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
        >
          <PanelLeft className="w-4 h-4" strokeWidth={1.6} />
        </button>

        <h1 className="text-[14px] font-medium text-primary truncate">
          {characterName}
        </h1>

        <span className="text-[11.5px] font-mono text-muted bg-recessed border border-hairline rounded-md px-2 py-0.5 truncate">
          {modelName}
        </span>
      </div>

      <button
        type="button"
        onClick={onToggleInspector}
        aria-label={
          isInspectorOpen ? "Скрыть инспектор" : "Открыть инспектор"
        }
        title={isInspectorOpen ? "Скрыть инспектор" : "Открыть инспектор"}
        className={[
          "w-8 h-8 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0",
          isInspectorOpen
            ? "bg-accent-subtle text-accent"
            : "text-muted hover:text-primary hover:bg-elevated",
        ].join(" ")}
      >
        <PanelRight className="w-4 h-4" strokeWidth={1.6} />
      </button>
    </header>
  );
}
