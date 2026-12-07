import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Eye,
  EyeOff,
  Feather,
  FileText,
  Loader2,
  Lock,
  Pencil,
  Pin,
  RotateCw,
  Sparkles,
  Terminal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { detectUnsupportedSampler } from "../../lib/errorRecovery";
import { formatShortTime } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_COLLAPSE, SPRING_POP } from "../../lib/motion";
import type {
  Message,
  MessageContextFlag,
  SamplerKey,
  Scene,
  SceneContextMode,
} from "../../types";
import { CharacterAvatar, SegmentedControl, TextArea } from "../ui";
import { ThinkingIndicator } from "../chat/ThinkingIndicator";
import { MarkdownMessage } from "./MarkdownMessage";

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function stripThinkTags(text: string): string {
  if (!text.toLowerCase().includes("<think")) {
    return text;
  }
  return text
    .replace(/<thinking>[\s\S]*?(?:<\/thinking>|$)/gi, "")
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, "")
    .trimStart();
}

function SceneDivider({
  scene,
  sceneIndex,
  prevSceneTitle,
  messageCount,
  hiddenCount,
  isLocallyExpanded,
  isSummarizing,
  onToggleLocalExpand,
  onSummarizeScene,
  onMergeWithPrevious,
  onUpdateScene,
}: {
  scene: Scene;
  sceneIndex: number;
  prevSceneTitle?: string;
  messageCount: number;
  hiddenCount: number;
  isLocallyExpanded: boolean;
  isSummarizing: boolean;
  onToggleLocalExpand: () => void;
  onSummarizeScene: () => void;
  onMergeWithPrevious: () => Promise<void>;
  onUpdateScene: (
    sceneId: string,
    patch: {
      title?: string;
      contextMode?: SceneContextMode;
      summary?: string;
    }
  ) => Promise<void>;
}) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(scene.title);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(scene.summary);
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);
  const [isMerging, setIsMerging] = useState(false);

  useEffect(() => {
    setTitleDraft(scene.title);
  }, [scene.title]);

  useEffect(() => {
    setSummaryDraft(scene.summary);
  }, [scene.summary]);

  useEffect(() => {
    if (messageCount === 0) {
      setConfirmMergeOpen(false);
    }
  }, [messageCount, scene.id]);

  const handleMerge = async () => {
    if (isMerging) return;
    setIsMerging(true);
    try {
      await onMergeWithPrevious();
      setConfirmMergeOpen(false);
    } finally {
      setIsMerging(false);
    }
  };

  const commitTitle = () => {
    setIsRenaming(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== scene.title) {
      void onUpdateScene(scene.id, { title: trimmed });
    } else {
      setTitleDraft(scene.title);
    }
  };

  const commitSummary = () => {
    if (summaryDraft !== scene.summary) {
      void onUpdateScene(scene.id, { summary: summaryDraft });
    }
  };

  const isFolded = scene.contextMode !== "full";

  return (
    <div className="my-4 first:mt-0 space-y-2">
      <div className="py-2 border-y border-hairline flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-mono text-muted shrink-0">
            #{scene.orderIndex}
          </span>
          {isRenaming ? (
            <input
              type="text"
              value={titleDraft}
              autoFocus
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitTitle();
                } else if (e.key === "Escape") {
                  setTitleDraft(scene.title);
                  setIsRenaming(false);
                }
              }}
              className="h-6 px-2 rounded-[4px] bg-elevated border border-accent text-[12.5px] font-medium text-primary focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsRenaming(true)}
              title="Нажмите, чтобы переименовать сцену"
              className="text-[12.5px] font-medium text-primary hover:text-accent transition-colors duration-150 truncate cursor-pointer"
            >
              {scene.title}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsSummaryOpen((v) => !v)}
            className={[
              "h-7 px-2 rounded-[var(--radius-sm)] border text-[11.5px] inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer",
              isSummaryOpen || scene.summary.trim()
                ? "bg-elevated border-hairline text-primary"
                : "bg-transparent border-hairline text-muted hover:text-primary",
            ].join(" ")}
          >
            <FileText className="w-3 h-3" strokeWidth={1.6} />
            <span>Сводка</span>
          </button>

          <SegmentedControl<SceneContextMode>
            ariaLabel={`Режим контекста сцены ${scene.title}`}
            value={scene.contextMode as SceneContextMode}
            options={[
              { value: "full", label: "Full" },
              { value: "summary", label: "Summary" },
              { value: "muted", label: "Muted" },
            ]}
            onChange={(mode) =>
              void onUpdateScene(scene.id, { contextMode: mode })
            }
          />

          {sceneIndex > 0 && (
            <button
              type="button"
              disabled={isMerging}
              onClick={() => {
                if (messageCount === 0) {
                  void handleMerge();
                } else {
                  setConfirmMergeOpen((v) => !v);
                }
              }}
              title={
                messageCount === 0
                  ? "Отменить новую сцену и вернуться к предыдущей"
                  : "Объединить с предыдущей сценой (сообщения сохранятся)"
              }
              aria-label={
                messageCount === 0
                  ? "Отменить новую сцену и вернуться к предыдущей"
                  : "Объединить с предыдущей сценой (сообщения сохранятся)"
              }
              className={[
                "w-7 h-7 rounded-[var(--radius-sm)] border inline-flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-45",
                confirmMergeOpen
                  ? "bg-accent-subtle border-accent/50 text-accent"
                  : "bg-transparent border-transparent hover:border-hairline text-[var(--text-secondary)] hover:text-accent",
              ].join(" ")}
            >
              {isMerging ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin text-accent"
                  strokeWidth={1.6}
                />
              ) : (
                <Undo2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
            </button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {confirmMergeOpen && messageCount > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline px-3 py-2 flex items-center justify-between gap-3 flex-wrap">
              <span className="text-[12px] text-primary/90 [overflow-wrap:anywhere]">
                Объединить «{scene.title}» с предыдущей сценой? Все сообщения сохранятся и перейдут в «{prevSceneTitle ?? "предыдущую сцену"}».
              </span>
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => setConfirmMergeOpen(false)}
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:bg-elevated text-[11.5px] text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => void handleMerge()}
                  className="h-7 px-3 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[11.5px] font-medium text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isMerging ? "Объединение…" : "Объединить"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {isSummaryOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted flex-wrap">
                <span>Сводка сцены (используется в режиме Summary)</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={isSummarizing}
                    onClick={onSummarizeScene}
                    className="h-6 px-2 rounded-[4px] border border-hairline bg-canvas hover:bg-elevated text-primary inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {isSummarizing ? (
                      <Loader2 className="w-3 h-3 animate-spin text-accent" />
                    ) : (
                      <Sparkles className="w-3 h-3 text-accent" />
                    )}
                    <span>
                      {isSummarizing ? "Генерация…" : "Сгенерировать сводку"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={commitSummary}
                    className="text-accent hover:underline cursor-pointer"
                  >
                    Сохранить
                  </button>
                </div>
              </div>
              <TextArea
                rows={3}
                autoGrow
                maxAutoHeight={180}
                value={summaryDraft}
                onChange={(e) => setSummaryDraft(e.target.value)}
                onBlur={commitSummary}
                placeholder="Кратко опишите ключевые события и итоги сцены…"
                className="text-[12.5px]"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {isFolded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_COLLAPSE}
            className="overflow-hidden"
          >
            <div className="rounded-[var(--radius-md)] bg-recessed border border-hairline px-3.5 py-2.5 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="text-[11.5px] font-mono text-muted">
                  {scene.contextMode === "summary"
                    ? `Сцена свёрнута в сводку · скрыто сообщений: ${hiddenCount}`
                    : `Сцена заглушена (Muted) · скрыто сообщений: ${hiddenCount}`}
                </div>
                {scene.summary.trim() && (
                  <p className="text-[12.5px] leading-[1.45] text-muted line-clamp-2">
                    {scene.summary}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onToggleLocalExpand}
                className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:bg-elevated/80 text-[11.5px] text-primary inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer"
              >
                <Eye className="w-3 h-3 text-muted" strokeWidth={1.6} />
                <span>
                  {isLocallyExpanded ? "Скрыть сообщения" : "Показать сообщения"}
                </span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ChatFeed() {
  const { settings, updateSettingsImmediate } = useSettings();
  const { showTimestamps, showTokenCount } = settings.appearance;
  const { autoScroll } = settings.general;

  const {
    activeChatId,
    activeChat,
    activeCharacter,
    scenes,
    messages,
    isLoading,
    isGenerating,
    streamingMessageId,
    newlyAddedMessageId,
    isStreamingReasoning,
    isStreamingGmSecret,
    generationError,
    clearGenerationError,
    retryLastGeneration,
    generateReply,
    editMessage,
    removeMessage,
    switchSwipe,
    updateScene,
    mergeSceneWithPrevious,
    summarizeSceneAction,
    summarizingSceneIds,
    activePersonaName,
    setMessageContextFlag,
  } = useChat();

  const bottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftContent, setDraftContent] = useState("");
  const [expandedFoldedScenes, setExpandedFoldedScenes] = useState<
    Record<string, boolean>
  >({});
  const [expandedDrafts, setExpandedDrafts] = useState<Record<string, boolean>>(
    {}
  );

  const isGmMode = activeChat?.mode === "gm";
  const isStoryMode = activeChat?.mode === "story";
  const hasChapters = isGmMode || isStoryMode;
  const personaName = activePersonaName;
  const effectiveCharName = isGmMode
    ? activeChat?.title || "ГМ"
    : activeCharacter?.name;

  const streamingMsg = streamingMessageId
    ? messages.find((m) => m.id === streamingMessageId)
    : undefined;
  const activeStreamingText = streamingMsg
    ? (streamingMsg.swipes[streamingMsg.activeSwipe] ?? streamingMsg.swipes[0] ?? "")
    : "";

  useEffect(() => {
    setExpandedFoldedScenes({});
  }, [activeChatId]);

  useEffect(() => {
    if (!autoScroll) return;
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [
    messages.length,
    activeChatId,
    autoScroll,
    activeStreamingText.length,
    isStreamingReasoning,
  ]);

  const getMessageText = (msg: Message): string => {
    return msg.swipes[msg.activeSwipe] ?? msg.swipes[0] ?? "";
  };

  const getDisplayText = (raw: string): string => {
    const clean = stripThinkTags(raw);
    if (isStoryMode) {
      return clean;
    }
    return applyMessageMacros(clean, effectiveCharName, personaName);
  };

  const getAuthorName = (msg: Message): string => {
    if (msg.role === "user") {
      return personaName.trim() || "Вы";
    }
    if (msg.role === "system") {
      return "Система";
    }
    if (isStoryMode) {
      return activeChat?.title || "История";
    }
    if (isGmMode) {
      return activeChat?.title || "Мастер";
    }
    return activeCharacter?.name ?? "Ассистент";
  };

  const handleCopy = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(getDisplayText(getMessageText(message)));
      setCopiedId(message.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === message.id ? null : prev));
      }, 1500);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const startEditing = (message: Message) => {
    setEditingId(message.id);
    setDraftContent(getMessageText(message));
  };

  const commitEdit = async (messageId: string) => {
    const trimmed = draftContent.trim();
    setEditingId(null);
    if (trimmed) {
      await editMessage(messageId, trimmed);
    }
  };

  const toggleFlag = async (
    message: Message,
    targetFlag: MessageContextFlag
  ) => {
    const nextFlag: MessageContextFlag =
      message.contextFlag === targetFlag ? "normal" : targetFlag;
    await setMessageContextFlag(message.id, nextFlag);
  };

  const lastAssistantId = [...messages]
    .reverse()
    .find((m) => m.role === "assistant")?.id;

  const unsupportedSampler = generationError
    ? detectUnsupportedSampler(generationError, settings.generation)
    : null;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const handleDisableSamplerAndRetry = async (samplerKey: SamplerKey) => {
    const modelId = activeProfile?.modelId.trim();
    await updateSettingsImmediate((prev) => {
      const currentExcluded =
        modelId && prev.generation.excludedByModel?.[modelId]
          ? prev.generation.excludedByModel[modelId]
          : [];
      const nextExcluded =
        modelId && !currentExcluded.includes(samplerKey)
          ? [...currentExcluded, samplerKey]
          : currentExcluded;

      return {
        ...prev,
        generation: {
          ...prev.generation,
          activePresetId: "custom",
          [samplerKey]: {
            ...prev.generation[samplerKey],
            enabled: false,
          },
          excludedByModel: modelId
            ? {
                ...prev.generation.excludedByModel,
                [modelId]: nextExcluded,
              }
            : prev.generation.excludedByModel,
        },
      };
    });
    await retryLastGeneration();
  };

  const renderMessageItem = (message: Message) => {
    const isUser = message.role === "user";
    const isAssistant = message.role === "assistant";
    const isEditing = editingId === message.id;
    const isStreamingThis = isGenerating && streamingMessageId === message.id;
    const content = getMessageText(message);
    const displayContent = getDisplayText(content);
    const hasVisibleContent = displayContent.trim().length > 0;
    const showThinkingIndicator =
      isAssistant && isStreamingThis && (isStreamingReasoning || !hasVisibleContent);
    const swipeCount = message.swipes.length;
    const isLastAssistant = isAssistant && message.id === lastAssistantId;

    const flag = message.contextFlag;
    const isPinned = isGmMode && flag === "pinned";
    const isMuted = hasChapters && flag === "muted";
    const isOoc = isGmMode && flag === "ooc";
    const isOocExpired = isOoc && (message.oocTtl ?? 0) <= 0;
    const hasAuthorDraft = Boolean(isStoryMode && message.authorDraft?.trim());
    const isDraftExpanded = Boolean(expandedDrafts[message.id]);

    const shouldAnimateEntry = message.id === newlyAddedMessageId;

    return (
      <motion.article
        key={message.id}
        initial={shouldAnimateEntry ? { opacity: 0, y: 12 } : false}
        animate={{ opacity: isMuted || isOocExpired ? 0.45 : 1, y: 0 }}
        transition={SPRING_POP}
        className={[
          "group min-w-0 py-5 border-b border-hairline last:border-b-0",
          isPinned ? "border-l-2 border-l-accent pl-3.5" : "",
        ].join(" ")}
      >
        {/* Editorial message header */}
        <div className="flex items-center justify-between gap-3 mb-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
            {isUser ? (
              <span
                aria-hidden="true"
                className="w-1.5 h-3.5 rounded-[2px] bg-accent shrink-0"
              />
            ) : isGmMode ? (
              <span className="w-5 h-5 rounded-[4px] bg-recessed border border-hairline flex items-center justify-center text-accent shrink-0">
                <Compass className="w-3 h-3" strokeWidth={1.6} />
              </span>
            ) : isStoryMode ? (
              <span className="w-5 h-5 rounded-[4px] bg-recessed border border-hairline flex items-center justify-center text-accent shrink-0">
                <Feather className="w-3 h-3" strokeWidth={1.6} />
              </span>
            ) : (
              <CharacterAvatar
                name={activeCharacter?.name ?? "Ассистент"}
                avatarPath={activeCharacter?.avatarPath}
                size="xs"
              />
            )}

            <span className="text-[13px] font-medium text-primary truncate max-w-full">
              {getAuthorName(message)}
            </span>

            {hasAuthorDraft && (
              <button
                type="button"
                onClick={() =>
                  setExpandedDrafts((prev) => ({
                    ...prev,
                    [message.id]: !prev[message.id],
                  }))
                }
                title="Показать исходный набросок соавтора"
                className={[
                  "px-1.5 py-0.5 rounded-[4px] border text-[10.5px] font-mono transition-colors cursor-pointer",
                  isDraftExpanded
                    ? "bg-accent-subtle border-accent/40 text-accent"
                    : "bg-recessed border-hairline text-muted hover:text-primary",
                ].join(" ")}
              >
                Набросок
              </button>
            )}

            {showTimestamps && (
              <span className="text-[11.5px] text-muted">
                {formatShortTime(message.createdAt)}
              </span>
            )}

            {isPinned && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle text-accent text-[10.5px] font-mono">
                Pinned
              </span>
            )}

            {isMuted && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-elevated border border-hairline text-muted text-[10.5px] font-mono">
                Muted
              </span>
            )}

            {isOoc && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-recessed border border-hairline text-muted text-[10.5px] font-mono">
                {isOocExpired
                  ? "OOC · истёк"
                  : `OOC · осталось ${message.oocTtl} ход.`}
              </span>
            )}

            {isStreamingThis && !showThinkingIndicator && (
              <span className="text-[11px] font-mono text-accent">
                генерация…
              </span>
            )}
          </div>

          {/* Quiet hover actions */}
          {!isEditing && !isStreamingThis && (
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
              {isAssistant && swipeCount > 1 && (
                <div className="flex items-center gap-0.5 mr-1 px-1 rounded-[4px] border border-hairline bg-recessed">
                  <button
                    type="button"
                    disabled={message.activeSwipe === 0}
                    onClick={() =>
                      void switchSwipe(message.id, message.activeSwipe - 1)
                    }
                    aria-label="Предыдущий вариант"
                    className="w-5 h-6 flex items-center justify-center text-muted hover:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                  <span className="text-[11px] font-mono text-muted px-0.5">
                    {message.activeSwipe + 1} / {swipeCount}
                  </span>
                  <button
                    type="button"
                    disabled={message.activeSwipe >= swipeCount - 1}
                    onClick={() =>
                      void switchSwipe(message.id, message.activeSwipe + 1)
                    }
                    aria-label="Следующий вариант"
                    className="w-5 h-6 flex items-center justify-center text-muted hover:text-primary disabled:opacity-30 cursor-pointer disabled:cursor-default"
                  >
                    <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                </div>
              )}

              {isGmMode && (
                <>
                  <button
                    type="button"
                    onClick={() => void toggleFlag(message, "pinned")}
                    aria-label="Закрепить в контексте (Pin)"
                    title={isPinned ? "Открепить" : "Закрепить (Pin)"}
                    className={[
                      "w-7 h-7 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
                      isPinned
                        ? "text-accent bg-accent-subtle"
                        : "text-muted hover:text-primary hover:bg-elevated",
                    ].join(" ")}
                  >
                    <Pin className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFlag(message, "muted")}
                    aria-label="Исключить из контекста (Mute)"
                    title={isMuted ? "Вернуть в контекст" : "Исключить (Mute)"}
                    className={[
                      "w-7 h-7 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
                      isMuted
                        ? "text-primary bg-elevated"
                        : "text-muted hover:text-primary hover:bg-elevated",
                    ].join(" ")}
                  >
                    <EyeOff className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFlag(message, "ooc")}
                    aria-label="Отметить как OOC"
                    title={isOoc ? "Убрать метку OOC" : "Отметить как OOC"}
                    className={[
                      "w-7 h-7 rounded-md flex items-center justify-center transition-colors duration-150 cursor-pointer",
                      isOoc
                        ? "text-accent bg-accent-subtle"
                        : "text-muted hover:text-primary hover:bg-elevated",
                    ].join(" ")}
                  >
                    <Terminal className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleCopy(message)}
                aria-label="Копировать сообщение"
                title="Копировать"
                className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
              >
                {copiedId === message.id ? (
                  <Check className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                ) : (
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                )}
              </button>

              <button
                type="button"
                onClick={() => startEditing(message)}
                aria-label="Редактировать сообщение"
                title="Редактировать"
                className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>

              {(isLastAssistant || (isStoryMode && isAssistant)) && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() =>
                    void generateReply({
                      mode: "regenerate",
                      messageId: message.id,
                    })
                  }
                  aria-label="Регенерировать ответ"
                  title={
                    isStoryMode
                      ? "Переписать фрагмент по исходному наброску (новый свайп)"
                      : "Регенерировать (новый свайп)"
                  }
                  className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer disabled:opacity-40"
                >
                  <RotateCw className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              )}

              <button
                type="button"
                onClick={() => void removeMessage(message.id, false)}
                aria-label="Удалить сообщение"
                title="Удалить"
                className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-accent hover:bg-elevated transition-colors duration-150 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>
          )}
        </div>

        {/* Optional collapsible co-author raw draft preview in Story mode */}
        <AnimatePresence initial={false}>
          {hasAuthorDraft && isDraftExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={SPRING_COLLAPSE}
              className="overflow-hidden mb-3"
            >
              <div className="rounded-[var(--radius-sm)] border border-hairline bg-recessed px-3 py-2 text-[12px] leading-[1.5] text-muted whitespace-pre-wrap [overflow-wrap:anywhere]">
                <span className="block text-[10.5px] font-mono uppercase tracking-wider text-muted/80 mb-1">
                  Исходный набросок
                </span>
                {message.authorDraft}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Editorial content or inline editor */}
        {isEditing ? (
          <div className="space-y-2">
            <textarea
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              rows={5}
              className="w-full rounded-md bg-elevated border border-hairline focus:border-accent p-3 text-[length:var(--text-body-size)] leading-[var(--text-body-leading)] text-primary focus:outline-none resize-y"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="h-7 px-2.5 rounded-md border border-hairline text-[12px] text-muted hover:text-primary hover:bg-elevated flex items-center gap-1 transition-colors duration-150 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Отмена</span>
              </button>
              <button
                type="button"
                onClick={() => void commitEdit(message.id)}
                className="h-7 px-3 rounded-md bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
              >
                Сохранить
              </button>
            </div>
          </div>
        ) : isOoc ? (
          <div className="rounded-[var(--radius-sm)] bg-recessed border border-hairline px-3 py-2 font-mono text-[13px] leading-[1.55] text-primary whitespace-pre-wrap [overflow-wrap:anywhere]">
            {displayContent}
          </div>
        ) : (
          <>
            {hasVisibleContent && (
              <MarkdownMessage
                content={displayContent}
                isStreaming={isStreamingThis}
              />
            )}
            {showThinkingIndicator && (
              <div className={hasVisibleContent ? "mt-2" : ""}>
                <ThinkingIndicator
                  modelId={message.model ?? activeProfile?.modelId}
                />
              </div>
            )}
            {isStreamingThis && isStreamingGmSecret && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-mono text-muted">
                <Lock className="w-3 h-3 text-accent" strokeWidth={1.6} />
                <span>Мастер делает заметку за ширмой…</span>
              </div>
            )}
            {showTokenCount && !isStreamingThis && hasVisibleContent && (
              <div className="mt-2 text-[11px] font-mono text-muted">
                ~{message.tokenCount ?? estimateTokens(displayContent)} tok
              </div>
            )}
          </>
        )}
      </motion.article>
    );
  };

  const renderGmFeed = () => {
    const sortedScenes = [...scenes].sort(
      (a, b) => a.orderIndex - b.orderIndex
    );
    const knownSceneIds = new Set(sortedScenes.map((s) => s.id));
    const unlinkedMessages = messages.filter(
      (m) => !m.sceneId || !knownSceneIds.has(m.sceneId)
    );

    return (
      <div>
        {sortedScenes.map((scene, sceneIdx) => {
          const sceneMessages = messages.filter((m) => m.sceneId === scene.id);
          const isFolded = scene.contextMode !== "full";
          const isLocallyExpanded = Boolean(expandedFoldedScenes[scene.id]);
          const showMessages = !isFolded || isLocallyExpanded;
          const prevScene = sceneIdx > 0 ? sortedScenes[sceneIdx - 1] : undefined;

          return (
            <div key={scene.id}>
              <SceneDivider
                scene={scene}
                sceneIndex={sceneIdx}
                prevSceneTitle={prevScene?.title}
                messageCount={sceneMessages.length}
                hiddenCount={sceneMessages.length}
                isLocallyExpanded={isLocallyExpanded}
                isSummarizing={Boolean(summarizingSceneIds[scene.id])}
                onToggleLocalExpand={() =>
                  setExpandedFoldedScenes((prev) => ({
                    ...prev,
                    [scene.id]: !prev[scene.id],
                  }))
                }
                onSummarizeScene={() => void summarizeSceneAction(scene.id)}
                onMergeWithPrevious={() => mergeSceneWithPrevious(scene.id)}
                onUpdateScene={updateScene}
              />
              <AnimatePresence initial={false}>
                {showMessages && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING_COLLAPSE}
                    className="overflow-hidden"
                  >
                    {sceneMessages.map(renderMessageItem)}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}

        {unlinkedMessages.length > 0 && (
          <div>{unlinkedMessages.map(renderMessageItem)}</div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-6">
      <div className="max-w-[var(--reading-max-width)] mx-auto min-w-0">
        {isLoading ? (
          <div className="py-16 text-[13px] text-muted">
            Загрузка истории…
          </div>
        ) : hasChapters ? (
          messages.length === 0 && scenes.length <= 1 ? (
            <>
              {scenes.length > 0 && renderGmFeed()}
              <div className="py-12 border-b border-hairline min-w-0">
                <div className="flex items-center gap-2.5 mb-2 min-w-0">
                  {isStoryMode ? (
                    <Feather
                      className="w-4 h-4 text-accent shrink-0"
                      strokeWidth={1.6}
                    />
                  ) : (
                    <Compass
                      className="w-4 h-4 text-accent shrink-0"
                      strokeWidth={1.6}
                    />
                  )}
                  <span className="text-[14px] font-medium text-primary [overflow-wrap:anywhere] min-w-0">
                    {activeChat?.title}
                  </span>
                </div>
                <p className="text-[length:var(--text-body-size)] leading-[var(--text-body-leading)] text-muted whitespace-pre-wrap [overflow-wrap:anywhere] max-w-full">
                  {isStoryMode
                    ? activeChat?.storyConfig?.synopsis?.trim() ||
                      "Напишите набросок или бит сцены ниже — соавтор вплетёт его в художественный текст и продолжит главу."
                    : activeChat?.gmConfig?.systemPrompt
                      ? getDisplayText(activeChat.gmConfig.systemPrompt)
                      : "Опишите первое действие игрока ниже, чтобы Мастер начал сцену."}
                </p>
              </div>
            </>
          ) : (
            renderGmFeed()
          )
        ) : messages.length === 0 ? (
          <div className="py-16 border-b border-hairline min-w-0">
            <div className="flex items-start gap-2.5 mb-3 min-w-0">
              <CharacterAvatar
                name={activeCharacter?.name ?? "farum"}
                avatarPath={activeCharacter?.avatarPath}
                size="sm"
              />
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="text-[14px] font-medium text-primary leading-snug line-clamp-2 [overflow-wrap:anywhere]">
                  <span>{activeCharacter?.name ?? "Новый чат"}</span>
                  {activeCharacter?.tagline && (
                    <span className="font-normal text-[12.5px] text-muted">
                      {" · "}
                      {activeCharacter.tagline}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <p className="text-[length:var(--text-body-size)] leading-[var(--text-body-leading)] text-muted whitespace-pre-wrap [overflow-wrap:anywhere] max-w-full">
              {activeCharacter?.description
                ? getDisplayText(activeCharacter.description)
                : "Напишите первое сообщение ниже, чтобы начать диалог."}
            </p>
          </div>
        ) : (
          <div className="min-w-0">{messages.map(renderMessageItem)}</div>
        )}

        {/* Inline non-blocking API error banner */}
        {generationError && (
          <div className="mt-4 rounded-[var(--radius-md)] bg-accent-subtle border border-accent/35 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle
                className="w-4 h-4 text-accent shrink-0 mt-0.5"
                strokeWidth={1.6}
              />
              <span className="text-[12.5px] leading-[1.45] text-primary [overflow-wrap:anywhere]">
                {generationError}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
              {unsupportedSampler && (
                <button
                  type="button"
                  onClick={() =>
                    void handleDisableSamplerAndRetry(unsupportedSampler)
                  }
                  className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
                >
                  Отключить {unsupportedSampler} и повторить
                </button>
              )}
              <button
                type="button"
                onClick={() => void retryLastGeneration()}
                className={[
                  "h-7 px-2.5 rounded-[var(--radius-sm)] text-[12px] font-medium transition-colors duration-150 cursor-pointer",
                  unsupportedSampler
                    ? "bg-elevated hover:bg-elevated/80 border border-hairline text-primary"
                    : "bg-accent hover:bg-accent-hover text-primary",
                ].join(" ")}
              >
                Повторить
              </button>
              <button
                type="button"
                onClick={clearGenerationError}
                aria-label="Скрыть ошибку"
                className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
