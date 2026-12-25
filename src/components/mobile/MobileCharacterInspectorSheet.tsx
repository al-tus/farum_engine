import { useEffect, useState } from "react";
import { ChevronRightIcon, CloseIcon } from "../ui/Icons";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { estimateTokens, getInitials } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileProgressBar } from "./MobileProgressBar";
import { MobileSlider } from "./MobileSlider";

interface MobileCharacterInspectorSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLightbox: () => void;
  onEditCharacter?: (characterId: string) => void;
  onOpenConnectionsSettings?: () => void;
  onOpenGenerationSettings: () => void;
}

function formatRussianTokens(n: number): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  let word = "токенов";
  if (mod100 < 11 || mod100 > 19) {
    if (mod10 === 1) word = "токен";
    else if (mod10 >= 2 && mod10 <= 4) word = "токена";
  }
  return `${n.toLocaleString("ru-RU")} ${word}`;
}

export function MobileCharacterInspectorSheet({
  isOpen,
  onClose,
  onOpenLightbox,
  onEditCharacter,
  onOpenConnectionsSettings,
  onOpenGenerationSettings,
}: MobileCharacterInspectorSheetProps) {
  const { activeCharacter, activePersonaName, contextPreview } = useChat();
  const { settings, updateSettings } = useSettings();

  const [tab, setTab] = useState<"persona" | "model">("persona");
  const [promptOpen, setPromptOpen] = useState(false);

  const avatarUrl = useAvatarUrl(activeCharacter?.avatarPath);

  useEffect(() => {
    if (!isOpen) {
      setPromptOpen(false);
    }
  }, [isOpen]);

  useEffect(() => {
    setPromptOpen(false);
    setTab("persona");
  }, [activeCharacter?.id]);

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const modelTitle =
    activeProfile?.modelId?.trim() || activeProfile?.name || "Модель не выбрана";
  const providerTitle = activeProfile?.name || "Локальное подключение";

  const tempValue = settings.generation.temperature.enabled
    ? settings.generation.temperature.value
    : 0;
  const tempText = tempValue.toFixed(2).replace(".", ",");

  const cardTokens = activeCharacter
    ? estimateTokens(
        [
          activeCharacter.description,
          activeCharacter.personality,
          activeCharacter.scenario,
          activeCharacter.systemPrompt,
        ]
          .filter(Boolean)
          .join("\n")
      )
    : 0;

  const macro = (raw: string) =>
    applyMessageMacros(raw, activeCharacter?.name, activePersonaName);

  const descriptionText = activeCharacter?.description?.trim()
    ? macro(activeCharacter.description.trim())
    : "";
  const scenarioText = activeCharacter?.scenario?.trim()
    ? macro(activeCharacter.scenario.trim())
    : "";
  const systemPromptText = activeCharacter?.systemPrompt?.trim()
    ? macro(activeCharacter.systemPrompt.trim())
    : "";

  const displayName = activeCharacter?.name || "Персонаж";
  const tagline = activeCharacter?.tagline?.trim() || "";
  const tags = activeCharacter?.tags ?? [];

  return (
    <MobileBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      variant="tall"
      ariaLabel={`Инспектор: ${displayName}`}
      backPriority={50}
      zIndexClass="z-40"
    >
      {/* Header */}
      <header className="shrink-0 pl-5 pr-2 flex items-center gap-4">
        {avatarUrl ? (
          <button
            type="button"
            onClick={onOpenLightbox}
            aria-label={`Открыть портрет: ${displayName}`}
            className="w-[72px] h-[72px] rounded-[20px] overflow-hidden shrink-0 bg-accent-subtle cursor-pointer"
          >
            <img
              src={avatarUrl}
              alt={displayName}
              draggable={false}
              className="w-full h-full object-cover select-none"
            />
          </button>
        ) : (
          <span className="w-[72px] h-[72px] rounded-[20px] bg-accent-subtle text-accent text-[24px] font-semibold flex items-center justify-center shrink-0">
            {getInitials(displayName)}
          </span>
        )}

        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <h1 className="text-[22px] leading-[28px] font-semibold text-primary truncate">
            {displayName}
          </h1>
          {tagline && (
            <p className="text-[14px] leading-[20px] text-secondary line-clamp-2">
              {tagline}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть инспектор"
          className="w-12 h-12 shrink-0 self-start flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
        >
          <CloseIcon className="w-6 h-6" strokeWidth={1.8} />
        </button>
      </header>

      {/* Tags */}
      {tags.length > 0 && (
        <div className="shrink-0 flex flex-wrap gap-2 px-5 pt-4">
          {tags.slice(0, 8).map((tag) => (
            <span
              key={tag}
              className="px-3 py-1.5 rounded-[14px] bg-accent-subtle text-accent text-[13px] leading-[16px]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Segmented tabs: Персонаж | Модель */}
      <div className="shrink-0 mx-5 mt-4 p-1 rounded-[16px] bg-canvas border border-hairline flex gap-1">
        <button
          type="button"
          aria-pressed={tab === "persona"}
          onClick={() => setTab("persona")}
          className={[
            "flex-1 h-[44px] rounded-[12px] text-[15px] font-medium transition-colors cursor-pointer",
            tab === "persona"
              ? "bg-divider text-primary shadow-sm"
              : "bg-transparent text-secondary",
          ].join(" ")}
        >
          Персонаж
        </button>
        <button
          type="button"
          aria-pressed={tab === "model"}
          onClick={() => setTab("model")}
          className={[
            "flex-1 h-[44px] rounded-[12px] text-[15px] font-medium transition-colors cursor-pointer",
            tab === "model"
              ? "bg-divider text-primary shadow-sm"
              : "bg-transparent text-secondary",
          ].join(" ")}
        >
          Модель
        </button>
      </div>

      {/* Tab content */}
      {tab === "persona" ? (
        <>
          <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-5 pb-4 flex flex-col gap-5">
            {descriptionText && (
              <section className="flex flex-col gap-2">
                <h2 className="text-[13px] leading-[16px] font-medium text-secondary">
                  О персонаже
                </h2>
                <p className="text-[16px] leading-[24px] text-primary whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {descriptionText}
                </p>
              </section>
            )}

            {scenarioText && (
              <section className="flex flex-col gap-2">
                <h2 className="text-[13px] leading-[16px] font-medium text-secondary">
                  Сценарий
                </h2>
                <p className="text-[16px] leading-[24px] text-primary whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {scenarioText}
                </p>
              </section>
            )}

            {!descriptionText && !scenarioText && (
              <p className="text-[15px] leading-[22px] text-secondary">
                Описание и сценарий персонажа пока не заполнены.
              </p>
            )}

            {systemPromptText && (
              <section className="rounded-[16px] bg-elevated flex flex-col overflow-hidden">
                <button
                  type="button"
                  aria-expanded={promptOpen}
                  onClick={() => setPromptOpen((v) => !v)}
                  className="h-[56px] px-4 flex items-center justify-between text-[16px] text-primary cursor-pointer"
                >
                  <span>Системный промпт</span>
                  <span className="text-[13px] text-accent">
                    {promptOpen ? "Скрыть" : "Показать"}
                  </span>
                </button>
                {promptOpen && (
                  <p className="px-4 pb-4 text-[14px] leading-[22px] text-secondary whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {systemPromptText}
                  </p>
                )}
              </section>
            )}
          </div>

          {activeCharacter && onEditCharacter && (
            <div className="shrink-0 px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline">
              <button
                type="button"
                onClick={() => {
                  const charId = activeCharacter.id;
                  onClose();
                  onEditCharacter(charId);
                }}
                className="w-full h-[52px] rounded-[26px] bg-accent active:opacity-90 text-on-accent text-[16px] font-semibold cursor-pointer"
              >
                Редактировать персонажа
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-5 pb-4 flex flex-col gap-3">
            {/* Active model card */}
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenConnectionsSettings) {
                  onOpenConnectionsSettings();
                } else {
                  onOpenGenerationSettings();
                }
              }}
              className="w-full min-w-0 min-h-[72px] px-4 py-3 rounded-[16px] bg-elevated active:bg-hover text-primary flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="flex-1 min-w-0 flex flex-col gap-1">
                <span className="text-[16px] leading-[22px] font-medium truncate">
                  {modelTitle}
                </span>
                <span className="text-[13px] leading-[16px] text-secondary truncate">
                  {providerTitle}
                </span>
              </span>
              <ChevronRightIcon
                className="w-5 h-5 text-secondary shrink-0"
                strokeWidth={1.8}
              />
            </button>

            {/* Temperature slider card */}
            <div className="p-4 rounded-[16px] bg-elevated flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="mobile-inspector-temp"
                  className="text-[16px] font-medium text-primary"
                >
                  Разнообразие ответов
                </label>
                <span className="px-2.5 py-0.5 rounded-[10px] bg-accent-subtle text-accent text-[14px] font-medium tabular-nums">
                  {tempText}
                </span>
              </div>
              <MobileSlider
                id="mobile-inspector-temp"
                min={0}
                max={2}
                step={0.05}
                value={tempValue}
                onChange={(next) => {
                  updateSettings((prev) => ({
                    ...prev,
                    generation: {
                      ...prev.generation,
                      activePresetId: "custom",
                      temperature: {
                        enabled: true,
                        value: Number(next.toFixed(2)),
                      },
                    },
                  }));
                }}
              />
              <div className="flex justify-between text-[12px] text-secondary -mt-1">
                <span>Точнее</span>
                <span>Смелее</span>
              </div>
              {tempValue === 0 && (
                <p className="mt-2 text-[13px] leading-[18px] text-secondary">
                  При нуле повторная генерация почти не меняет ответ.
                </p>
              )}
            </div>

            {/* Context & card token metrics */}
            <div className="px-4 py-1 rounded-[16px] bg-elevated flex flex-col">
              <div className="py-3.5 flex flex-col gap-2 border-b border-hairline">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[15px] text-primary">
                    Память (контекст)
                  </span>
                  <span className="text-[14px] text-secondary tabular-nums">
                    {contextPreview
                      ? `${contextPreview.totalEstimatedTokens.toLocaleString("ru-RU")} / ${contextPreview.contextLimit.toLocaleString("ru-RU")}`
                      : formatRussianTokens(settings.generation.contextLength)}
                  </span>
                </div>
                {contextPreview && contextPreview.contextLimit > 0 && (
                  <MobileProgressBar
                    value={
                      (contextPreview.totalEstimatedTokens /
                        contextPreview.contextLimit) *
                      100
                    }
                    variant={
                      contextPreview.totalEstimatedTokens /
                        contextPreview.contextLimit >
                      0.8
                        ? "warn"
                        : "accent"
                    }
                    height={6}
                  />
                )}
              </div>
              <div className="min-h-[54px] flex items-center justify-between gap-3">
                <span className="text-[15px] text-primary">
                  Карточка персонажа
                </span>
                <span className="text-[15px] text-secondary">
                  ~{formatRussianTokens(cardTokens)}
                </span>
              </div>
            </div>
          </div>

          <div className="shrink-0 px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGenerationSettings();
              }}
              className="w-full h-[52px] rounded-[26px] border border-hairline bg-elevated active:bg-hover text-primary text-[16px] font-medium cursor-pointer"
            >
              Все параметры генерации
            </button>
          </div>
        </>
      )}
    </MobileBottomSheet>
  );
}