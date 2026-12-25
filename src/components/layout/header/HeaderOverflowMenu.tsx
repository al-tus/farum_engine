import { useState, type ReactNode } from "react";
import { useChat } from "../../../context/ChatContext";
import {
  ContextIcon,
  DeleteIcon,
  ExportIcon,
  MoreIcon,
  RenameIcon,
} from "../../ui/Icons";
import { HEADER_TONE, HeaderPopover, type HeaderTone } from "./HeaderPopover";

const ROW_CLASS =
  "w-full h-8 px-2.5 rounded-[var(--radius-sm)] text-[12.5px] flex items-center gap-2.5 cursor-pointer text-left disabled:opacity-55";
const ACTION_CLASS =
  "h-7 px-2.5 rounded-[var(--radius-sm)] text-[12px] cursor-pointer disabled:opacity-40";

export function HeaderMenuRow({
  tone = "shell",
  icon,
  label,
  trailing,
  danger = false,
  disabled,
  onClick,
}: {
  tone?: HeaderTone;
  icon: ReactNode;
  label: string;
  trailing?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const t = HEADER_TONE[tone];
  return (
    <button
      type="button"
      data-press="none"
      disabled={disabled}
      onClick={onClick}
      className={[
        ROW_CLASS,
        danger ? "text-danger hover:bg-danger-subtle" : `${t.ink} ${t.rowHover}`,
      ].join(" ")}
    >
      <span
        className={`shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5 ${danger ? "" : t.inkMuted}`}
      >
        {icon}
      </span>
      <span className="flex-1 min-w-0 truncate">{label}</span>
      {trailing}
    </button>
  );
}

interface HeaderOverflowMenuProps {
  tone?: HeaderTone;
  label: string;
  /** Current chat title: rename draft and delete prompt start from it. */
  title: string;
  modelName: string;
  rawModelName: string;
  contextUsage: string;
  onOpenXRay?: () => void;
  renameHeading: string;
  renameLabel: string;
  exportLabel?: string;
  deleteLabel: string;
  deletePrompt: string;
  /** Mode-specific rows above and below the «Контекст модели» row. */
  itemsBefore?: (close: () => void) => ReactNode;
  itemsAfter?: (close: () => void) => ReactNode;
}

/** `•••` in the desktop header: mode actions, rename, export and two-step delete. */
export function HeaderOverflowMenu({
  tone = "shell",
  label,
  title,
  modelName,
  rawModelName,
  contextUsage,
  onOpenXRay,
  renameHeading,
  renameLabel,
  exportLabel,
  deleteLabel,
  deletePrompt,
  itemsBefore,
  itemsAfter,
}: HeaderOverflowMenuProps) {
  const { activeChat, renameChat, deleteChat, exportChat } = useChat();
  const [view, setView] = useState<"menu" | "rename" | "delete">("menu");
  const [renameDraft, setRenameDraft] = useState("");
  const t = HEADER_TONE[tone];

  if (!activeChat) return null;

  const submitRename = (close: () => void) => {
    const next = renameDraft.trim();
    if (!next) return;
    void renameChat(activeChat.id, next);
    close();
  };

  const cancelButton = (
    <button
      type="button"
      onClick={() => setView("menu")}
      className={`${ACTION_CLASS} ${t.inkMutedHover}`}
    >
      Отмена
    </button>
  );

  return (
    <HeaderPopover
      tone={tone}
      label={label}
      icon={<MoreIcon className="w-4 h-4" strokeWidth={1.6} />}
      panelClassName="w-[264px] p-1.5 space-y-0.5"
      onClosed={() => setView("menu")}
    >
      {(close) =>
        view === "rename" ? (
          <div className="p-2 space-y-2">
            <label className={`text-[11px] font-medium block ${t.inkMuted}`}>
              <span className="block mb-2">{renameHeading}</span>
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submitRename(close);
                  }
                }}
                className={`w-full h-8 px-2.5 rounded-[var(--radius-sm)] border focus:border-accent text-[12.5px] font-normal ${t.well} ${t.border} ${t.ink}`}
              />
            </label>
            <div className="flex items-center justify-end gap-1.5">
              {cancelButton}
              <button
                type="button"
                disabled={!renameDraft.trim()}
                onClick={() => submitRename(close)}
                className={`${ACTION_CLASS} bg-accent hover:bg-accent-hover font-semibold text-on-accent`}
              >
                Сохранить
              </button>
            </div>
          </div>
        ) : view === "delete" ? (
          <div className="p-2 space-y-2">
            <p className={`text-[12px] leading-[1.45] ${t.ink}`}>{deletePrompt}</p>
            <div className="flex items-center justify-end gap-1.5">
              {cancelButton}
              <button
                type="button"
                onClick={() => {
                  close();
                  void deleteChat(activeChat.id);
                }}
                className={`${ACTION_CLASS} bg-danger font-semibold text-on-accent hover:opacity-90`}
              >
                Удалить
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              title={rawModelName}
              className={`px-2.5 py-1.5 text-[11px] font-mono truncate border-b mb-1 ${t.inkMuted} ${t.border}`}
            >
              Модель: {modelName}
            </div>

            {itemsBefore?.(close)}

            {onOpenXRay && (
              <HeaderMenuRow
                tone={tone}
                icon={<ContextIcon strokeWidth={1.6} />}
                label="Контекст модели"
                trailing={
                  <span
                    className={`text-[11px] font-mono tabular-nums shrink-0 ${t.inkMuted}`}
                  >
                    {contextUsage}
                  </span>
                }
                onClick={() => {
                  close();
                  onOpenXRay();
                }}
              />
            )}

            {itemsAfter?.(close)}

            <div className={`my-1 border-t ${t.border}`} />

            <HeaderMenuRow
              tone={tone}
              icon={<RenameIcon strokeWidth={1.6} />}
              label={renameLabel}
              onClick={() => {
                setRenameDraft(title);
                setView("rename");
              }}
            />
            {exportLabel && (
              <HeaderMenuRow
                tone={tone}
                icon={<ExportIcon strokeWidth={1.6} />}
                label={exportLabel}
                onClick={() => {
                  close();
                  void exportChat(activeChat.id);
                }}
              />
            )}
            <HeaderMenuRow
              tone={tone}
              danger
              icon={<DeleteIcon strokeWidth={1.6} />}
              label={deleteLabel}
              onClick={() => setView("delete")}
            />
          </>
        )
      }
    </HeaderPopover>
  );
}
