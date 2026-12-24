import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import type { AiImportPlan } from "../../lib/aiJsonParser";
import { useBackHandler } from "../../lib/backHandler";
import { FADE_CRISP, SPRING_COLLAPSE, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import { createDefaultGmConfig, type GmConfig } from "../../types/gm";
import { MobileHeader } from "../mobile/MobileHeader";
import { MobileSwitch } from "../mobile/MobileSwitch";
import {
  AdventureIcon,
  AiImportIcon,
  ArrowLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  Toggle,
} from "../ui";
import { AiImportModal } from "./AiImportModal";
import { AiImportTriggerButton } from "./AiImportTriggerButton";

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreateCampaignModal({
  isOpen,
  onClose,
}: CreateCampaignModalProps) {
  const isCompact = useCompactLayout();
  const { createGmCampaign, applyAiImport } = useChat();
  const mobilePromptRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [firstSceneTitle, setFirstSceneTitle] = useState("Сцена 1");
  const [gmConfig, setGmConfig] = useState<GmConfig>(createDefaultGmConfig);
  const [openingMessage, setOpeningMessage] = useState("");
  const [showHiddenRules, setShowHiddenRules] = useState(false);
  const [isDesktopRulesOpen, setIsDesktopRulesOpen] = useState(true);
  const [expandedRuleIds, setExpandedRuleIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isAiImportOpen, setIsAiImportOpen] = useState(false);
  const [pendingAiImportPlan, setPendingAiImportPlan] =
    useState<AiImportPlan | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setTitle("");
      setTitleError(null);
      setFirstSceneTitle("Сцена 1");
      setGmConfig(createDefaultGmConfig());
      setOpeningMessage("");
      setShowHiddenRules(false);
      setIsDesktopRulesOpen(true);
      setExpandedRuleIds([]);
      setErrorMsg(null);
      setIsAiImportOpen(false);
      setPendingAiImportPlan(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isAiImportOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isAiImportOpen, onClose]);

  const handleAiPlanConfirm = useCallback((plan: AiImportPlan) => {
    if (plan.campaign) {
      if (plan.campaign.title.trim()) {
        setTitle(plan.campaign.title.trim());
      }
      if (plan.campaign.firstSceneTitle.trim()) {
        setFirstSceneTitle(plan.campaign.firstSceneTitle.trim());
      }
      setGmConfig((prev) => ({
        ...prev,
        systemPrompt: plan.campaign?.systemPrompt.trim()
          ? plan.campaign.systemPrompt
          : prev.systemPrompt,
        hiddenRules:
          plan.campaign?.hiddenRules && plan.campaign.hiddenRules.length > 0
            ? plan.campaign.hiddenRules
            : prev.hiddenRules,
        defaultOocTtl: plan.campaign?.defaultOocTtl ?? prev.defaultOocTtl,
      }));
      if (plan.campaign.openingMessage.trim()) {
        setOpeningMessage(plan.campaign.openingMessage);
      }
    }

    const hasCodexOrWorldPayload =
      plan.entities.some((e) => e.included) ||
      plan.links.some((l) => l.included) ||
      Boolean(plan.worldState?.included);

    setPendingAiImportPlan(
      hasCodexOrWorldPayload ? { ...plan, campaign: null } : null
    );
    setTitleError(null);
    setErrorMsg(null);
  }, []);

  const handleSubmit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError("Введите название кампании");
      setErrorMsg(null);
      titleInputRef.current?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
      titleInputRef.current?.focus();
      return;
    }

    setIsCreating(true);
    setTitleError(null);
    setErrorMsg(null);
    try {
      const createdChatId = await createGmCampaign(
        trimmedTitle,
        gmConfig,
        openingMessage.trim() || null,
        firstSceneTitle.trim() || "Сцена 1"
      );
      if (pendingAiImportPlan && createdChatId) {
        await applyAiImport(createdChatId, pendingAiImportPlan, []);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreating(false);
    }
  };

  useBackHandler(isOpen && !isAiImportOpen, onClose, 60);
  useDialogFocusTrap(isOpen && !isAiImportOpen, dialogRef, {
    initialFocusRef: titleInputRef,
  });

  const insertUserMacroIntoPrompt = () => {
    const el = mobilePromptRef.current;
    const token = "{{user}}";
    const current = gmConfig.systemPrompt;
    if (!el) {
      setGmConfig((prev) => ({
        ...prev,
        systemPrompt: current ? `${current} ${token}` : token,
      }));
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const prefix = before.length > 0 && !/\s$/.test(before) ? " " : "";
    setGmConfig((prev) => ({
      ...prev,
      systemPrompt: `${before}${prefix}${token}${after}`,
    }));
    const nextCaret = before.length + prefix.length + token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  };

  if (isCompact) {
    const enabledRulesCount = gmConfig.hiddenRules.filter((r) => r.enabled).length;
    const canCreate = Boolean(title.trim()) && !isCreating;
    return (
      <>
        <AnimatePresence>
          {isOpen && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-campaign-title"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              className="fixed inset-0 z-50 bg-canvas flex flex-col overflow-hidden text-primary"
            >
              <MobileHeader
                left={
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Назад"
                    className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
                  >
                    <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
                  </button>
                }
                center={
                  <h1
                    id="create-campaign-title"
                    className="text-[20px] leading-[26px] font-semibold truncate"
                  >
                    Новое приключение
                  </h1>
                }
              />

              <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-6 flex flex-col gap-4.5">
                {/* Build world via AI card */}
                <button
                  type="button"
                  onClick={() => setIsAiImportOpen(true)}
                  className="w-full min-w-0 p-4 rounded-[20px] border border-accent/35 bg-accent-surface active:opacity-90 text-left flex items-center gap-3 cursor-pointer shrink-0"
                >
                  <span className="w-11 h-11 rounded-[14px] bg-accent-surface text-accent flex items-center justify-center shrink-0">
                    <AiImportIcon className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[16px] leading-[20px] font-semibold text-primary">
                      Собрать мир через ИИ
                    </span>
                    <span className="text-[13px] leading-[18px] text-secondary">
                      Сгенерировать кампанию и Кодекс в один клик
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="w-[18px] h-[18px] text-accent shrink-0"
                    strokeWidth={2}
                  />
                </button>

                {pendingAiImportPlan && (
                  <div className="px-4 py-3 rounded-[16px] border border-emerald-500/30 bg-emerald-500/12 flex items-center justify-between gap-2 text-[13px] text-emerald-600 dark:text-emerald-400 shrink-0">
                    <span className="min-w-0">
                      К импорту после создания:{" "}
                      {[
                        pendingAiImportPlan.entities.filter((e) => e.included)
                          .length > 0 &&
                          `${pendingAiImportPlan.entities.filter((e) => e.included).length} сущн.`,
                        pendingAiImportPlan.links.filter((l) => l.included)
                          .length > 0 &&
                          `${pendingAiImportPlan.links.filter((l) => l.included).length} связ.`,
                        pendingAiImportPlan.worldState?.included && "Состояние мира",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <button
                      type="button"
                      aria-label="Очистить отложенный импорт"
                      onClick={() => setPendingAiImportPlan(null)}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-emerald-600 dark:text-emerald-400 active:bg-[var(--inspector-surface-hover)] cursor-pointer shrink-0"
                    >
                      <CloseIcon className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  </div>
                )}

                {/* Main fields */}
                <section className="flex flex-col gap-3.5 shrink-0">
                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-muted">
                      Название кампании *
                    </span>
                    <input
                      type="text"
                      placeholder="Например, Хроники Белого Порта"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setErrorMsg(null);
                      }}
                      className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-elevated text-[16px] text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-muted">
                      Первая сцена
                    </span>
                    <input
                      type="text"
                      value={firstSceneTitle}
                      onChange={(e) => setFirstSceneTitle(e.target.value)}
                      className="w-full h-[52px] px-4 rounded-[16px] border border-hairline bg-elevated text-[16px] text-primary focus:border-accent focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="mobile-gm-prompt"
                      className="px-1 text-[14px] font-medium text-muted"
                    >
                      Промпт Мастера (сеттинг, правила, тон)
                    </label>
                    <textarea
                      id="mobile-gm-prompt"
                      ref={mobilePromptRef}
                      rows={4}
                      placeholder="Опишите мир, атмосферу, стиль повествования Мастера и роль {{user}}…"
                      value={gmConfig.systemPrompt}
                      onChange={(e) =>
                        setGmConfig({ ...gmConfig, systemPrompt: e.target.value })
                      }
                      className="w-full px-3.5 py-3 rounded-[16px] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-muted resize-none focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={insertUserMacroIntoPrompt}
                      className="self-start h-[34px] px-3 rounded-[17px] border border-hairline bg-surface active:bg-[var(--inspector-surface-hover)] text-primary/90 text-[13px] cursor-pointer"
                    >
                      + {"{{user}}"}
                    </button>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-muted">
                      Вводная сцена / завязка (опционально)
                    </span>
                    <textarea
                      rows={3}
                      placeholder="Стартовый пост Мастера, с которого начинается кампания…"
                      value={openingMessage}
                      onChange={(e) => setOpeningMessage(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-[16px] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-muted resize-none focus:border-accent focus:outline-none"
                    />
                  </label>
                </section>

                {/* Director rules accordion */}
                <section className="rounded-[20px] bg-surface flex flex-col overflow-hidden shrink-0">
                  <button
                    type="button"
                    aria-expanded={showHiddenRules}
                    onClick={() => setShowHiddenRules((v) => !v)}
                    className="min-h-[68px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[16px] font-semibold text-primary">
                        Режиссёрские правила
                      </span>
                      <span className="text-[13px] text-muted">
                        Скрытые директивы · {enabledRulesCount} из{" "}
                        {gmConfig.hiddenRules.length} вкл.
                      </span>
                    </span>
                    <span className="text-[13px] font-medium text-accent shrink-0">
                      {showHiddenRules ? "Скрыть" : "Показать"}
                    </span>
                  </button>

                  {showHiddenRules && (
                    <div className="px-4 pb-4 pt-2 border-t border-hairline flex flex-col gap-3">
                      {gmConfig.hiddenRules.map((rule, idx) => (
                        <div
                          key={rule.id}
                          className="p-3 rounded-[14px] border border-hairline bg-[var(--inspector-input-bg)] flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-medium text-primary">
                              {rule.title}
                            </span>
                            <MobileSwitch
                              ariaLabel={`Включить правило ${rule.title}`}
                              checked={rule.enabled}
                              onChange={(checked) => {
                                const next = [...gmConfig.hiddenRules];
                                next[idx] = { ...rule, enabled: checked };
                                setGmConfig({ ...gmConfig, hiddenRules: next });
                              }}
                            />
                          </div>
                          <textarea
                            rows={2}
                            value={rule.content}
                            onChange={(e) => {
                              const next = [...gmConfig.hiddenRules];
                              next[idx] = { ...rule, content: e.target.value };
                              setGmConfig({ ...gmConfig, hiddenRules: next });
                            }}
                            className="w-full px-3 py-2 rounded-[10px] border border-hairline bg-surface text-[13px] leading-[1.45] text-primary/90 resize-none focus:border-accent focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {errorMsg && (
                  <p role="alert" className="px-1 text-[13px] text-danger">{errorMsg}</p>
                )}
              </main>

              <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-hairline bg-canvas">
                <button
                  type="button"
                  disabled={!canCreate}
                  onClick={() => void handleSubmit()}
                  className={[
                    "w-full h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                    canCreate
                      ? "bg-accent active:opacity-90 text-on-accent"
                      : "bg-elevated text-muted",
                  ].join(" ")}
                >
                  {isCreating ? "Создание…" : "Создать кампанию"}
                </button>
              </footer>
            </motion.div>
          )}
        </AnimatePresence>

        <AiImportModal
          isOpen={isAiImportOpen}
          onClose={() => setIsAiImportOpen(false)}
          context="gm_creation"
          existingEntries={[]}
          onConfirmPlan={handleAiPlanConfirm}
        />
      </>
    );
  }

  const enabledRulesCount = gmConfig.hiddenRules.filter((r) => r.enabled).length;
  const toggleRuleExpanded = (ruleId: string) => {
    setExpandedRuleIds((prev) =>
      prev.includes(ruleId) ? prev.filter((id) => id !== ruleId) : [...prev, ruleId]
    );
  };
  const promptTokenEstimate = Math.max(
    0,
    Math.ceil(gmConfig.systemPrompt.trim().length / 4)
  );

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-campaign-title"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE_CRISP}
            className="fixed inset-0 z-50 bg-[rgba(4,4,5,0.72)] flex items-center justify-center p-4"
          >
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.965, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.975, y: 4 }}
              transition={SPRING_POP}
              className="w-[680px] max-w-[92vw] max-h-[88vh] rounded-[var(--radius-lg)] bg-canvas border border-hairline shadow-[var(--shadow-modal)] overflow-hidden flex flex-col"
            >
              {/* Header */}
              <header className="px-[22px] py-[18px] border-b border-hairline flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-[11px] min-w-0">
                  <div className="w-8 h-8 rounded-[8px] bg-accent-surface border border-accent/35 text-accent flex items-center justify-center shrink-0">
                    <AdventureIcon className="w-4 h-4" strokeWidth={1.6} />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="create-campaign-title"
                      className="text-[15.5px] font-semibold text-primary leading-tight truncate"
                    >
                      Новая GM-кампания
                    </h2>
                    <p className="text-[12px] text-secondary mt-px leading-snug truncate">
                      Сцены, скрытые режиссёрские правила и контроль контекста
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <AiImportTriggerButton
                    compact
                    onClick={() => setIsAiImportOpen(true)}
                    title="Сгенерировать и импортировать кампанию через внешнюю нейросеть"
                  />
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть"
                    className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-secondary hover:text-primary hover:bg-[var(--inspector-chip-bg)] transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                </div>
              </header>

              {/* Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-[22px] py-5 flex flex-col gap-[15px]">
                <div className="grid grid-cols-[1.35fr_1fr] gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11.5px] text-secondary">
                      Название кампании <span className="text-accent">*</span>
                    </span>
                    <input
                      ref={titleInputRef}
                      type="text"
                      value={title}
                      aria-invalid={Boolean(titleError)}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (titleError) setTitleError(null);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Например, Хроники Белого Порта"
                      autoFocus
                      className={[
                        "h-9 px-3 rounded-[8px] bg-[var(--inspector-input-bg)] border text-[13px] text-primary placeholder:text-muted focus:outline-none transition-colors",
                        titleError
                          ? "border-danger focus:border-danger"
                          : "border-accent/35 focus:border-accent",
                      ].join(" ")}
                    />
                    {titleError && (
                      <span role="alert" className="text-[11.5px] text-danger">
                        {titleError}
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11.5px] text-secondary">
                      Первая сцена
                    </span>
                    <input
                      type="text"
                      value={firstSceneTitle}
                      onChange={(e) => setFirstSceneTitle(e.target.value)}
                      placeholder="Сцена 1"
                      className="h-9 px-3 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] text-primary placeholder:text-muted focus:outline-none transition-colors"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-secondary">
                      Системный промпт Мастера (сеттинг, правила, тон)
                    </span>
                    {promptTokenEstimate > 0 && (
                      <span className="text-[11px] font-mono text-muted">
                        ~{promptTokenEstimate} ток.
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={4}
                    value={gmConfig.systemPrompt}
                    onChange={(e) =>
                      setGmConfig({ ...gmConfig, systemPrompt: e.target.value })
                    }
                    placeholder="Опишите мир, атмосферу, стиль повествования Мастера и роль {{user}}…"
                    className="w-full min-h-[92px] px-3 py-[11px] rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] leading-[1.5] text-primary placeholder:text-muted focus:outline-none resize-y transition-colors"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[11.5px] text-secondary">
                    Вводная сцена / завязка (опционально)
                  </span>
                  <textarea
                    rows={3}
                    value={openingMessage}
                    onChange={(e) => setOpeningMessage(e.target.value)}
                    placeholder="Стартовый пост Мастера, с которого начинается кампания…"
                    className="w-full min-h-[74px] px-3 py-[11px] rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[13px] leading-[1.5] text-primary placeholder:text-muted focus:outline-none resize-y transition-colors"
                  />
                </label>

                {/* Compact Director Rules Card */}
                <div className="rounded-[12px] bg-[var(--inspector-card-bg)] border border-hairline overflow-hidden shrink-0">
                  <button
                    type="button"
                    aria-expanded={isDesktopRulesOpen}
                    onClick={() => setIsDesktopRulesOpen((v) => !v)}
                    className="w-full px-3.5 py-[11px] bg-surface hover:bg-elevated flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-[7px] text-[12.5px] font-medium text-primary">
                      <motion.span
                        animate={{ rotate: isDesktopRulesOpen ? 90 : 0 }}
                        transition={SPRING_TAB}
                        className="inline-flex items-center justify-center text-secondary"
                      >
                        <ChevronRightIcon className="w-[13px] h-[13px]" strokeWidth={1.7} />
                      </motion.span>
                      <span>Скрытые режиссёрские правила</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-accent-surface border border-accent/35 text-accent text-[11px] font-medium tabular-nums shrink-0">
                      {enabledRulesCount} / {gmConfig.hiddenRules.length} вкл.
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isDesktopRulesOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SPRING_COLLAPSE}
                        className="overflow-hidden"
                      >
                        {gmConfig.hiddenRules.map((rule, idx) => {
                          const isExpanded = expandedRuleIds.includes(rule.id);
                          return (
                            <div
                              key={rule.id}
                              className="border-t border-hairline"
                            >
                              <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                                <div className="min-w-0 flex-1">
                                  <div className="text-[12.5px] font-medium text-primary truncate">
                                    {rule.title}
                                  </div>
                                  <div className="text-[11.5px] text-secondary mt-px truncate">
                                    {rule.content.trim() || "Пустое правило — нажмите «Текст», чтобы заполнить"}
                                  </div>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleRuleExpanded(rule.id)}
                                    className={[
                                      "text-[11.5px] transition-colors cursor-pointer whitespace-nowrap",
                                      isExpanded
                                        ? "text-accent"
                                        : "text-muted hover:text-primary",
                                    ].join(" ")}
                                  >
                                    {isExpanded ? "Текст ▾" : "Текст ▸"}
                                  </button>
                                  <Toggle
                                    ariaLabel={`Включить правило ${rule.title}`}
                                    checked={rule.enabled}
                                    onChange={(checked) => {
                                      const next = [...gmConfig.hiddenRules];
                                      next[idx] = { ...rule, enabled: checked };
                                      setGmConfig({ ...gmConfig, hiddenRules: next });
                                    }}
                                  />
                                </div>
                              </div>

                              <AnimatePresence initial={false}>
                                {isExpanded && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={SPRING_COLLAPSE}
                                    className="overflow-hidden"
                                  >
                                    <div className="px-3.5 pb-3 pt-0.5">
                                      <textarea
                                        rows={2}
                                        value={rule.content}
                                        onChange={(e) => {
                                          const next = [...gmConfig.hiddenRules];
                                          next[idx] = { ...rule, content: e.target.value };
                                          setGmConfig({ ...gmConfig, hiddenRules: next });
                                        }}
                                        placeholder="Текст директивы для Мастера…"
                                        className="w-full px-3 py-2 rounded-[8px] bg-[var(--inspector-input-bg)] border border-hairline focus:border-accent/55 text-[12px] leading-[1.5] text-primary placeholder:text-muted focus:outline-none resize-y"
                                      />
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {pendingAiImportPlan && (
                  <div className="rounded-[8px] border border-accent/35 bg-accent-surface px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="text-primary min-w-0 break-words">
                      К импорту в Кодекс после создания:{" "}
                      <span className="font-mono text-accent">
                        {[
                          pendingAiImportPlan.entities.filter((e) => e.included)
                            .length > 0 &&
                            `${pendingAiImportPlan.entities.filter((e) => e.included).length} сущн.`,
                          pendingAiImportPlan.links.filter((l) => l.included)
                            .length > 0 &&
                            `${pendingAiImportPlan.links.filter((l) => l.included).length} связ.`,
                          pendingAiImportPlan.worldState?.included && "Состояние мира",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingAiImportPlan(null)}
                      aria-label="Очистить отложенный импорт"
                      className="w-5 h-5 rounded-[5px] flex items-center justify-center text-secondary hover:text-primary hover:bg-[var(--inspector-chip-bg)] cursor-pointer shrink-0"
                    >
                      <CloseIcon className="w-3 h-3" strokeWidth={1.7} />
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-subtle text-[12px] text-danger"
                  >
                    {errorMsg}
                  </div>
                )}
              </div>

              {/* Footer */}
              <footer className="px-[22px] py-3.5 border-t border-[var(--inspector-divider)] bg-recessed flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-[34px] px-3.5 rounded-[var(--radius-md)] bg-[var(--inspector-chip-bg)] border border-hairline hover:bg-elevated text-[12.5px] text-[var(--inspector-ink-secondary)] hover:text-primary transition-colors cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => void handleSubmit()}
                  className="h-[34px] px-4 rounded-[var(--radius-md)] bg-accent hover:bg-accent-hover text-on-accent text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-55"
                >
                  {isCreating ? "Создание…" : "Создать кампанию"}
                </button>
              </footer>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AiImportModal
        isOpen={isAiImportOpen}
        onClose={() => setIsAiImportOpen(false)}
        context="gm_creation"
        existingEntries={[]}
        onConfirmPlan={handleAiPlanConfirm}
      />
    </>
  );
}
