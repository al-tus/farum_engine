import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { createPortal } from "react-dom";
import { OpenAI } from "@lobehub/icons";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Globe,
  Link2,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Package,
  RotateCcw,
  Shield,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useBackHandler } from "../../lib/backHandler";
import {
  copyTextToClipboard,
  readTextFromClipboard,
} from "../../lib/clipboard";
import { ACCEPT_AI_IMPORT } from "../../lib/fileAccept";
import {
  parseAiImportInput,
  type AiImportPlan,
  type ImportConflictAction,
  type ImportedEntityPlan,
  type ImportEntryType,
} from "../../lib/aiJsonParser";
import {
  generateAiImportPrompt,
  type AiImportMode,
} from "../../lib/aiPromptTemplates";
import { getCodexRelationLabel } from "../../lib/codexLabels";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import type {
  CodexEntry,
  GenericStaticTraits,
  LocationStaticTraits,
  NpcStaticTraits,
} from "../../types/gm";
import { MobileHeader } from "../mobile/MobileHeader";
import { MobileProgressBar } from "../mobile/MobileProgressBar";
import { MobileSwitch } from "../mobile/MobileSwitch";

export type AiImportContext = "gm_creation" | "story_creation" | "codex";

interface AiImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: AiImportContext;
  existingEntries?: CodexEntry[];
  onConfirmPlan: (plan: AiImportPlan) => Promise<void> | void;
}

interface ModeOption {
  id: AiImportMode;
  label: string;
}

const GM_MODE_OPTIONS: ModeOption[] = [
  { id: "gm_campaign", label: "Вся кампания" },
  { id: "codex_batch", label: "Весь Кодекс" },
  { id: "npc", label: "NPC" },
  { id: "location", label: "Локация" },
  { id: "generic_entry", label: "Лор / Предмет" },
];

const STORY_MODE_OPTIONS: ModeOption[] = [
  { id: "story_project", label: "Вся История" },
  { id: "codex_batch", label: "Весь Кодекс" },
  { id: "npc", label: "Персонаж" },
  { id: "location", label: "Локация" },
  { id: "generic_entry", label: "Лор / Предмет" },
];

const CODEX_MODE_OPTIONS: ModeOption[] = [
  { id: "npc", label: "NPC" },
  { id: "location", label: "Локация" },
  { id: "generic_entry", label: "Лор / Предмет" },
  { id: "codex_batch", label: "Весь Кодекс" },
];

type ResponseStep = "input" | "parsing" | "preview";

const ENTRY_TYPE_LABELS: Record<ImportEntryType, string> = {
  npc: "NPC",
  location: "Локация",
  faction: "Фракция",
  item: "Предмет",
  lore: "Лор",
};

function renderEntryIcon(entryType: ImportEntryType) {
  switch (entryType) {
    case "npc":
      return <UserRound className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.6} />;
    case "location":
      return <MapPin className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.6} />;
    case "faction":
      return <Shield className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.6} />;
    case "item":
      return <Package className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.6} />;
    default:
      return <BookOpen className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.6} />;
  }
}

function getEntitySubtitle(entity: ImportedEntityPlan): string {
  if (entity.entryType === "npc") {
    const st = entity.staticTraits as Partial<NpcStaticTraits>;
    return [st.role, st.gender, st.age, st.distinctiveFeatures]
      .filter(Boolean)
      .slice(0, 3)
      .join(" · ");
  }
  if (entity.entryType === "location") {
    const st = entity.staticTraits as Partial<LocationStaticTraits>;
    return [st.region, st.atmosphere].filter(Boolean).join(" · ");
  }
  const st = entity.staticTraits as Partial<GenericStaticTraits>;
  return st.summary ?? "";
}

function buildPlanHeaderStats(plan: AiImportPlan, context: AiImportContext): string {
  const parts: string[] = [];
  if (context === "gm_creation" && plan.campaign) {
    parts.push("Кампания");
  }
  if (context === "story_creation" && (plan.story || plan.campaign)) {
    parts.push("История");
  }
  if (plan.stats.npcCount > 0) parts.push(`${plan.stats.npcCount} перс.`);
  if (plan.stats.locationCount > 0) parts.push(`${plan.stats.locationCount} локац.`);
  if (plan.stats.otherCount > 0) parts.push(`${plan.stats.otherCount} лор/проч.`);
  const validLinksCount = plan.links.filter((l) => !l.warning).length;
  if (validLinksCount > 0) parts.push(`${validLinksCount} связей`);
  if (plan.worldState) parts.push("Мир");
  return parts.join(" · ") || "Пустой набор";
}

