import { useState, type ReactNode } from "react";
import { useChat } from "../../../context/ChatContext";
import { useSettings } from "../../../context/SettingsContext";
import { MobileBottomSheet } from "../../mobile";
import { DeleteIcon, RenameIcon } from "../../ui/Icons";

const ICON_ROW_CLASS = "[&>svg]:w-[21px] [&>svg]:h-[21px] text-accent shrink-0";

/** Two-line row: accent icon, title, one-line description. */
export function MobileMenuRow({
  icon,
  label,
  description,
  trailing,
  mono = false,
  highlighted = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  trailing?: ReactNode;
  mono?: boolean;
  highlighted?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-press="none"
      onClick={onClick}
      className={[
        "w-full min-h-[58px] px-4 py-2.5 flex items-center gap-3.5 text-left focus-visible:-outline-offset-2 cursor-pointer",
        highlighted ? "bg-accent-surface active:opacity-85" : "active:bg-hover",
      ].join(" ")}
    >
      <span className={ICON_ROW_CLASS}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span
          className={`block text-[15px] font-medium ${highlighted ? "text-accent" : "text-primary"}`}
        >
          {label}
        </span>
        <span
          className={`block text-[12.5px] text-secondary truncate ${mono ? "font-mono tabular-nums" : ""}`}
        >
          {description}
        </span>
      </span>
      {trailing}
    </button>
  );
}

/** One-line row: secondary icon and title. */
export function MobileMenuAction({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-press="none"
      onClick={onClick}
      className="w-full h-[54px] px-4 flex items-center gap-3.5 text-left text-[15px] text-primary active:bg-hover focus-visible:-outline-offset-2 cursor-pointer"
    >
      <span className="[&>svg]:w-5 [&>svg]:h-5 text-secondary shrink-0">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

export function MobileMenuGroup({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-elevated border border-hairline overflow-hidden divide-y divide-divider">
      {children}
    </div>
  );
}

interface MobileChatMenuSheetProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabel: string;
  title: string;
  subtitle: string;
  renameLabel: string;
  deleteLabel: string;
  deleteHeading: string;
  deletePrompt: string;
  primaryItems: ReactNode;
  /** Rows of the second group around «Переименовать». */
  secondaryItemsBefore?: ReactNode;
  secondaryItemsAfter?: ReactNode;
  /** Replaces the menu, e.g. with the persona picker. */
  subview?: ReactNode;
}

/** `⋮` of the compact headers: mode actions, rename and delete confirmation. */
export function MobileChatMenuSheet({
  isOpen,
  onClose,
  ariaLabel,
  title,
  subtitle,
  renameLabel,
  deleteLabel,
  deleteHeading,
  deletePrompt,
  primaryItems,
  secondaryItemsBefore,
  secondaryItemsAfter,
  subview,
}: MobileChatMenuSheetProps) {
  const { activeChat, renameChat, deleteChat } = useChat();
  const { settings } = useSettings();
  const [view, setView] = useState<"menu" | "rename" | "delete">("menu");
  const [renameDraft, setRenameDraft] = useState("");

  if (!activeChat) return null;

  const close = () => {
    setView("menu");
    onClose();
  };

  const submitRename = () => {
    const next = renameDraft.trim();
    if (!next) return;
    void renameChat(activeChat.id, next);
    close();
  };

  const removeChat = () => {
    close();
    void deleteChat(activeChat.id);
  };

  return (
    <MobileBottomSheet isOpen={isOpen} onClose={close} ariaLabel={ariaLabel}>
      {view === "rename" ? (
        <div className="px-5 pt-2 pb-4 space-y-3">
          <h2 className="text-[18px] font-semibold text-primary">{renameLabel}</h2>
          <input
            type="text"
            autoFocus
            aria-label={renameLabel}
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitRename();
              }
            }}
            className="w-full h-[52px] px-4 rounded-[var(--radius-touch)] border border-hairline bg-input text-[16px] text-primary focus:border-accent"
          />
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setView("menu")}
              className="flex-1 h-[50px] rounded-full border border-hairline bg-transparent active:bg-hover text-primary text-[15px] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={!renameDraft.trim()}
              onClick={submitRename}
              className="flex-1 h-[50px] rounded-full bg-accent disabled:opacity-45 text-on-accent text-[16px] font-semibold cursor-pointer"
            >
              Сохранить
            </button>
          </div>
        </div>
      ) : view === "delete" ? (
        <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
          <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
            {deleteHeading}
          </h2>
          <p className="text-[15px] leading-[22px] text-secondary">{deletePrompt}</p>
          <button
            type="button"
            onClick={removeChat}
            className="h-[52px] rounded-full bg-danger text-on-accent text-[16px] font-semibold active:opacity-90 cursor-pointer"
          >
            {deleteLabel}
          </button>
          <button
            type="button"
            onClick={() => setView("menu")}
            className="h-[52px] text-primary text-[16px] cursor-pointer"
          >
            Отмена
          </button>
        </div>
      ) : (
        subview ?? (
          <div className="px-4 pt-1 pb-3 space-y-2.5 overflow-y-auto">
            <div className="px-1 pb-1">
              <div className="text-[18px] font-semibold text-primary truncate">
                {title}
              </div>
              <div className="text-[13px] text-secondary mt-0.5 truncate">
                {subtitle}
              </div>
            </div>

            <MobileMenuGroup>{primaryItems}</MobileMenuGroup>

            <MobileMenuGroup>
              {secondaryItemsBefore}
              <MobileMenuAction
                icon={<RenameIcon strokeWidth={1.8} />}
                label={renameLabel}
                onClick={() => {
                  setRenameDraft(activeChat.title);
                  setView("rename");
                }}
              />
              {secondaryItemsAfter}
            </MobileMenuGroup>

            <button
              type="button"
              onClick={() => {
                if (settings.general.confirmDeleteChat) setView("delete");
                else removeChat();
              }}
              className="w-full h-[54px] px-4 rounded-[var(--radius-touch)] bg-elevated border border-hairline text-danger text-[15px] font-medium flex items-center gap-3.5 active:bg-hover cursor-pointer"
            >
              <DeleteIcon className="w-5 h-5 shrink-0" strokeWidth={1.8} />
              <span>{deleteLabel}</span>
            </button>
          </div>
        )
      )}
    </MobileBottomSheet>
  );
}
