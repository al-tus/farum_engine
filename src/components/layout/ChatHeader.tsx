import { useMemo, useState, type ReactNode } from "react";
import {
  AdventureIcon,
  AlertCircleIcon,
  CharacterIcon,
  CharacterPanelIcon,
  CharacterSettingsIcon,
  CheckIcon,
  CodexIcon,
  ContextIcon,
  ExpandIcon,
  ExportIcon,
  JournalCountIcon,
  JournalIcon,
  LoaderIcon,
  MenuIcon,
  MoreVerticalIcon,
  OutlineIcon,
  ParametersIcon,
  PlusIcon,
  SettingsIcon,
  ShowIcon,
  StoryIcon,
  SyncMemoryIcon,
  TypeIcon,
} from "../ui/Icons";
import { motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import {
  formatCompactTokens,
  formatNumberedTitle,
  getInitials,
} from "../../lib/format";
import { formatModelDisplayName } from "../../lib/modelBrand";
import { SPRING_POP } from "../../lib/motion";
import { MobileHeader, MobileSwitch } from "../mobile";
import { HeaderHelpPopover, HeaderKbd } from "./header/HeaderHelpPopover";
import { HeaderMenuRow, HeaderOverflowMenu } from "./header/HeaderOverflowMenu";
import { HeaderPopover } from "./header/HeaderPopover";
import {
  MobileChatMenuSheet,
  MobileMenuAction,
  MobileMenuRow,
} from "./header/MobileChatMenuSheet";
import { TtsMiniPlayer } from "./TtsMiniPlayer";

// Labels collapse by the width of the header itself: side panels squeeze it on wide windows too.
const HEADER_CLASS =
  "@container/header relative z-30 h-[var(--header-height)] shrink-0 border-b px-3 sm:px-4 flex items-center justify-between gap-3";
const MOBILE_ICON_BUTTON_CLASS =
  "w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer";

interface ChatHeaderProps {
  isCompact?: boolean;
  onOpenSidebar?: () => void;
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenXRay?: () => void;
  onOpenCodex?: () => void;
  onOpenStylePassport?: () => void;
  onEditCharacter?: (characterId: string) => void;
  onOpenArchivistReview?: () => void;
  onOpenArchivistSettings?: () => void;
  onOpenSettings?: () => void;
  onOpenVoiceSettings?: () => void;
  onOpenGenerationSettings?: () => void;
  onOpenPersonaSettings?: () => void;
  storyShowAiHints?: boolean;
  onToggleStoryAiHints?: (next: boolean) => void;
  onOpenStoryNewChapter?: () => void;
  onOpenStoryDocumentIo?: () => void;
  storyFontFamily?: "serif" | "sans";
  onChangeStoryFontFamily?: (next: "serif" | "sans") => void;
  storyFontSize?: 16 | 18 | 20;
  onChangeStoryFontSize?: (next: 16 | 18 | 20) => void;
  storyPageWidth?: "narrow" | "normal" | "wide";
  onChangeStoryPageWidth?: (next: "narrow" | "normal" | "wide") => void;
  isStoryOutlineOpen?: boolean;
  onToggleStoryOutline?: () => void;
  onToggleStoryZenMode?: () => void;
}

export function ChatHeader({
  isCompact = false,
  onOpenSidebar,
  isInspectorOpen,
  onToggleInspector,
  onOpenXRay,
  onOpenCodex,
  onOpenStylePassport,
  onEditCharacter,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  onOpenSettings,
  onOpenVoiceSettings,
  onOpenGenerationSettings,
  onOpenPersonaSettings,
  storyShowAiHints = false,
  onToggleStoryAiHints,
  onOpenStoryNewChapter,
  onOpenStoryDocumentIo,
  storyFontFamily = "serif",
  onChangeStoryFontFamily,
  storyFontSize = 18,
  onChangeStoryFontSize,
  storyPageWidth = "normal",
  onChangeStoryPageWidth,
  isStoryOutlineOpen = false,
  onToggleStoryOutline,
  onToggleStoryZenMode,
}: ChatHeaderProps) {
  const {
    activeChat,
    activeCharacter,
    scenes,
    worldState,
    personas,
    activePersona,
    contextPreview,
    isArchivingActiveChat,
    pendingPatchesCount,
    archivistError,
    clearArchivistError,
    runArchivist,
    exportChat,
    setChatPersona,
  } = useChat();
  const { settings } = useSettings();

  const activeScene = useMemo(() => {
    if (scenes.length === 0) return null;
    const sorted = [...scenes].sort((a, b) => a.orderIndex - b.orderIndex);
    const open = sorted.filter((s) => !s.isClosed);
    return open[open.length - 1] ?? sorted[sorted.length - 1] ?? null;
  }, [scenes]);

  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isPersonaPickerOpen, setIsPersonaPickerOpen] = useState(false);
  const characterAvatarUrl = useAvatarUrl(activeCharacter?.avatarPath);

  if (!activeChat) return null;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const title = activeChat.title || activeCharacter?.name || "fatum";
  const rawModelName =
    activeProfile?.modelId.trim() || activeProfile?.name || "Локальная модель";
  const modelName = formatModelDisplayName(
    activeProfile?.modelId,
    activeProfile?.name || "Локальная модель"
  );
  const isGmMode = activeChat.mode === "gm";
  const isStoryMode = activeChat.mode === "story";
  const usedTokens = contextPreview
    ? formatCompactTokens(contextPreview.totalEstimatedTokens)
    : null;
  const maxTokens = formatCompactTokens(
    contextPreview?.contextLimit ?? settings.generation.contextLength
  );
  const contextUsage = `${usedTokens ?? "—"} / ${maxTokens}`;

  if (isCompact) {
    const closeSheet = () => {
      setIsSheetOpen(false);
      setIsPersonaPickerOpen(false);
    };
    const fromSheet = (action: () => void) => () => {
      closeSheet();
      action();
    };
    const tempDisplay = settings.generation.temperature.enabled
      ? settings.generation.temperature.value.toFixed(2).replace(/\.?0+$/, "")
      : "—";

    const menuButton = (
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Список чатов"
        className={MOBILE_ICON_BUTTON_CLASS}
      >
        <MenuIcon className="w-6 h-6" strokeWidth={1.8} />
      </button>
    );
    const renderMoreButton = (label: string) => (
      <button
        type="button"
        onClick={() => setIsSheetOpen(true)}
        aria-label={label}
        className={MOBILE_ICON_BUTTON_CLASS}
      >
        <MoreVerticalIcon className="w-6 h-6" strokeWidth={1.8} />
      </button>
    );
    const renderTitle = (
      label: string,
      onClick: () => void,
      badge: ReactNode,
      heading: string,
      subtitle: string
    ) => (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="flex-1 min-w-0 h-12 flex items-center gap-3 text-left text-primary active:opacity-80 transition-opacity cursor-pointer"
      >
        {badge}
        <span className="min-w-0 flex flex-col gap-0.5">
          <span className="text-[17px] leading-[22px] font-semibold text-primary truncate">
            {heading}
          </span>
          <span className="text-[13px] leading-[16px] text-secondary truncate">
            {subtitle}
          </span>
        </span>
      </button>
    );
    const renderModeBadge = (icon: ReactNode) => (
      <span className="w-10 h-10 rounded-[12px] bg-accent-surface border border-accent/35 text-accent flex items-center justify-center shrink-0">
        {icon}
      </span>
    );
    const contextRow = onOpenXRay && (
      <MobileMenuRow
        icon={<ContextIcon strokeWidth={1.8} />}
        label="Контекст и память"
        description={
          usedTokens ? `${contextUsage} токенов` : "Состав собранного контекста"
        }
        mono={usedTokens !== null}
        onClick={fromSheet(onOpenXRay)}
      />
    );
    const generationRow = onOpenGenerationSettings && (
      <MobileMenuRow
        icon={<ParametersIcon strokeWidth={1.8} />}
        label="Модель и генерация"
        description={`${modelName} · T = ${tempDisplay}`}
        onClick={fromSheet(onOpenGenerationSettings)}
      />
    );
    const renderExportAndSettings = (exportLabel: string) => (
      <>
        <MobileMenuAction
          icon={<ExportIcon strokeWidth={1.8} />}
          label={exportLabel}
          onClick={fromSheet(() => void exportChat(activeChat.id))}
        />
        {onOpenSettings && (
          <MobileMenuAction
            icon={<SettingsIcon strokeWidth={1.8} />}
            label="Настройки приложения"
            onClick={fromSheet(onOpenSettings)}
          />
        )}
      </>
    );

    if (isGmMode) {
      const subtitle = activeScene
        ? formatNumberedTitle("Сцена", activeScene.orderIndex, activeScene.title)
        : worldState.currentLocationName?.trim() || "GM-кампания";
      return (
        <>
          <MobileHeader
            left={onOpenSidebar && menuButton}
            center={renderTitle(
              `Консоль Мастера: ${title}`,
              onToggleInspector,
              renderModeBadge(<AdventureIcon className="w-5 h-5" strokeWidth={1.8} />),
              title,
              subtitle
            )}
            right={
              <div className="flex items-center shrink-0">
                {isArchivingActiveChat && (
                  <span
                    aria-label="Архивариус обновляет память"
                    className="w-8 h-9 flex items-center justify-center text-accent"
                  >
                    <LoaderIcon className="w-4 h-4 animate-spin" strokeWidth={2} />
                  </span>
                )}

                {onOpenCodex && (
                  <button
                    type="button"
                    onClick={onOpenCodex}
                    aria-label={
                      pendingPatchesCount > 0
                        ? `Живой Кодекс (патчей Архивариуса: ${pendingPatchesCount})`
                        : "Живой Кодекс"
                    }
                    className="relative w-11 h-11 rounded-[12px] bg-surface border border-hairline flex items-center justify-center text-primary active:bg-hover transition-colors cursor-pointer shrink-0"
                  >
                    <CodexIcon className="w-[18px] h-[18px]" strokeWidth={1.9} />
                    {pendingPatchesCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent border-2 border-canvas text-on-accent text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                        {pendingPatchesCount}
                      </span>
                    )}
                  </button>
                )}

                {renderMoreButton("Меню кампании")}
              </div>
            }
          />

          <MobileChatMenuSheet
            isOpen={isSheetOpen}
            onClose={closeSheet}
            ariaLabel="Меню кампании"
            title={title}
            subtitle={`GM-кампания · ${activeScene ? `Сцена ${activeScene.orderIndex}` : "Активна"}`}
            renameLabel="Переименовать кампанию"
            deleteLabel="Удалить кампанию"
            deleteHeading="Удалить кампанию?"
            deletePrompt={`Кампания «${title}», все её сцены и записи Живого Кодекса будут удалены без возможности восстановления.`}
            primaryItems={
              <>
                <MobileMenuRow
                  icon={<AdventureIcon strokeWidth={1.8} />}
                  label="Консоль Мастера"
                  description="Сцена, ширма, скрытые правила"
                  onClick={fromSheet(onToggleInspector)}
                />
                {onOpenCodex && (
                  <MobileMenuRow
                    icon={<CodexIcon strokeWidth={1.8} />}
                    label="Живой Кодекс"
                    description="Персонажи, локации, лор и связи"
                    onClick={fromSheet(onOpenCodex)}
                  />
                )}
                {pendingPatchesCount > 0 && onOpenArchivistReview && (
                  <MobileMenuRow
                    highlighted
                    icon={<JournalIcon strokeWidth={1.8} />}
                    label="Очередь Архивариуса"
                    description={`Новых обновлений памяти: +${pendingPatchesCount}`}
                    onClick={fromSheet(onOpenArchivistReview)}
                  />
                )}
                {contextRow}
              </>
            }
            secondaryItemsBefore={generationRow}
            secondaryItemsAfter={renderExportAndSettings("Экспорт кампании")}
          />
        </>
      );
    }

    if (isStoryMode) {
      const location = worldState.currentLocationName?.trim();
      const subtitle = activeScene
        ? formatNumberedTitle(
            "Глава",
            activeScene.orderIndex,
            location || activeScene.title
          )
        : location || "История";
      const openPassport = onOpenStylePassport ?? onToggleInspector;
      return (
        <>
          <MobileHeader
            left={onOpenSidebar && menuButton}
            center={renderTitle(
              `Паспорт и главы: ${title}`,
              openPassport,
              renderModeBadge(<StoryIcon className="w-5 h-5" strokeWidth={1.8} />),
              title,
              subtitle
            )}
            right={
              <div className="flex items-center shrink-0">
                {onOpenCodex && (
                  <button
                    type="button"
                    onClick={onOpenCodex}
                    aria-label="Живой Кодекс"
                    className="w-11 h-12 shrink-0 flex items-center justify-center text-accent active:opacity-70 transition-opacity cursor-pointer"
                  >
                    <CodexIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  </button>
                )}
                {renderMoreButton("Меню Истории")}
              </div>
            }
          />

          <MobileChatMenuSheet
            isOpen={isSheetOpen}
            onClose={closeSheet}
            ariaLabel="Меню Истории"
            title={title}
            subtitle={`История · ${activeScene ? `Глава ${activeScene.orderIndex}` : "Документ"}`}
            renameLabel="Переименовать Историю"
            deleteLabel="Удалить Историю"
            deleteHeading="Удалить Историю?"
            deletePrompt={`История «${title}», все её главы, биты и записи Кодекса будут удалены без возможности восстановления.`}
            primaryItems={
              <>
                <MobileMenuRow
                  icon={<StoryIcon strokeWidth={1.8} />}
                  label="Паспорт и главы"
                  description="Стиль, POV, место и участники"
                  onClick={fromSheet(openPassport)}
                />
                {onOpenStoryNewChapter && (
                  <MobileMenuRow
                    icon={<PlusIcon strokeWidth={1.8} />}
                    label="Новая глава"
                    description="Закрыть текущую и начать следующую"
                    onClick={fromSheet(onOpenStoryNewChapter)}
                  />
                )}
                {onOpenStoryDocumentIo && (
                  <MobileMenuRow
                    icon={<ExportIcon strokeWidth={1.8} />}
                    label="Документ Истории"
                    description="Экспорт и импорт DOCX, PDF, MD, TXT"
                    onClick={fromSheet(onOpenStoryDocumentIo)}
                  />
                )}
                {onToggleStoryAiHints && (
                  <div className="w-full min-h-[58px] px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <ShowIcon
                        className="w-[21px] h-[21px] text-accent shrink-0"
                        strokeWidth={1.8}
                      />
                      <div className="min-w-0">
                        <div className="text-[15.5px] font-medium text-primary">
                          Показывать ИИ-границы
                        </div>
                        <div className="text-[12.5px] text-secondary truncate">
                          Подсветка сгенерированных фрагментов
                        </div>
                      </div>
                    </div>
                    <MobileSwitch
                      checked={storyShowAiHints}
                      onChange={onToggleStoryAiHints}
                      ariaLabel="Показывать ИИ-границы"
                    />
                  </div>
                )}
              </>
            }
            secondaryItemsBefore={
              <>
                {contextRow}
                {generationRow}
              </>
            }
          />
        </>
      );
    }

    const displayName = activeCharacter?.name || title;
    const subtitle = activeCharacter?.tagline?.trim() || modelName;
    return (
      <>
        <MobileHeader
          left={onOpenSidebar && menuButton}
          center={renderTitle(
            `О персонаже: ${displayName}`,
            onToggleInspector,
            characterAvatarUrl ? (
              <img
                src={characterAvatarUrl}
                alt={displayName}
                draggable={false}
                className="w-10 h-10 rounded-[12px] object-cover shrink-0 bg-accent-surface select-none"
              />
            ) : (
              <span className="w-10 h-10 rounded-[12px] bg-accent-surface text-accent text-[14px] font-semibold flex items-center justify-center shrink-0">
                {getInitials(displayName)}
              </span>
            ),
            displayName,
            subtitle
          )}
          right={renderMoreButton("Меню чата")}
        />

        <MobileChatMenuSheet
          isOpen={isSheetOpen}
          onClose={closeSheet}
          ariaLabel="Меню чата"
          title={displayName}
          subtitle={`Диалог · ${subtitle}`}
          renameLabel="Переименовать чат"
          deleteLabel="Удалить чат"
          deleteHeading="Удалить чат?"
          deletePrompt={`Диалог «${displayName}» и все его сообщения будут удалены без возможности восстановления.`}
          subview={
            isPersonaPickerOpen ? (
              <div className="px-4 pt-1 pb-2 flex flex-col gap-2 overflow-y-auto">
                <div className="px-1 text-[18px] font-semibold text-primary">
                  Персона в этом чате
                </div>
                {personas.map((p) => {
                  const isSelected = activePersona?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        void setChatPersona(activeChat.id, p.id);
                        closeSheet();
                      }}
                      className={[
                        "min-h-[60px] px-3.5 py-2.5 rounded-[16px] border flex items-center gap-3 text-left cursor-pointer",
                        isSelected
                          ? "bg-accent-surface border-accent text-primary"
                          : "bg-surface border-hairline text-primary active:bg-hover",
                      ].join(" ")}
                    >
                      <span className="w-10 h-10 rounded-full bg-accent-surface text-accent text-[15px] font-semibold flex items-center justify-center shrink-0">
                        {p.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="text-[16px] font-semibold truncate">
                          {p.name}
                        </span>
                        <span className="text-[13px] text-secondary truncate">
                          {p.description.trim() ||
                            (p.isDefault ? "Персона по умолчанию" : "Без описания")}
                        </span>
                      </span>
                      {isSelected && (
                        <span className="text-[13px] font-medium text-accent shrink-0">
                          Выбрано
                        </span>
                      )}
                    </button>
                  );
                })}

                {onOpenPersonaSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      closeSheet();
                      onOpenPersonaSettings();
                    }}
                    className="mt-1 h-12 rounded-[24px] border border-hairline bg-transparent active:bg-hover text-accent text-[15px] font-medium cursor-pointer shrink-0"
                  >
                    Управлять персонами
                  </button>
                )}
              </div>
            ) : undefined
          }
          primaryItems={
            <>
              <MobileMenuRow
                icon={<CharacterSettingsIcon strokeWidth={1.8} />}
                label="О персонаже и модели"
                description="Карточка, описание и контекст"
                onClick={fromSheet(onToggleInspector)}
              />
              {personas.length > 0 && (
                <MobileMenuRow
                  icon={<CharacterIcon strokeWidth={1.8} />}
                  label="Персона в чате"
                  description="Ваша роль в этом диалоге"
                  trailing={
                    <span className="text-[13.5px] text-secondary truncate max-w-[116px] shrink-0">
                      {activePersona?.name ?? "Вы"}
                    </span>
                  }
                  onClick={() => setIsPersonaPickerOpen(true)}
                />
              )}
              {contextRow}
            </>
          }
          secondaryItemsBefore={generationRow}
          secondaryItemsAfter={renderExportAndSettings("Экспорт чата")}
        />
      </>
    );
  }

  const ttsPill = onOpenVoiceSettings && (
    <TtsMiniPlayer variant="header" onOpenVoiceSettings={onOpenVoiceSettings} />
  );

  // Desktop Manuscript Studio header
  if (isStoryMode) {
    return (
      <header
        className={`story-studio ${HEADER_CLASS} border-story-border bg-story-desk`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {onToggleStoryOutline && (
            <button
              type="button"
              onClick={onToggleStoryOutline}
              aria-pressed={isStoryOutlineOpen}
              aria-label={
                isStoryOutlineOpen ? "Скрыть оглавление" : "Открыть оглавление"
              }
              title={
                isStoryOutlineOpen ? "Скрыть оглавление" : "Открыть оглавление"
              }
              className={[
                "h-8 px-2.5 rounded-[7px] border inline-flex items-center gap-1.5 text-[12px] transition-colors cursor-pointer shrink-0",
                isStoryOutlineOpen
                  ? "bg-accent-surface border-accent/40 text-accent"
                  : "border-transparent text-story-ink-muted hover:text-story-ink hover:bg-story-surface",
              ].join(" ")}
            >
              <OutlineIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span className="hidden @[46rem]/header:inline">Оглавление</span>
            </button>
          )}

          <h1
            title={title}
            className="font-serif text-[15.5px] font-semibold tracking-[-0.01em] text-story-ink truncate min-w-0"
          >
            {title}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {ttsPill}

          <HeaderHelpPopover
            tone="story"
            label="Как работает История"
            heading="Как работает «История»"
            steps={[
              {
                title: "Напишите бит или черновик",
                body: "прямо на листе — коротко опишите, что должно произойти в сцене.",
              },
              {
                title: (
                  <>
                    Нажмите <HeaderKbd tone="story">Ctrl+↵</HeaderKbd>
                  </>
                ),
                body: "— соавтор развернёт абзац или выделение в прозу, либо отшлифует слог.",
              },
              {
                title: "Кликните по фрагменту соавтора",
                body: (
                  <>
                    — откроется панель бита: листайте варианты (
                    <HeaderKbd tone="story">Alt+←/→</HeaderKbd>), правьте бит или
                    переписывайте.
                  </>
                ),
              },
            ]}
          />

          {/* View / Typography popover */}
          <HeaderPopover
            tone="story"
            label="Вид"
            title="Типографика, ширина листа и режим фокуса"
            icon={<TypeIcon className="w-3.5 h-3.5" strokeWidth={1.7} />}
            text="Вид"
            panelClassName="w-[264px] p-3 space-y-3"
          >
            {(close) => (
              <>
                {onChangeStoryFontFamily && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-story-ink-muted block">
                      Шрифт листа
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[8px] bg-story-desk border border-story-border">
                      <button
                        type="button"
                        onClick={() => onChangeStoryFontFamily("serif")}
                        className={[
                          "h-7 rounded-[6px] text-[12px] font-serif transition-colors cursor-pointer",
                          storyFontFamily === "serif"
                            ? "bg-accent text-on-accent font-semibold"
                            : "text-story-ink-muted hover:text-story-ink",
                        ].join(" ")}
                      >
                        Антиква
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeStoryFontFamily("sans")}
                        className={[
                          "h-7 rounded-[6px] text-[12px] font-sans transition-colors cursor-pointer",
                          storyFontFamily === "sans"
                            ? "bg-accent text-on-accent font-semibold"
                            : "text-story-ink-muted hover:text-story-ink",
                        ].join(" ")}
                      >
                        Гротеск
                      </button>
                    </div>
                  </div>
                )}

                {onChangeStoryFontSize && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-story-ink-muted block">
                      Размер текста
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[8px] bg-story-desk border border-story-border">
                      {([16, 18, 20] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => onChangeStoryFontSize(sz)}
                          className={[
                            "h-7 rounded-[6px] text-[12px] tabular-nums transition-colors cursor-pointer",
                            storyFontSize === sz
                              ? "bg-story-surface-hover text-story-ink font-medium border border-story-border"
                              : "text-story-ink-muted hover:text-story-ink",
                          ].join(" ")}
                        >
                          {sz}px
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {onChangeStoryPageWidth && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-story-ink-muted block">
                      Ширина листа
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[8px] bg-story-desk border border-story-border">
                      {(
                        [
                          { id: "narrow", label: "Узкая" },
                          { id: "normal", label: "Обычная" },
                          { id: "wide", label: "Широкая" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeStoryPageWidth(opt.id)}
                          className={[
                            "h-7 rounded-[6px] text-[11.5px] transition-colors cursor-pointer",
                            storyPageWidth === opt.id
                              ? "bg-story-surface-hover text-story-ink font-medium border border-story-border"
                              : "text-story-ink-muted hover:text-story-ink",
                          ].join(" ")}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-1 border-t border-story-border space-y-1">
                  {onToggleStoryAiHints && (
                    <button
                      type="button"
                      onClick={() => onToggleStoryAiHints(!storyShowAiHints)}
                      className="w-full h-8 px-2 rounded-[7px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center justify-between cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShowIcon
                          className="w-3.5 h-3.5 text-story-ink-muted"
                          strokeWidth={1.6}
                        />
                        <span>Подсветка текста ИИ</span>
                      </span>
                      <span
                        className={[
                          "w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center",
                          storyShowAiHints
                            ? "bg-accent border-accent text-on-accent"
                            : "border-story-border",
                        ].join(" ")}
                      >
                        {storyShowAiHints && (
                          <CheckIcon className="w-2.5 h-2.5" strokeWidth={2.5} />
                        )}
                      </span>
                    </button>
                  )}

                  {onToggleStoryZenMode && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        onToggleStoryZenMode();
                      }}
                      className="w-full h-8 px-2 rounded-[7px] hover:bg-story-surface-hover text-[12px] text-story-ink flex items-center justify-between cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <ExpandIcon
                          className="w-3.5 h-3.5 text-story-ink-muted"
                          strokeWidth={1.6}
                        />
                        <span>Режим фокуса</span>
                      </span>
                      <span className="text-[11px] text-story-ink-muted">
                        Esc
                      </span>
                    </button>
                  )}
                </div>
              </>
            )}
          </HeaderPopover>

          {/* Document I/O */}
          {onOpenStoryDocumentIo && (
            <button
              type="button"
              onClick={onOpenStoryDocumentIo}
              aria-label="Экспорт и импорт документа"
              title="Экспорт и импорт документа (TXT, Markdown, Word, PDF)"
              className="h-8 px-2.5 rounded-[7px] border border-transparent hover:border-story-border hover:bg-story-surface text-[12px] text-story-ink-muted hover:text-story-ink inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ExportIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span className="hidden @[38rem]/header:inline">Файл</span>
            </button>
          )}

          {/* Story Inspector toggle */}
          <button
            type="button"
            onClick={onToggleInspector}
            aria-pressed={isInspectorOpen}
            aria-label={
              isInspectorOpen ? "Скрыть инспектор Истории" : "Открыть инспектор Истории"
            }
            title={
              isInspectorOpen
                ? "Скрыть инспектор Истории (Ctrl+.)"
                : "Открыть инспектор Истории (Ctrl+.)"
            }
            className={[
              "h-8 px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
              isInspectorOpen
                ? "bg-accent-surface border-accent/45 text-accent"
                : "border-story-border bg-story-surface hover:bg-story-surface-hover text-story-ink",
            ].join(" ")}
          >
            <CharacterPanelIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
            <span className="hidden @[30rem]/header:inline">Инспектор</span>
          </button>

          <HeaderOverflowMenu
            tone="story"
            label="Меню Истории"
            title={title}
            modelName={modelName}
            rawModelName={rawModelName}
            contextUsage={contextUsage}
            onOpenXRay={onOpenXRay}
            renameHeading="Новое название Истории"
            renameLabel="Переименовать Историю"
            deleteLabel="Удалить Историю"
            deletePrompt={`Удалить «${title}» со всеми главами и вариантами?`}
            itemsBefore={(close) => (
              <>
                {onOpenStylePassport && (
                  <HeaderMenuRow
                    tone="story"
                    icon={<StoryIcon className="text-accent" strokeWidth={1.6} />}
                    label="Стилевой паспорт"
                    onClick={() => {
                      close();
                      onOpenStylePassport();
                    }}
                  />
                )}
                {onOpenCodex && (
                  <HeaderMenuRow
                    tone="story"
                    icon={<CodexIcon strokeWidth={1.6} />}
                    label="Живой Кодекс"
                    onClick={() => {
                      close();
                      onOpenCodex();
                    }}
                  />
                )}
              </>
            )}
          />
        </div>
      </header>
    );
  }

  // Desktop GM campaign header
  if (isGmMode) {
    return (
      <>
        <header className={`${HEADER_CLASS} border-hairline bg-canvas`}>
          <div className="flex items-center gap-2 min-w-0">
            <h1
              title={title}
              className="text-[14.5px] font-semibold tracking-[-0.01em] text-primary truncate min-w-0"
            >
              {title}
            </h1>

            <span className="text-[10px] font-mono text-accent bg-accent-surface border border-accent/35 rounded-[5px] px-1.5 py-0.5 shrink-0 leading-none">
              GM
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {ttsPill}

            <HeaderHelpPopover
              label="Как работает режим Ведущего"
              heading="Как работает режим Ведущего"
              steps={[
                {
                  title: (
                    <>
                      Консоль Ведущего <HeaderKbd>Ctrl+.</HeaderKbd>
                    </>
                  ),
                  body: "— открывает сцену, Ширму и рентген контекста модели.",
                },
                {
                  title: "Живой Кодекс",
                  body: "— карточки персонажей, локаций и фактов мира, которые подаются в контекст сцены.",
                },
                {
                  title: (
                    <>
                      Архивариус и <HeaderKbd>OOC</HeaderKbd>
                    </>
                  ),
                  body: "— Архивариус собирает правки хроники для проверки вслепую, а переключатель OOC в поле ввода передаёт указания вне роли.",
                },
              ]}
            />

            {/* Unified Archivist control */}
            {pendingPatchesCount > 0 && onOpenArchivistReview ? (
              <motion.button
                key="gm-archivist-badge"
                type="button"
                data-press="none"
                onClick={onOpenArchivistReview}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_POP}
                title={`Память: +${pendingPatchesCount} — проверить предложения Архивариуса`}
                aria-label={`Память Архивариуса: ${pendingPatchesCount} предложений`}
                className="w-8 h-8 rounded-[7px] border border-transparent hover:border-hairline hover:bg-surface text-primary inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <JournalCountIcon
                  count={pendingPatchesCount}
                  className="w-[18px] h-[18px]"
                  strokeWidth={1.7}
                />
              </motion.button>
            ) : (
              <button
                type="button"
                disabled={isArchivingActiveChat}
                onClick={() => void runArchivist({ type: "sinceLastSync" })}
                title={
                  isArchivingActiveChat
                    ? "Синхронизация памяти Архивариуса…"
                    : "Синхронизировать память Архивариуса"
                }
                aria-label="Синхронизировать память Архивариуса"
                className="w-8 h-8 rounded-[7px] border border-transparent hover:border-hairline hover:bg-surface text-secondary hover:text-primary inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-55 shrink-0"
              >
                {isArchivingActiveChat ? (
                  <LoaderIcon
                    className="w-4 h-4 animate-spin text-accent"
                    strokeWidth={1.7}
                  />
                ) : (
                  <JournalIcon className="w-4 h-4" strokeWidth={1.6} />
                )}
              </button>
            )}

            {/* Codex ghost button */}
            {onOpenCodex && (
              <button
                type="button"
                onClick={onOpenCodex}
                title="Открыть Живой Кодекс"
                aria-label="Живой Кодекс"
                className="h-8 px-2.5 rounded-[7px] border border-transparent hover:border-hairline hover:bg-surface text-[12px] text-secondary hover:text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <CodexIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span className="hidden @[38rem]/header:inline">Кодекс</span>
              </button>
            )}

            {/* GM Console toggle */}
            <button
              type="button"
              onClick={onToggleInspector}
              aria-pressed={isInspectorOpen}
              aria-label={
                isInspectorOpen
                  ? "Скрыть консоль Ведущего"
                  : "Открыть консоль Ведущего"
              }
              title={
                isInspectorOpen
                  ? "Скрыть консоль Ведущего (Ctrl+.)"
                  : "Открыть консоль Ведущего (Ctrl+.)"
              }
              className={[
                "h-8 px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
                isInspectorOpen
                  ? "bg-accent-surface border-accent/45 text-accent"
                  : "border-hairline bg-surface hover:bg-elevated text-primary",
              ].join(" ")}
            >
              <CharacterPanelIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span className="hidden @[30rem]/header:inline">Консоль</span>
            </button>

            <HeaderOverflowMenu
              label="Меню кампании"
              title={title}
              modelName={modelName}
              rawModelName={rawModelName}
              contextUsage={contextUsage}
              onOpenXRay={onOpenXRay}
              renameHeading="Новое название кампании"
              renameLabel="Переименовать кампанию"
              exportLabel="Экспорт кампании"
              deleteLabel="Удалить кампанию"
              deletePrompt={`Удалить «${title}» со всеми сообщениями и Кодексом?`}
              itemsAfter={(close) => (
                <HeaderMenuRow
                  icon={
                    isArchivingActiveChat ? (
                      <LoaderIcon
                        className="animate-spin motion-reduce:animate-none text-accent"
                        strokeWidth={1.6}
                      />
                    ) : (
                      <SyncMemoryIcon strokeWidth={1.6} />
                    )
                  }
                  label={
                    isArchivingActiveChat
                      ? "Синхронизация…"
                      : "Синхронизировать память"
                  }
                  disabled={isArchivingActiveChat}
                  onClick={() => {
                    close();
                    void runArchivist({ type: "sinceLastSync" });
                  }}
                />
              )}
            />
          </div>
        </header>

        {archivistError && (
          <div
            role="alert"
            className="shrink-0 border-b border-danger/35 bg-danger-subtle px-3 sm:px-4 py-2 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0 text-[12px] text-primary">
              <AlertCircleIcon
                className="w-3.5 h-3.5 text-danger shrink-0"
                strokeWidth={1.7}
              />
              <span className="truncate">{archivistError}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenArchivistSettings && (
                <button
                  type="button"
                  onClick={onOpenArchivistSettings}
                  className="h-6 px-2 rounded-[var(--radius-sm)] bg-surface border border-danger/35 text-[11px] text-primary hover:border-danger/60 cursor-pointer"
                >
                  Настроить Архивариуса
                </button>
              )}
              <button
                type="button"
                onClick={clearArchivistError}
                className="h-6 px-2 rounded-[var(--radius-sm)] text-[11px] text-secondary hover:text-primary cursor-pointer"
              >
                Скрыть
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // Desktop 1-on-1 dialog header
  return (
    <header className={`${HEADER_CLASS} border-hairline bg-canvas`}>
      <h1
        title={title}
        className="text-[14.5px] font-semibold tracking-[-0.01em] text-primary truncate min-w-0"
      >
        {title}
      </h1>

      <div className="flex items-center gap-1.5 shrink-0">
        {ttsPill}

        <HeaderHelpPopover
          label="Как устроен диалог"
          heading="Как устроен диалог"
          steps={[
            {
              title: (
                <>
                  Панель персонажа <HeaderKbd>Ctrl+.</HeaderKbd>
                </>
              ),
              body: "— открывает карточку, быстрое редактирование, смену персоны и рентген контекста модели.",
            },
            {
              title: "Свайпы и подсказки",
              body: "— перелистывайте альтернативные ответы персонажа и открывайте подсказки реплик в поле ввода.",
            },
            {
              title: (
                <>
                  Макросы <HeaderKbd>{"{{char}}"}</HeaderKbd> и{" "}
                  <HeaderKbd>{"{{user}}"}</HeaderKbd>
                </>
              ),
              body: "— автоматически подставляют имя персонажа и вашей активной персоны в промпте и сценарии.",
            },
          ]}
        />

        {/* Character Inspector toggle */}
        <button
          type="button"
          onClick={onToggleInspector}
          aria-pressed={isInspectorOpen}
          aria-label={
            isInspectorOpen
              ? "Скрыть панель персонажа"
              : "Открыть панель персонажа"
          }
          title={
            isInspectorOpen
              ? "Скрыть панель персонажа (Ctrl+.)"
              : "Открыть панель персонажа (Ctrl+.)"
          }
          className={[
            "h-8 px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
            isInspectorOpen
              ? "bg-accent-surface border-accent/45 text-accent"
              : "border-hairline bg-surface hover:bg-elevated text-primary",
          ].join(" ")}
        >
          <CharacterPanelIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
          <span className="hidden @[30rem]/header:inline">Персонаж</span>
        </button>

        <HeaderOverflowMenu
          label="Меню диалога"
          title={title}
          modelName={modelName}
          rawModelName={rawModelName}
          contextUsage={contextUsage}
          onOpenXRay={onOpenXRay}
          renameHeading="Новое название чата"
          renameLabel="Переименовать чат"
          exportLabel="Экспорт чата"
          deleteLabel="Удалить чат"
          deletePrompt={`Удалить «${title}» и все сообщения этого диалога?`}
          itemsAfter={(close) =>
            onEditCharacter &&
            activeCharacter && (
              <HeaderMenuRow
                icon={<CharacterIcon strokeWidth={1.6} />}
                label="Полная карточка персонажа"
                onClick={() => {
                  close();
                  onEditCharacter(activeCharacter.id);
                }}
              />
            )
          }
        />
      </div>
    </header>
  );
}
