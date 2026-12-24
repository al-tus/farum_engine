import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon } from "../ui/Icons";
import { useSettings } from "../../context/SettingsContext";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileHeader } from "./MobileHeader";
import { MobileSwitch } from "./MobileSwitch";

export type MobilePromptEditorKind = "standard" | "gm" | "mature";

interface MobilePromptsScreenProps {
  onBack: () => void;
  onOpenEditor: (kind: MobilePromptEditorKind) => void;
}

function summarizePrompt(raw: string, fallback: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  return cleaned || fallback;
}

/**
 * Screen 11: Инструкции для ИИ
 */
export function MobilePromptsScreen({
  onBack,
  onOpenEditor,
}: MobilePromptsScreenProps) {
  const { settings, updateSettings } = useSettings();
  const { prompts } = settings;
  const [confirmMatureOpen, setConfirmMatureOpen] = useState(false);

  const handleToggleMature = (next: boolean) => {
    if (next && !prompts.matureModeEnabled) {
      setConfirmMatureOpen(true);
      return;
    }
    updateSettings((prev) => ({
      ...prev,
      prompts: { ...prev.prompts, matureModeEnabled: false },
    }));
  };

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-canvas text-primary">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
          >
            <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            Инструкции для ИИ
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-4">
        <p className="px-1 text-[15px] leading-[22px] text-secondary">
          Как ИИ пишет во всех чатах. Стандартные настройки уже работают, менять
          их не обязательно.
        </p>

        {/* Обычные чаты */}
        <button
          type="button"
          onClick={() => onOpenEditor("standard")}
          className="p-4 rounded-[20px] bg-surface active:bg-[var(--inspector-surface-hover)] text-left flex flex-col gap-2 cursor-pointer shrink-0"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-[16px] font-semibold text-primary">
              Обычные чаты
            </span>
            <span className="text-[14px] text-accent">Изменить</span>
          </span>
          <span className="text-[14px] leading-[20px] text-muted line-clamp-2">
            {summarizePrompt(
              prompts.globalSystemPrompt,
              "Инструкция не задана — нажмите «Изменить», чтобы добавить."
            )}
          </span>
        </button>

        {/* Приключения (GM) */}
        <button
          type="button"
          onClick={() => onOpenEditor("gm")}
          className="p-4 rounded-[20px] bg-surface active:bg-[var(--inspector-surface-hover)] text-left flex flex-col gap-2 cursor-pointer shrink-0"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-[16px] font-semibold text-primary">
              Приключения
            </span>
            <span className="text-[14px] text-accent">Изменить</span>
          </span>
          <span className="text-[14px] leading-[20px] text-muted line-clamp-2">
            {summarizePrompt(
              prompts.gmGlobalSystemPrompt,
              "Инструкция Мастера не задана."
            )}
          </span>
        </button>

        {/* Use base prompt in GM */}
        <div className="min-h-[72px] px-4 py-3 rounded-[20px] bg-surface flex items-center justify-between gap-3 shrink-0">
          <span className="text-[15px] leading-[20px] text-primary">
            Использовать инструкцию обычных чатов и в приключениях
          </span>
          <MobileSwitch
            ariaLabel="Использовать инструкцию обычных чатов и в приключениях"
            checked={prompts.useBasePromptInGm}
            onChange={(checked) =>
              updateSettings((prev) => ({
                ...prev,
                prompts: { ...prev.prompts, useBasePromptInGm: checked },
              }))
            }
          />
        </div>

        {/* Режим 18+ */}
        <section className="px-4 rounded-[20px] bg-surface flex flex-col shrink-0">
          <div className="min-h-[72px] py-3 border-b border-hairline flex items-center justify-between gap-3">
            <span className="flex flex-col gap-1 min-w-0">
              <span className="text-[16px] font-semibold text-primary">
                Режим 18+
              </span>
              <span className="text-[13px] leading-[18px] text-muted">
                Взрослый стиль для любой модели
              </span>
            </span>
            <MobileSwitch
              ariaLabel="Режим 18+"
              checked={prompts.matureModeEnabled}
              onChange={handleToggleMature}
            />
          </div>

          <button
            type="button"
            onClick={() => onOpenEditor("mature")}
            className="h-[52px] text-left text-[14px] text-accent active:opacity-80 cursor-pointer"
          >
            Показать инструкцию 18+
          </button>
        </section>
      </main>

      {/* Age confirmation Bottom Sheet */}
      <MobileBottomSheet
        isOpen={confirmMatureOpen}
        onClose={() => setConfirmMatureOpen(false)}
        ariaLabel="Подтверждение режима 18+"
        backPriority={92}
        zIndexClass="z-[60]"
      >
        <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
          <h2 className="text-[20px] leading-[26px] font-semibold text-primary">
            Включить режим 18+?
          </h2>
          <p className="text-[15px] leading-[22px] text-secondary">
            Ответы могут содержать материалы только для взрослых.
          </p>
          <button
            type="button"
            onClick={() => {
              updateSettings((prev) => ({
                ...prev,
                prompts: { ...prev.prompts, matureModeEnabled: true },
              }));
              setConfirmMatureOpen(false);
            }}
            className="h-[52px] rounded-[26px] bg-accent active:opacity-90 text-on-accent text-[16px] font-semibold cursor-pointer"
          >
            Мне есть 18, включить
          </button>
          <button
            type="button"
            onClick={() => setConfirmMatureOpen(false)}
            className="h-[52px] text-primary text-[16px] cursor-pointer"
          >
            Отмена
          </button>
        </div>
      </MobileBottomSheet>
    </div>
  );
}

