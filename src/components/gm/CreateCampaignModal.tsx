import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useDialogLayer } from "../../hooks/useDialogLayer";
import type { AiImportPlan } from "../../lib/aiJsonParser";
import { FADE_CRISP, SPRING_COLLAPSE, SPRING_TAB } from "../../lib/motion";
import { createDefaultGmConfig, type GmConfig } from "../../types/gm";
import { MobileHeader } from "../mobile/MobileHeader";
import { MobileSwitch } from "../mobile/MobileSwitch";
import {
  TextArea,
  TextInput,
  ModalHeader,
  ModalShell,
  AdventureIcon,
  AiImportIcon,
  ArrowLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  Toggle,
} from "../ui";
import { AiImportModal } from "./AiImportModal";
import { AiImportTriggerButton } from "./AiImportTriggerButton";
import { estimateTokens } from "../../lib/format";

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

  }, [isOpen]);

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

  // Desktop dismissal lives in <ModalShell>.
  useDialogLayer({
    isOpen: isOpen && isCompact,
    layer: "modal",
    containerRef: dialogRef,
    onDismiss: onClose,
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
              ref={dialogRef}
              tabIndex={-1}
              className="fixed inset-0 z-layer-modal bg-canvas flex flex-col overflow-hidden text-primary"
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
                  data-press="card"
                  onClick={() => setIsAiImportOpen(true)}
                  className="w-full min-w-0 p-4 rounded-[var(--radius-card)] border border-accent/35 bg-accent-surface active:opacity-90 text-left flex items-center gap-3 cursor-pointer shrink-0"
                >
                  <span className="w-11 h-11 rounded-[var(--radius-touch)] bg-accent-surface text-accent flex items-center justify-center shrink-0">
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
                    strokeWidth={1.8}
                  />
                </button>

                {pendingAiImportPlan && (
                  <div className="px-4 py-3 rounded-[var(--radius-card)] border border-success/35 bg-success-subtle flex items-center justify-between gap-2 text-[13px] text-success shrink-0">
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
                      className="w-7 h-7 rounded-full flex items-center justify-center text-success active:bg-hover cursor-pointer shrink-0"
                    >
                      <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                  </div>
                )}

                {/* Main fields */}
                <section className="flex flex-col gap-3.5 shrink-0">
                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-secondary">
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
                      className="w-full h-[52px] px-4 rounded-[var(--radius-touch)] border border-hairline bg-elevated text-[16px] text-primary placeholder:text-secondary focus:border-accent"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-secondary">
                      Первая сцена
                    </span>
                    <input
                      type="text"
                      value={firstSceneTitle}
                      onChange={(e) => setFirstSceneTitle(e.target.value)}
                      className="w-full h-[52px] px-4 rounded-[var(--radius-touch)] border border-hairline bg-elevated text-[16px] text-primary focus:border-accent"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="mobile-gm-prompt"
                      className="px-1 text-[14px] font-medium text-secondary"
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
                      className="w-full px-3.5 py-3 rounded-[var(--radius-touch)] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={insertUserMacroIntoPrompt}
                      className="touch-hit self-start h-[34px] px-3 rounded-full border border-hairline bg-surface active:bg-hover text-primary/90 text-[13px] cursor-pointer"
                    >
                      + {"{{user}}"}
                    </button>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-secondary">
                      Вводная сцена / завязка (опционально)
                    </span>
                    <textarea
                      rows={3}
                      placeholder="Стартовый пост Мастера, с которого начинается кампания…"
                      value={openingMessage}
                      onChange={(e) => setOpeningMessage(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-[var(--radius-touch)] border border-hairline bg-elevated text-[15px] leading-[1.5] text-primary placeholder:text-secondary resize-none focus:border-accent"
                    />
                  </label>
                </section>

                {/* Director rules accordion */}
                <section className="rounded-[var(--radius-card)] bg-surface flex flex-col overflow-hidden shrink-0">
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
                      <span className="text-[13px] text-secondary">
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
                          className="p-3 rounded-[var(--radius-touch)] border border-hairline bg-input flex flex-col gap-2"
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
                            aria-label="Текст правила"
                            rows={2}
                            value={rule.content}
                            onChange={(e) => {
                              const next = [...gmConfig.hiddenRules];
                              next[idx] = { ...rule, content: e.target.value };
                              setGmConfig({ ...gmConfig, hiddenRules: next });
                            }}
                            className="w-full px-3 py-2 rounded-[var(--radius-lg)] border border-hairline bg-surface text-[13px] leading-[1.45] text-primary/90 resize-none focus:border-accent"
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
                    "w-full h-[52px] rounded-full text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                    canCreate
                      ? "bg-accent active:opacity-90 text-on-accent"
                      : "bg-elevated text-secondary",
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
  const promptTokenEstimate = estimateTokens(gmConfig.systemPrompt);

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={onClose}
        initialFocusRef={titleInputRef}
        className="w-[680px] max-w-full max-h-[88vh]"
      >
        {isOpen && (
          <>
            <ModalHeader
              icon={<AdventureIcon className="w-4 h-4" strokeWidth={1.6} />}
              title="Новая GM-кампания"
              subtitle="Сцены, скрытые режиссёрские правила и контроль контекста"
              onClose={onClose}
              actions={
                <AiImportTriggerButton
                  compact
                  onClick={() => setIsAiImportOpen(true)}
                  title="Сгенерировать и импортировать кампанию через внешнюю нейросеть"
                />
              }
            />

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 flex flex-col gap-[15px]">
              <div className="grid grid-cols-[1.35fr_1fr] gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] text-secondary">
                    Название кампании <span className="text-accent">*</span>
                  </span>
                  <TextInput
                    ref={titleInputRef}
                    value={title}
                    aria-invalid={Boolean(titleError)}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (titleError) setTitleError(null);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Например, Хроники Белого Порта"
                    autoFocus
                  />
                  {titleError && (
                    <span role="alert" className="text-[12px] text-danger">
                      {titleError}
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] text-secondary">
                    Первая сцена
                  </span>
                  <TextInput
                    value={firstSceneTitle}
                    onChange={(e) => setFirstSceneTitle(e.target.value)}
                    placeholder="Сцена 1"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-secondary">
                    Системный промпт Мастера (сеттинг, правила, тон)
                  </span>
                  {promptTokenEstimate > 0 && (
                    <span className="text-[11px] font-mono text-secondary">
                      ~{promptTokenEstimate} ток.
                    </span>
                  )}
                </div>
                <TextArea
                  rows={4}
                  value={gmConfig.systemPrompt}
                  onChange={(e) =>
                    setGmConfig({ ...gmConfig, systemPrompt: e.target.value })
                  }
                  placeholder="Опишите мир, атмосферу, стиль повествования Мастера и роль {{user}}…"
                  className="min-h-[92px]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] text-secondary">
                  Вводная сцена / завязка (опционально)
                </span>
                <TextArea
                  rows={3}
                  value={openingMessage}
                  onChange={(e) => setOpeningMessage(e.target.value)}
                  placeholder="Стартовый пост Мастера, с которого начинается кампания…"
                  className="min-h-[74px]"
                />
              </label>

              {/* Compact Director Rules Card */}
              <div className="rounded-[var(--radius-lg)] bg-card border border-hairline overflow-hidden shrink-0">
                <button
                  type="button"
                  data-press="card"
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
                      <ChevronRightIcon className="w-[13px] h-[13px]" strokeWidth={1.6} />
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
                                <div className="text-[12px] text-secondary mt-px truncate">
                                  {rule.content.trim() || "Пустое правило — нажмите «Текст», чтобы заполнить"}
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => toggleRuleExpanded(rule.id)}
                                  className={[
                                    "text-[12px] transition-colors hit-area cursor-pointer whitespace-nowrap",
                                    isExpanded
                                      ? "text-accent"
                                      : "text-secondary hover:text-primary",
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
                                    <TextArea
                                      aria-label="Текст правила"
                                      rows={2}
                                      value={rule.content}
                                      onChange={(e) => {
                                        const next = [...gmConfig.hiddenRules];
                                        next[idx] = { ...rule, content: e.target.value };
                                        setGmConfig({ ...gmConfig, hiddenRules: next });
                                      }}
                                      placeholder="Текст директивы для Мастера…"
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
                <div className="rounded-[var(--radius-md)] border border-accent/35 bg-accent-surface px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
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
                    className="w-7 h-7 rounded-[var(--radius-xs)] flex items-center justify-center text-secondary hover:text-primary hover:bg-chip cursor-pointer shrink-0"
                  >
                    <CloseIcon className="w-3 h-3" strokeWidth={1.6} />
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
            <footer className="px-5 py-3.5 border-t border-divider bg-recessed flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 rounded-[var(--radius-sm)] bg-chip border border-hairline hover:bg-elevated text-[12.5px] text-soft hover:text-primary transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isCreating}
                onClick={() => void handleSubmit()}
                className="h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-on-accent text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-55"
              >
                {isCreating ? "Создание…" : "Создать кампанию"}
              </button>
            </footer>
          </>
        )}
      </ModalShell>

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