export function AiImportModal({
  isOpen,
  onClose,
  context,
  existingEntries = [],
  onConfirmPlan,
}: AiImportModalProps) {
  const isCompact = useCompactLayout();
  const modeOptions =
    context === "gm_creation"
      ? GM_MODE_OPTIONS
      : context === "story_creation"
        ? STORY_MODE_OPTIONS
        : CODEX_MODE_OPTIONS;
  const defaultMode: AiImportMode =
    context === "gm_creation"
      ? "gm_campaign"
      : context === "story_creation"
        ? "story_project"
        : "npc";

  const [mode, setMode] = useState<AiImportMode>(defaultMode);
  const [userIdea, setUserIdea] = useState("");
  const [promptText, setPromptText] = useState<string>(() =>
    generateAiImportPrompt(defaultMode)
  );
  const [isPromptEdited, setIsPromptEdited] = useState(false);
  const [isFullscreenPrompt, setIsFullscreenPrompt] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [responseStep, setResponseStep] = useState<ResponseStep>("input");
  const [rawResponseText, setRawResponseText] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [plan, setPlan] = useState<AiImportPlan | null>(null);
  const [includeCampaign, setIncludeCampaign] = useState(true);
  const [includeOpeningMessage, setIncludeOpeningMessage] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const parseTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (parseTimerRef.current !== null) {
      window.clearTimeout(parseTimerRef.current);
      parseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      clearTimers();
      setMode(defaultMode);
      setUserIdea("");
      setPromptText(generateAiImportPrompt(defaultMode));
      setIsPromptEdited(false);
      setIsFullscreenPrompt(false);
      setCopiedPrompt(false);
      setResponseStep("input");
      setRawResponseText("");
      setIsDraggingFile(false);
      setParseError(null);
      setPlan(null);
      setIncludeCampaign(true);
      setIncludeOpeningMessage(true);
      setSubmitError(null);
      setIsSubmitting(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      if (isFullscreenPrompt) {
        setIsFullscreenPrompt(false);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [isOpen, isFullscreenPrompt, defaultMode, onClose, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  const handleModeChange = (nextMode: AiImportMode) => {
    setMode(nextMode);
    setPromptText(generateAiImportPrompt(nextMode));
    setIsPromptEdited(false);
  };

  useBackHandler(
    isOpen,
    () => {
      if (isFullscreenPrompt) {
        setIsFullscreenPrompt(false);
        return true;
      }
      if (isCompact && responseStep === "preview") {
        setResponseStep("input");
        return true;
      }
      onClose();
      return true;
    },
    95
  );

  const handlePromptReset = () => {
    setPromptText(generateAiImportPrompt(mode));
    setIsPromptEdited(false);
  };

  const handleCopyPrompt = async () => {
    if (!promptText) return;
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      setCopiedPrompt(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPrompt(false);
        copyTimerRef.current = null;
      }, 1500);
    }
  };

  const runParseWithLoader = useCallback(
    (sourceText: string) => {
      const trimmed = sourceText.trim();
      if (!trimmed) {
        setParseError("Вставьте ответ нейросети или загрузите .json файл");
        return;
      }

      setParseError(null);
      setSubmitError(null);
      setResponseStep("parsing");

      if (parseTimerRef.current !== null) {
        window.clearTimeout(parseTimerRef.current);
      }

      parseTimerRef.current = window.setTimeout(() => {
        parseTimerRef.current = null;
        const result = parseAiImportInput(trimmed, existingEntries);
        if (!result.ok) {
          setResponseStep("input");
          setParseError(result.error);
          return;
        }
        setPlan(result.plan);
        setIncludeCampaign(Boolean(result.plan.campaign || result.plan.story));
        setIncludeOpeningMessage(
          Boolean(
            result.plan.campaign?.openingMessage.trim() ||
              result.plan.story?.openingPassage.trim()
          )
        );
        setResponseStep("preview");
      }, 420);
    },
    [existingEntries]
  );

  const loadDroppedOrPickedFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".json") && !lower.endsWith(".txt")) {
        setParseError("Поддерживаются только файлы .json и .txt");
        return;
      }
      try {
        const text = await file.text();
        setRawResponseText(text);
        runParseWithLoader(text);
      } catch (err) {
        setParseError(
          err instanceof Error ? err.message : "Не удалось прочитать файл"
        );
      }
    },
    [runParseWithLoader]
  );

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void loadDroppedOrPickedFile(file);
    }
  };

  const toggleEntityIncluded = (tempId: string) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        entities: prev.entities.map((entity) =>
          entity.tempId === tempId
            ? { ...entity, included: !entity.included }
            : entity
        ),
      };
    });
  };

  const setEntityConflictAction = (
    tempId: string,
    action: ImportConflictAction
  ) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        entities: prev.entities.map((entity) =>
          entity.tempId === tempId
            ? { ...entity, conflictAction: action, included: action === "update" }
            : entity
        ),
      };
    });
  };

  const toggleLinkIncluded = (tempId: string) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        links: prev.links.map((link) =>
          link.tempId === tempId ? { ...link, included: !link.included } : link
        ),
      };
    });
  };

  const toggleWorldStateIncluded = () => {
    setPlan((prev) => {
      if (!prev || !prev.worldState) return prev;
      return {
        ...prev,
        worldState: {
          ...prev.worldState,
          included: !prev.worldState.included,
        },
      };
    });
  };

  const validLinks = useMemo(
    () => (plan ? plan.links.filter((l) => !l.warning) : []),
    [plan]
  );

  const selectedCountSummary = useMemo(() => {
    if (!plan) return { totalActions: 0, entities: 0, links: 0, campaign: false, worldState: false };
    const entities = plan.entities.filter(
      (e) => e.included && !(e.existingMatchId && e.conflictAction === "skip")
    ).length;
    const links = validLinks.filter((l) => l.included).length;
    const campaign =
      ((context === "gm_creation" && Boolean(plan.campaign)) ||
        (context === "story_creation" && Boolean(plan.story || plan.campaign))) &&
      includeCampaign;
    const worldState = Boolean(plan.worldState?.included);
    const totalActions =
      entities + links + (campaign ? 1 : 0) + (worldState ? 1 : 0);
    return { totalActions, entities, links, campaign, worldState };
  }, [plan, validLinks, context, includeCampaign]);

  const handleConfirm = async () => {
    if (!plan || selectedCountSummary.totalActions === 0) return;

    const preparedCampaign =
      context === "gm_creation" && plan.campaign && includeCampaign
        ? {
            ...plan.campaign,
            openingMessage: includeOpeningMessage
              ? plan.campaign.openingMessage
              : "",
          }
        : null;

    const preparedStory =
      context === "story_creation" && includeCampaign
        ? plan.story
          ? {
              ...plan.story,
              openingPassage: includeOpeningMessage
                ? plan.story.openingPassage
                : "",
            }
          : plan.campaign
            ? {
                title: plan.campaign.title,
                firstChapterTitle:
                  plan.campaign.firstSceneTitle || "Глава 1",
                synopsis: plan.campaign.systemPrompt,
                stylePassport: "",
                styleSample: "",
                defaultPerson: "third" as const,
                defaultTense: "past" as const,
                povCharacterName: null,
                openingPassage: includeOpeningMessage
                  ? plan.campaign.openingMessage
                  : "",
              }
            : null
        : null;

    const preparedPlan: AiImportPlan = {
      ...plan,
      campaign: preparedCampaign,
      story: preparedStory,
    };

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onConfirmPlan(preparedPlan);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const effectiveMobilePrompt = useMemo(() => {
    const trimmedIdea = userIdea.trim();
    if (!trimmedIdea) return promptText;
    return promptText.replace(/\[опишите здесь[^\]]*\]/i, trimmedIdea);
  }, [promptText, userIdea]);

  const handleCopyMobilePrompt = async () => {
    if (!effectiveMobilePrompt) return;
    const ok = await copyTextToClipboard(effectiveMobilePrompt);
    if (ok) {
      setCopiedPrompt(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPrompt(false);
        copyTimerRef.current = null;
      }, 1500);
    }
  };

  const handlePasteResponse = async () => {
    const clip = await readTextFromClipboard();
    if (clip && clip.trim()) {
      setRawResponseText(clip);
      setParseError(null);
    }
  };

  const activeModeLabel =
    modeOptions.find((m) => m.id === mode)?.label ?? "Промпт";

  if (isCompact) {
    const canParse = rawResponseText.trim().length > 0 && responseStep !== "parsing";
    return (
      <>
        <AnimatePresence>
          {isOpen && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ai-import-modal-title"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              className="fixed inset-0 z-[80] bg-[#0A0A0A] flex flex-col overflow-hidden text-[#F2F2F2]"
            >
              <MobileHeader
                left={
                  <button
                    type="button"
                    onClick={() => {
                      if (responseStep === "preview") {
                        setResponseStep("input");
                      } else {
                        onClose();
                      }
                    }}
                    aria-label="Назад"
                    className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 cursor-pointer"
                  >
                    <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
                  </button>
                }
                center={
                  <h1
                    id="ai-import-modal-title"
                    className="text-[20px] leading-[26px] font-semibold truncate"
                  >
                    {responseStep === "preview"
                      ? "Проверка импорта"
                      : "Импорт через ИИ"}
                  </h1>
                }
              />

              {responseStep === "parsing" ? (
                <main className="flex-1 min-h-0 px-6 flex flex-col items-center justify-center gap-4">
                  <div className="w-full max-w-[260px] flex flex-col gap-3">
                    <p className="text-center text-[15px] font-medium text-[#F2F2F2]">
                      Разбираем ответ нейросети…
                    </p>
                    <MobileProgressBar indeterminate variant="accent" height={6} />
                  </div>
                </main>
              ) : responseStep === "preview" && plan ? (
                <>
                  <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-6 flex flex-col gap-4">
                    <div className="px-4 py-3 rounded-[16px] border border-[#5A2A22] bg-[#1A100E] flex flex-col gap-1">
                      <span className="text-[14px] font-semibold text-[#F07A62]">
                        Найдено: {buildPlanHeaderStats(plan, context)}
                      </span>
                      <span className="text-[12.5px] text-[#B8B8BE]">
                        Выберите элементы, которые нужно перенести.
                      </span>
                    </div>

                    {submitError && (
                      <div className="px-4 py-3 rounded-[14px] border border-[#5A2A22] bg-[#1A100E] text-[13px] text-[#F07A62]">
                        {submitError}
                      </div>
                    )}

                    {/* Campaign / Story card */}
                    {((context === "gm_creation" && plan.campaign) ||
                      (context === "story_creation" &&
                        (plan.story || plan.campaign))) && (
                      <section className="rounded-[20px] bg-[#141414] p-4 flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                            <span className="text-[15px] font-semibold text-[#F2F2F2] truncate">
                              {plan.story?.title ||
                                plan.campaign?.title ||
                                (context === "story_creation"
                                  ? "Параметры Истории"
                                  : "Параметры кампании")}
                            </span>
                            <span className="text-[13px] text-[#9A9AA0]">
                              Название, завязка и настройки
                            </span>
                          </div>
                          <MobileSwitch
                            ariaLabel="Применить параметры"
                            checked={includeCampaign}
                            onChange={setIncludeCampaign}
                          />
                        </div>

                        {includeCampaign &&
                          Boolean(
                            plan.campaign?.openingMessage.trim() ||
                              plan.story?.openingPassage.trim()
                          ) && (
                            <div className="pt-2.5 border-t border-[#242424] flex items-center justify-between gap-3">
                              <span className="text-[14px] text-[#B8B8BE]">
                                Включить вводный пост / фрагмент
                              </span>
                              <MobileSwitch
                                ariaLabel="Включить вводный текст"
                                checked={includeOpeningMessage}
                                onChange={setIncludeOpeningMessage}
                              />
                            </div>
                          )}
                      </section>
                    )}

                    {/* World State */}
                    {plan.worldState && (
                      <section className="rounded-[20px] bg-[#141414] p-4 flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                          <span className="text-[15px] font-semibold text-[#F2F2F2]">
                            Стартовое состояние мира (HUD)
                          </span>
                          <span className="text-[13px] text-[#9A9AA0] truncate">
                            {[
                              plan.worldState.currentLocationName,
                              plan.worldState.timeOfDay,
                              plan.worldState.dateLabel,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Локация, инвентарь и цели"}
                          </span>
                        </div>
                        <MobileSwitch
                          ariaLabel="Импортировать состояние мира"
                          checked={plan.worldState.included}
                          onChange={toggleWorldStateIncluded}
                        />
                      </section>
                    )}

                    {/* Entities */}
                    {plan.entities.length > 0 && (
                      <section className="flex flex-col gap-2">
                        <h2 className="px-1 text-[14px] font-medium text-[#9A9AA0]">
                          Сущности Кодекса ({plan.entities.length})
                        </h2>
                        <div className="rounded-[20px] bg-[#141414] divide-y divide-[#242424] overflow-hidden">
                          {plan.entities.map((entity) => {
                            const subtitle = getEntitySubtitle(entity);
                            const isConflict = Boolean(entity.existingMatchId);
                            return (
                              <div
                                key={entity.tempId}
                                className="p-3.5 flex flex-col gap-2"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="w-8 h-8 rounded-[10px] bg-[#1E1E1E] flex items-center justify-center shrink-0">
                                    {renderEntryIcon(entity.entryType)}
                                  </span>
                                  <div className="flex-1 min-w-0 flex flex-col">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-[15px] font-medium text-[#F2F2F2] truncate">
                                        {entity.name}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded-[6px] bg-[#222222] text-[11px] text-[#9A9AA0] shrink-0">
                                        {ENTRY_TYPE_LABELS[entity.entryType]}
                                      </span>
                                    </div>
                                    {subtitle && (
                                      <span className="text-[12.5px] text-[#9A9AA0] truncate">
                                        {subtitle}
                                      </span>
                                    )}
                                  </div>
                                  {!isConflict && (
                                    <MobileSwitch
                                      ariaLabel={`Включить ${entity.name}`}
                                      checked={entity.included}
                                      onChange={() =>
                                        toggleEntityIncluded(entity.tempId)
                                      }
                                    />
                                  )}
                                </div>

                                {isConflict && (
                                  <div className="flex items-center justify-between gap-2 pt-1">
                                    <span className="text-[12px] text-[#F07A62]">
                                      Уже есть в Кодексе
                                    </span>
                                    <div className="flex gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEntityConflictAction(
                                            entity.tempId,
                                            "update"
                                          )
                                        }
                                        className={[
                                          "h-8 px-3 rounded-[14px] border text-[12px] cursor-pointer",
                                          entity.conflictAction === "update"
                                            ? "border-[#5A2A22] bg-[#1E100E] text-[#F07A62]"
                                            : "border-[#2A2A2A] bg-[#0E0E0E] text-[#9A9AA0]",
                                        ].join(" ")}
                                      >
                                        Обновить
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEntityConflictAction(
                                            entity.tempId,
                                            "skip"
                                          )
                                        }
                                        className={[
                                          "h-8 px-3 rounded-[14px] border text-[12px] cursor-pointer",
                                          entity.conflictAction === "skip"
                                            ? "border-[#5A2A22] bg-[#1E100E] text-[#F07A62]"
                                            : "border-[#2A2A2A] bg-[#0E0E0E] text-[#9A9AA0]",
                                        ].join(" ")}
                                      >
                                        Пропустить
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* Links */}
                    {validLinks.length > 0 && (
                      <section className="flex flex-col gap-2">
                        <h2 className="px-1 text-[14px] font-medium text-[#9A9AA0]">
                          Связи ({validLinks.length})
                        </h2>
                        <div className="rounded-[20px] bg-[#141414] divide-y divide-[#242424] overflow-hidden">
                          {validLinks.map((link) => (
                            <div
                              key={link.tempId}
                              className="px-4 py-3 flex items-center justify-between gap-3"
                            >
                              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                                <span className="text-[14px] text-[#F2F2F2] truncate">
                                  {link.fromName} → {link.toName}
                                </span>
                                <span className="text-[12px] text-[#9A9AA0] truncate">
                                  {getCodexRelationLabel(link.relationType)}
                                  {link.note ? ` · ${link.note}` : ""}
                                </span>
                              </div>
                              <MobileSwitch
                                ariaLabel={`Связь ${link.fromName} и ${link.toName}`}
                                checked={link.included}
                                onChange={() => toggleLinkIncluded(link.tempId)}
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </main>

                  <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-[#1F1F1F] bg-[#0A0A0A] flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setResponseStep("input")}
                      className="h-[52px] px-4 rounded-[26px] border border-[#2A2A2A] bg-[#141414] text-[#F2F2F2] text-[15px] font-medium cursor-pointer shrink-0"
                    >
                      Назад
                    </button>
                    <button
                      type="button"
                      disabled={
                        isSubmitting || selectedCountSummary.totalActions === 0
                      }
                      onClick={() => void handleConfirm()}
                      className={[
                        "flex-1 h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                        selectedCountSummary.totalActions > 0 && !isSubmitting
                          ? "bg-[#DB5A42] active:opacity-90 text-white"
                          : "bg-[#1C1C1C] text-[#8E8E93]",
                      ].join(" ")}
                    >
                      {isSubmitting
                        ? "Применение…"
                        : `Применить (${selectedCountSummary.totalActions})`}
                    </button>
                  </footer>
                </>
              ) : (
                <>
                  <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-6 flex flex-col gap-4.5">
                    <p className="px-1 text-[15px] leading-[22px] text-[#B8B8BE]">
                      Опишите идею или оставьте пустой, скопируйте промпт для
                      любой нейросети и вставьте ответ ниже.
                    </p>

                    {/* 1. Prompt section */}
                    <section className="w-full min-w-0 rounded-[20px] bg-[#141414] p-4 flex flex-col gap-3.5 shrink-0">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[16px] font-semibold text-[#F2F2F2]">
                          1. Промпт для нейросети
                        </h2>
                        <span className="text-[12px] text-[#9A9AA0]">
                          JSON-схема
                        </span>
                      </div>

                      {/* Mode chips */}
                      <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {modeOptions.map((opt) => {
                          const active = mode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleModeChange(opt.id)}
                              className={[
                                "shrink-0 h-9 px-3.5 rounded-[18px] border text-[13px] cursor-pointer",
                                active
                                  ? "border-[#5A2A22] bg-[#1E100E] text-[#F07A62] font-medium"
                                  : "border-[#2A2A2A] bg-[#101010] text-[#D0D0D6]",
                              ].join(" ")}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Optional idea */}
                      <label className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-medium text-[#D0D0D6]">
                            Ваша идея (опционально)
                          </span>
                          <span className="text-[11px] text-[#6E6E73]">
                            ИИ задаст 2–3 вопроса
                          </span>
                        </div>
                        <textarea
                          rows={2}
                          value={userIdea}
                          onChange={(e) => setUserIdea(e.target.value)}
                          placeholder="Например: нуарный портовый город, где старый маяк скрывает проход в иной мир…"
                          className="w-full px-3 py-2.5 rounded-[14px] border border-[#2A2A2A] bg-[#0E0E0E] text-[14px] leading-[1.45] text-[#F2F2F2] placeholder:text-[#6E6E73] resize-none focus:border-[#DB5A42] focus:outline-none"
                        />
                      </label>

                      {/* Prompt preview with expand */}
                      <div className="rounded-[14px] border border-[#242424] bg-[#0E0E0E] overflow-hidden flex flex-col">
                        <div className="relative px-3.5 pt-3 pb-2.5">
                          <p className="font-mono text-[12px] leading-[18px] text-[#9A9AA0] whitespace-pre-wrap line-clamp-3">
                            {effectiveMobilePrompt}
                          </p>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-b from-transparent to-[#0E0E0E]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsFullscreenPrompt(true)}
                          className="h-10 px-3.5 border-t border-[#242424] bg-[#121212] active:bg-[#1A1A1A] text-[#F07A62] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>Показать целиком</span>
                          <Maximize2 className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleCopyMobilePrompt()}
                        className="h-12 rounded-[24px] border border-[#5A2A22] bg-[#1E100E] active:opacity-85 text-[#F07A62] text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {copiedPrompt ? (
                          <>
                            <Check className="w-4 h-4" strokeWidth={2.2} />
                            <span>Промпт скопирован</span>
                          </>
                        ) : (
                          <span>Скопировать промпт</span>
                        )}
                      </button>
                    </section>

                    {/* 2. LLM response section */}
                    <section className="w-full min-w-0 rounded-[20px] bg-[#141414] p-4 flex flex-col gap-3 shrink-0">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[16px] font-semibold text-[#F2F2F2]">
                          2. Ответ нейросети
                        </h2>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-[34px] px-3 rounded-[17px] border border-[#2A2A2A] bg-[#1A1A1A] active:bg-[#242424] text-[#F07A62] text-[13px] font-medium cursor-pointer"
                        >
                          Файл .json
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept={ACCEPT_AI_IMPORT}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void loadDroppedOrPickedFile(file);
                          }}
                          className="hidden"
                        />
                      </div>

                      <textarea
                        rows={5}
                        value={rawResponseText}
                        onChange={(e) => {
                          setRawResponseText(e.target.value);
                          setParseError(null);
                        }}
                        placeholder="Вставьте ответ нейросети (можно целиком с пояснениями и блоком ```json)…"
                        className="w-full px-3.5 py-3 rounded-[14px] border border-[#2A2A2A] bg-[#0E0E0E] font-mono text-[13px] leading-[1.5] text-[#F2F2F2] placeholder:text-[#6E6E73] resize-none focus:border-[#DB5A42] focus:outline-none"
                      />

                      <div className="flex items-center justify-between gap-2.5">
                        <span className="text-[12px] leading-[16px] text-[#8E8E93]">
                          Лишний текст и разметка ```json очистятся автоматически
                        </span>
                        <button
                          type="button"
                          onClick={() => void handlePasteResponse()}
                          className="shrink-0 h-9 px-3.5 rounded-[18px] border border-[#2A2A2A] bg-[#1A1A1A] active:bg-[#242424] text-[#F07A62] text-[13px] font-medium cursor-pointer"
                        >
                          Вставить
                        </button>
                      </div>

                      {parseError && (
                        <div className="px-3.5 py-2.5 rounded-[12px] border border-[#5A2A22] bg-[#1A100E] text-[13px] text-[#F07A62] [overflow-wrap:anywhere]">
                          {parseError}
                        </div>
                      )}
                    </section>
                  </main>

                  <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-[#1F1F1F] bg-[#0A0A0A]">
                    <button
                      type="button"
                      disabled={!canParse}
                      onClick={() => runParseWithLoader(rawResponseText)}
                      className={[
                        "w-full h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                        canParse
                          ? "bg-[#DB5A42] active:opacity-90 text-white"
                          : "bg-[#1C1C1C] text-[#8E8E93]",
                      ].join(" ")}
                    >
                      Разобрать и заполнить
                    </button>
                  </footer>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Fullscreen prompt viewer/editor */}
        {isOpen &&
          isFullscreenPrompt &&
          typeof document !== "undefined" &&
          createPortal(
            <div className="fixed inset-0 z-[90] bg-[#0A0A0A] flex flex-col text-[#F2F2F2]">
              <MobileHeader
                left={
                  <button
                    type="button"
                    onClick={() => setIsFullscreenPrompt(false)}
                    aria-label="Свернуть"
                    className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 cursor-pointer"
                  >
                    <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
                  </button>
                }
                center={
                  <h2 className="text-[18px] font-semibold truncate">
                    Промпт · {activeModeLabel}
                  </h2>
                }
                right={
                  <button
                    type="button"
                    onClick={() => void handleCopyMobilePrompt()}
                    className="h-12 px-3 text-[15px] font-medium text-[#F07A62] cursor-pointer shrink-0"
                  >
                    {copiedPrompt ? "Скопировано" : "Копировать"}
                  </button>
                }
              />
              <textarea
                value={effectiveMobilePrompt}
                onChange={(e) => {
                  setUserIdea("");
                  setPromptText(e.target.value);
                  setIsPromptEdited(true);
                }}
                className="flex-1 min-h-0 w-full p-4 bg-[#0A0A0A] font-mono text-[13px] leading-[1.55] text-[#F2F2F2] resize-none focus:outline-none"
              />
            </div>,
            document.body
          )}
      </>
    );
  }

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-import-modal-title"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE_CRISP}
            className="fixed inset-0 z-[80] bg-[rgba(0,0,0,0.74)] flex items-center justify-center p-0 md:p-4"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.965, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.975, y: 4 }}
              transition={SPRING_POP}
              className="w-full h-full max-w-none max-h-none rounded-none border-0 md:max-w-2xl md:h-auto md:max-h-[90vh] md:rounded-[var(--radius-lg)] md:border md:border-hairline bg-canvas overflow-hidden flex flex-col"
            >
              {/* Modal Header */}
              <header className="px-5 py-3 border-b border-hairline bg-recessed flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-[var(--radius-sm)] border border-hairline bg-canvas flex items-center justify-center text-accent shrink-0">
                    <OpenAI size={14} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="ai-import-modal-title"
                      className="text-[14px] font-medium text-primary truncate"
                    >
                      Импорт через ИИ
                    </h2>
                    <p className="text-[11px] text-muted truncate">
                      {context === "gm_creation" || context === "story_creation"
                        ? "Скопируйте промпт, отправьте любой нейросети и вставьте готовый ответ"
                        : "Создайте персонажей, локации или лор во внешней нейросети и добавьте в Кодекс"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть импорт"
                  className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </header>

              {/* Split Body */}
              <div className="flex-1 overflow-y-auto divide-y divide-hairline">
                {/* Top Half: 1. Prompt */}
                <section className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-primary">
                      1. Промпт для нейросети
                    </span>
                    <span className="text-[11px] text-muted">
                      Шаблон автоподстройки схемы JSON
                    </span>
                  </div>

                  {/* Single-row toolbar */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap">
                      {modeOptions.map((option) => {
                        const active = mode === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => handleModeChange(option.id)}
                            className={[
                              "h-7 px-2.5 rounded-[var(--radius-sm)] border text-[11.5px] whitespace-nowrap transition-colors duration-150 cursor-pointer",
                              active
                                ? "bg-accent-subtle border-accent/50 text-primary font-medium"
                                : "bg-elevated/50 border-hairline text-muted hover:text-primary hover:border-hairline-strong",
                            ].join(" ")}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isPromptEdited && (
                        <button
                          type="button"
                          onClick={handlePromptReset}
                          title="Сбросить правки к исходному шаблону"
                          className="h-7 px-2 rounded-[var(--radius-sm)] border border-hairline bg-elevated/60 hover:border-accent/50 text-[11px] text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" strokeWidth={1.6} />
                          <span>Сброс</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsFullscreenPrompt(true)}
                        title="Развернуть промпт на весь экран"
                        aria-label="Развернуть промпт на весь экран"
                        className="w-7 h-7 rounded-[var(--radius-sm)] border border-hairline bg-elevated/60 hover:border-accent/50 text-muted hover:text-primary inline-flex items-center justify-center cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt()}
                        className={[
                          "h-7 px-2.5 rounded-[var(--radius-sm)] border text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 cursor-pointer",
                          copiedPrompt
                            ? "border-accent/50 bg-accent-subtle text-accent"
                            : "border-hairline bg-elevated/60 hover:border-accent/50 text-primary",
                        ].join(" ")}
                      >
                        {copiedPrompt ? (
                          <>
                            <Check className="w-3.5 h-3.5" strokeWidth={1.8} />
                            <span>Скопировано</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                            <span>Копировать</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={promptText}
                    onChange={(e) => {
                      setPromptText(e.target.value);
                      setIsPromptEdited(true);
                    }}
                    spellCheck={false}
                    className="w-full h-40 rounded-[var(--radius-sm)] bg-recessed border border-hairline focus:border-accent px-3 py-2 text-[11.5px] leading-relaxed font-mono text-primary/90 placeholder:text-muted focus:outline-none resize-none"
                  />
                </section>

                {/* Bottom Half: 2. Paste Response / Parse / Preview */}
                <section className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-primary">
                      2. Вставить ответ нейросети
                    </span>

                    {responseStep === "input" && (
                      <div className="flex items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept={ACCEPT_AI_IMPORT}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void loadDroppedOrPickedFile(file);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-elevated/60 hover:border-accent/50 text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
                          <span>Загрузить .json</span>
                        </button>
                      </div>
                    )}

                    {responseStep === "preview" && plan && (
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] font-mono text-muted">
                          {buildPlanHeaderStats(plan, context)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setResponseStep("input");
                            setSubmitError(null);
                          }}
                          className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-elevated/60 hover:border-accent/50 text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" strokeWidth={1.7} />
                          <span>Назад</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* State A: Input */}
                  {responseStep === "input" && (
                    <div className="space-y-2.5">
                      <div
                        onDragEnter={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          if (e.currentTarget.contains(e.relatedTarget as Node)) {
                            return;
                          }
                          setIsDraggingFile(false);
                        }}
                        onDrop={handleDrop}
                        className={[
                          "rounded-[var(--radius-sm)] border transition-colors duration-150",
                          isDraggingFile
                            ? "border-accent bg-accent-subtle/15"
                            : "border-hairline bg-recessed",
                        ].join(" ")}
                      >
                        <textarea
                          value={rawResponseText}
                          onChange={(e) => {
                            setRawResponseText(e.target.value);
                            if (parseError) setParseError(null);
                          }}
                          placeholder="Вставьте сюда ответ нейросети (можно целиком с текстом и ```json) или перетащите .json файл..."
                          spellCheck={false}
                          className="w-full h-36 bg-transparent px-3 py-2 text-[12px] leading-relaxed font-mono text-primary placeholder:text-muted/75 focus:outline-none resize-none"
                        />
                      </div>

                      {parseError && (
                        <div className="px-3 py-2 rounded-[var(--radius-sm)] border border-accent/40 bg-accent-subtle/60 text-[12px] text-accent flex items-start gap-2">
                          <AlertTriangle
                            className="w-3.5 h-3.5 mt-0.5 shrink-0"
                            strokeWidth={1.7}
                          />
                          <span className="break-words min-w-0">{parseError}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-0.5">
                        <span className="text-[11px] text-muted">
                          Лишний текст вокруг JSON, запятые и блоки ```json очистятся автоматически
                        </span>
                        <button
                          type="button"
                          disabled={!rawResponseText.trim()}
                          onClick={() => runParseWithLoader(rawResponseText)}
                          className="h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:pointer-events-none shrink-0"
                        >
                          Разобрать
                        </button>
                      </div>
                    </div>
                  )}

                  {/* State B: Pseudo-loading */}
                  {responseStep === "parsing" && (
                    <div className="min-h-[205px] rounded-[var(--radius-md)] border border-hairline bg-recessed flex flex-col items-center justify-center gap-3 px-4">
                      <span
                        aria-hidden="true"
                        className="text-accent animate-spin inline-flex items-center justify-center"
                      >
                        <OpenAI size={20} aria-hidden />
                      </span>
                      <span className="thinking-shimmer-text text-[13px] font-medium">
                        Разбираю структуру...
                      </span>
                    </div>
                  )}

                  {/* State C: Interactive Preview */}
                  {responseStep === "preview" && plan && (
                    <div className="space-y-3">
                      {plan.warnings.length > 0 && (
                        <div className="px-3 py-2 rounded-[var(--radius-sm)] border border-hairline bg-recessed text-[11.5px] text-muted space-y-1">
                          <div className="flex items-center gap-1.5 text-primary/90 font-medium">
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-accent shrink-0"
                              strokeWidth={1.6}
                            />
                            <span>Замечания разбора ({plan.warnings.length})</span>
                          </div>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {plan.warnings.slice(0, 4).map((w, idx) => (
                              <li key={idx} className="break-words">
                                {w}
                              </li>
                            ))}
                            {plan.warnings.length > 4 && (
                              <li>и ещё {plan.warnings.length - 4}…</li>
                            )}
                          </ul>
                        </div>
                      )}

                      <div className="max-h-[270px] overflow-y-auto space-y-2 pr-0.5">
                        {/* Story block */}
                        {(plan.story || plan.campaign) &&
                          context === "story_creation" && (() => {
                            const storyTitle =
                              plan.story?.title ||
                              plan.campaign?.title ||
                              "Без названия";
                            const chapterTitle =
                              plan.story?.firstChapterTitle ||
                              plan.campaign?.firstSceneTitle ||
                              "Глава 1";
                            const summaryLine =
                              plan.story?.synopsis ||
                              plan.story?.stylePassport ||
                              plan.campaign?.systemPrompt ||
                              "";
                            const hasOpening = Boolean(
                              plan.story?.openingPassage.trim() ||
                                plan.campaign?.openingMessage.trim()
                            );
                            return (
                              <div className="rounded-[var(--radius-sm)] border border-hairline bg-recessed p-3 space-y-2">
                                <label className="flex items-start gap-2.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={includeCampaign}
                                    onChange={(e) =>
                                      setIncludeCampaign(e.target.checked)
                                    }
                                    className="mt-0.5 accent-[#DB5A42] cursor-pointer"
                                  />
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[12.5px] font-medium text-primary break-words">
                                        История: {storyTitle}
                                      </span>
                                      <span className="text-[10.5px] font-mono text-muted shrink-0">
                                        {chapterTitle}
                                      </span>
                                    </div>
                                    {summaryLine && (
                                      <p className="text-[11px] text-muted line-clamp-2 break-words">
                                        {summaryLine}
                                      </p>
                                    )}
                                    {plan.story && (
                                      <div className="text-[10.5px] font-mono text-muted flex flex-wrap gap-2">
                                        <span>
                                          {plan.story.defaultPerson === "first"
                                            ? "1-е лицо"
                                            : "3-е лицо"}
                                        </span>
                                        <span>·</span>
                                        <span>
                                          {plan.story.defaultTense === "present"
                                            ? "настоящее"
                                            : "прошедшее"}
                                        </span>
                                        {plan.story.povCharacterName && (
                                          <>
                                            <span>·</span>
                                            <span>
                                              POV: {plan.story.povCharacterName}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </label>

                                {includeCampaign && hasOpening && (
                                  <label className="pl-6 flex items-center gap-2 text-[11.5px] text-muted cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={includeOpeningMessage}
                                      onChange={(e) =>
                                        setIncludeOpeningMessage(e.target.checked)
                                      }
                                      className="accent-[#DB5A42] cursor-pointer"
                                    />
                                    <span>Подставить стартовый фрагмент главы</span>
                                  </label>
                                )}
                              </div>
                            );
                          })()}

                        {/* Campaign block */}
                        {plan.campaign && context === "gm_creation" && (
                          <div className="rounded-[var(--radius-sm)] border border-hairline bg-recessed p-3 space-y-2">
                            <label className="flex items-start gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={includeCampaign}
                                onChange={(e) => setIncludeCampaign(e.target.checked)}
                                className="mt-0.5 accent-[#DB5A42] cursor-pointer"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[12.5px] font-medium text-primary break-words">
                                    Кампания: {plan.campaign.title || "Без названия"}
                                  </span>
                                  <span className="text-[10.5px] font-mono text-muted shrink-0">
                                    {plan.campaign.firstSceneTitle || "Сцена 1"}
                                  </span>
                                </div>
                                {plan.campaign.systemPrompt && (
                                  <p className="text-[11px] text-muted line-clamp-2 break-words">
                                    {plan.campaign.systemPrompt}
                                  </p>
                                )}
                              </div>
                            </label>

                            {includeCampaign && plan.campaign.openingMessage.trim() && (
                              <label className="pl-6 flex items-center gap-2 text-[11.5px] text-muted cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={includeOpeningMessage}
                                  onChange={(e) =>
                                    setIncludeOpeningMessage(e.target.checked)
                                  }
                                  className="accent-[#DB5A42] cursor-pointer"
                                />
                                <span>
                                  Подставить вводное сообщение и системный промпт
                                </span>
                              </label>
                            )}
                          </div>
                        )}

                        {plan.campaign && context === "codex" && (
                          <div className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed text-[11px] text-muted">
                            Поля создания кампании («{plan.campaign.title || "Кампания"}») пропускаются при импорте в существующий Кодекс.
                          </div>
                        )}

                        {/* World State (HUD) */}
                        {plan.worldState && (
                          <label className="rounded-[var(--radius-sm)] border border-hairline bg-recessed px-3 py-2 flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={plan.worldState.included}
                              onChange={toggleWorldStateIncluded}
                              className="mt-0.5 accent-[#DB5A42] cursor-pointer"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
                                <Globe
                                  className="w-3.5 h-3.5 text-accent shrink-0"
                                  strokeWidth={1.6}
                                />
                                <span>Состояние мира (HUD)</span>
                              </div>
                              <p className="text-[11px] text-muted break-words">
                                {[
                                  plan.worldState.currentLocationName &&
                                    `Локация: ${plan.worldState.currentLocationName}`,
                                  plan.worldState.timeOfDay,
                                  plan.worldState.dateLabel,
                                  plan.worldState.inventory.length > 0 &&
                                    `инвентарь: ${plan.worldState.inventory.length}`,
                                  plan.worldState.activeQuests.length > 0 &&
                                    `задач: ${plan.worldState.activeQuests.length}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "Обновление полей сцены"}
                              </p>
                            </div>
                          </label>
                        )}

                        {/* Entities */}
                        {plan.entities.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-medium uppercase tracking-wide text-muted px-0.5">
                              Сущности Кодекса ({plan.entities.length})
                            </div>
                            {plan.entities.map((entity) => {
                              const subtitle = getEntitySubtitle(entity);
                              const hasDuplicate = Boolean(entity.existingMatchId);
                              const hasSecret = entity.secretNotes.trim().length > 0;

                              return (
                                <div
                                  key={entity.tempId}
                                  className="rounded-[var(--radius-sm)] border border-hairline bg-recessed px-3 py-2 flex items-start justify-between gap-2.5"
                                >
                                  <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={entity.included}
                                      onChange={() =>
                                        toggleEntityIncluded(entity.tempId)
                                      }
                                      className="mt-0.5 accent-[#DB5A42] cursor-pointer shrink-0"
                                    />
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        {renderEntryIcon(entity.entryType)}
                                        <span className="text-[12.5px] font-medium text-primary break-words">
                                          {entity.name}
                                        </span>
                                        <span className="px-1.5 py-0.2 rounded-[4px] border border-hairline bg-canvas text-[10px] font-mono text-muted">
                                          {ENTRY_TYPE_LABELS[entity.entryType]}
                                        </span>
                                        {hasSecret && (
                                          <span
                                            title="Содержит скрытые заметки Мастера (скрыто до применения)"
                                            className="px-1.5 py-0.2 rounded-[4px] border border-accent/35 bg-accent-subtle text-[10px] font-mono text-accent inline-flex items-center gap-1"
                                          >
                                            <Lock
                                              className="w-2.5 h-2.5"
                                              strokeWidth={1.7}
                                            />
                                            <span>Секрет</span>
                                          </span>
                                        )}
                                      </div>

                                      {subtitle && (
                                        <p className="text-[11px] text-muted break-words">
                                          {subtitle}
                                        </p>
                                      )}
                                    </div>
                                  </label>

                                  {hasDuplicate && (
                                    <div
                                      role="group"
                                      aria-label={`Конфликт для ${entity.name}`}
                                      className="inline-flex rounded-[var(--radius-sm)] border border-hairline bg-canvas p-0.5 shrink-0"
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEntityConflictAction(
                                            entity.tempId,
                                            "skip"
                                          )
                                        }
                                        className={[
                                          "h-6 px-2 rounded-[3px] text-[10.5px] font-medium transition-colors cursor-pointer",
                                          entity.conflictAction === "skip"
                                            ? "bg-elevated text-primary"
                                            : "text-muted hover:text-primary",
                                        ].join(" ")}
                                      >
                                        Пропустить
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEntityConflictAction(
                                            entity.tempId,
                                            "update"
                                          )
                                        }
                                        className={[
                                          "h-6 px-2 rounded-[3px] text-[10.5px] font-medium transition-colors cursor-pointer",
                                          entity.conflictAction === "update"
                                            ? "bg-accent-subtle text-accent border border-accent/40"
                                            : "text-muted hover:text-primary",
                                        ].join(" ")}
                                      >
                                        Обновить
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Links */}
                        {validLinks.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-medium uppercase tracking-wide text-muted px-0.5">
                              Связи ({validLinks.length})
                            </div>
                            {validLinks.map((link) => (
                              <label
                                key={link.tempId}
                                className="rounded-[var(--radius-sm)] border border-hairline bg-recessed px-3 py-1.5 flex items-start gap-2.5 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={link.included}
                                  onChange={() => toggleLinkIncluded(link.tempId)}
                                  className="mt-0.5 accent-[#DB5A42] cursor-pointer shrink-0"
                                />
                                <div className="min-w-0 flex-1 text-[11.5px]">
                                  <div className="flex items-center gap-1.5 flex-wrap text-primary">
                                    <Link2
                                      className="w-3 h-3 text-muted shrink-0"
                                      strokeWidth={1.6}
                                    />
                                    <span className="font-medium break-words">
                                      {link.fromName}
                                    </span>
                                    <span className="text-muted">—</span>
                                    <span className="px-1.5 py-0.2 rounded-[4px] border border-hairline bg-canvas text-[10.5px] font-mono text-accent">
                                      {getCodexRelationLabel(link.relationType)}
                                    </span>
                                    <span className="text-muted">→</span>
                                    <span className="font-medium break-words">
                                      {link.toName}
                                    </span>
                                  </div>
                                </div>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>

                      {submitError && (
                        <p className="text-[12px] text-accent">{submitError}</p>
                      )}

                      <div className="pt-1 flex items-center justify-between gap-3 border-t border-hairline">
                        <span className="text-[11px] font-mono text-muted">
                          К применению: {selectedCountSummary.entities} сущн.
                          {selectedCountSummary.links > 0
                            ? ` · ${selectedCountSummary.links} связ.`
                            : ""}
                          {selectedCountSummary.worldState ? " · HUD" : ""}
                          {selectedCountSummary.campaign ? " · поля кампании" : ""}
                        </span>

                        <button
                          type="button"
                          disabled={
                            isSubmitting || selectedCountSummary.totalActions === 0
                          }
                          onClick={() => void handleConfirm()}
                          className="h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:pointer-events-none shrink-0"
                        >
                          {isSubmitting
                            ? "Применение…"
                            : context === "gm_creation"
                              ? "Подставить в форму"
                              : "Применить"}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fullscreen Prompt Editor Portal */}
      {isOpen &&
        isFullscreenPrompt &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Промпт для нейросети на весь экран"
            className="fixed inset-0 z-[85] bg-[rgba(0,0,0,0.82)]"
            onClick={() => setIsFullscreenPrompt(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-4 z-[70] rounded-[var(--radius-lg)] bg-canvas border border-hairline flex flex-col overflow-hidden"
            >
              <header className="px-4 py-2.5 border-b border-hairline bg-recessed flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <OpenAI size={15} aria-hidden />
                  <span className="text-[13px] font-medium text-primary truncate">
                    Промпт для нейросети · {activeModeLabel}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isPromptEdited && (
                    <button
                      type="button"
                      onClick={handlePromptReset}
                      className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-elevated/60 hover:border-accent/50 text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" strokeWidth={1.6} />
                      <span>Сброс</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt()}
                    className={[
                      "h-7 px-2.5 rounded-[var(--radius-sm)] border text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors",
                      copiedPrompt
                        ? "border-accent/50 bg-accent-subtle text-accent"
                        : "border-hairline bg-elevated/60 hover:border-accent/50 text-primary",
                    ].join(" ")}
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="w-3.5 h-3.5" strokeWidth={1.8} />
                        <span>Скопировано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Копировать</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsFullscreenPrompt(false)}
                    aria-label="Свернуть полноэкранный промпт"
                    className="w-7 h-7 rounded-[var(--radius-sm)] border border-hairline bg-elevated/60 hover:border-accent/50 text-muted hover:text-primary inline-flex items-center justify-center cursor-pointer"
                  >
                    <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                </div>
              </header>

              <textarea
                value={promptText}
                onChange={(e) => {
                  setPromptText(e.target.value);
                  setIsPromptEdited(true);
                }}
                spellCheck={false}
                autoFocus
                className="flex-1 w-full bg-recessed p-4 text-[12.5px] leading-relaxed font-mono text-primary/95 focus:outline-none resize-none"
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