interface MobilePromptEditorScreenProps {
  kind: MobilePromptEditorKind;
  onBack: () => void;
}

function formatCharCount(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  let word = "знаков";
  if (mod100 < 11 || mod100 > 19) {
    if (mod10 === 1) word = "знак";
    else if (mod10 >= 2 && mod10 <= 4) word = "знака";
  }
  return `${count.toLocaleString("ru-RU")} ${word}`;
}

/**
 * Screen 12: Редактор инструкции
 */
export function MobilePromptEditorScreen({
  kind,
  onBack,
}: MobilePromptEditorScreenProps) {
  const { settings, updateSettings } = useSettings();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const initialValue =
    kind === "standard"
      ? settings.prompts.globalSystemPrompt
      : kind === "gm"
        ? settings.prompts.gmGlobalSystemPrompt
        : settings.prompts.maturePrompt;

  const title =
    kind === "standard"
      ? "Обычные чаты"
      : kind === "gm"
        ? "Приключения"
        : "Инструкция 18+";

  const [draft, setDraft] = useState(initialValue);

  useEffect(() => {
    setDraft(initialValue);
  }, [kind, initialValue]);

  const handleCommit = () => {
    updateSettings((prev) => ({
      ...prev,
      prompts:
        kind === "standard"
          ? { ...prev.prompts, globalSystemPrompt: draft }
          : kind === "gm"
            ? { ...prev.prompts, gmGlobalSystemPrompt: draft }
            : { ...prev.prompts, maturePrompt: draft },
    }));
    onBack();
  };

  const insertMacro = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => (prev ? `${prev} ${token}` : token));
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const before = draft.slice(0, start);
    const after = draft.slice(end);
    const prefix = before.length > 0 && !/\s$/.test(before) ? " " : "";
    const next = `${before}${prefix}${token}${after}`;
    setDraft(next);
    const nextCaret = before.length + prefix.length + token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  };

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-canvas text-primary">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
          >
            <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            {title}
          </h1>
        }
        right={
          <button
            type="button"
            onClick={handleCommit}
            className="h-12 px-3 text-[16px] font-semibold text-accent active:opacity-75 cursor-pointer shrink-0"
          >
            Готово
          </button>
        }
      />

      <textarea
        ref={textareaRef}
        aria-label={`Инструкция: ${title}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Введите системную инструкцию для ИИ…"
        className="flex-1 min-h-0 w-full px-5 py-4 bg-canvas border-0 resize-none text-[16px] leading-[1.6] text-primary placeholder:text-muted focus:outline-none"
      />

      <div className="shrink-0 px-4 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] border-t border-hairline flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => insertMacro("{{char}}")}
          className="h-[44px] px-3.5 rounded-[22px] border border-hairline bg-elevated active:bg-[var(--inspector-surface-hover)] text-[14px] text-primary cursor-pointer"
        >
          + Имя персонажа
        </button>
        <button
          type="button"
          onClick={() => insertMacro("{{user}}")}
          className="h-[44px] px-3.5 rounded-[22px] border border-hairline bg-elevated active:bg-[var(--inspector-surface-hover)] text-[14px] text-primary cursor-pointer"
        >
          + Ваше имя
        </button>
        <span className="ml-auto text-[12px] text-muted">
          {formatCharCount(draft.length)}
        </span>
      </div>
    </div>
  );
}