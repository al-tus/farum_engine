import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Compass, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import type { AiImportPlan } from "../../lib/aiJsonParser";
import { useBackHandler } from "../../lib/backHandler";
import { FADE_CRISP, SPRING_COLLAPSE, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import { createDefaultGmConfig, type GmConfig } from "../../types/gm";
import { MobileHeader } from "../mobile/MobileHeader";
import { MobileSwitch } from "../mobile/MobileSwitch";
import { TextArea, TextInput, Toggle } from "../ui";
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

  const [title, setTitle] = useState("");
  const [firstSceneTitle, setFirstSceneTitle] = useState("Сцена 1");
  const [gmConfig, setGmConfig] = useState<GmConfig>(createDefaultGmConfig);
  const [openingMessage, setOpeningMessage] = useState("");
  const [showHiddenRules, setShowHiddenRules] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isAiImportOpen, setIsAiImportOpen] = useState(false);
  const [pendingAiImportPlan, setPendingAiImportPlan] =
    useState<AiImportPlan | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setTitle("");
      setFirstSceneTitle("Сцена 1");
      setGmConfig(createDefaultGmConfig());
      setOpeningMessage("");
      setShowHiddenRules(false);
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
    setErrorMsg(null);
  }, []);

  const handleSubmit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg("Введите название кампании");
      return;
    }

    setIsCreating(true);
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
              className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col overflow-hidden text-[#F2F2F2]"
            >
              <MobileHeader
                left={
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Назад"
                    className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 cursor-pointer"
                  >
                    <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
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
                  className="w-full min-w-0 p-4 rounded-[20px] border border-[#5A2A22] bg-[#1A100E] active:opacity-90 text-left flex items-center gap-3 cursor-pointer shrink-0"
                >
                  <span className="w-11 h-11 rounded-[14px] bg-[#2A1512] text-[#F07A62] flex items-center justify-center shrink-0">
                    <Sparkles className="w-[22px] h-[22px]" strokeWidth={1.8} />
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[16px] leading-[20px] font-semibold text-[#F2F2F2]">
                      Собрать мир через ИИ
                    </span>
                    <span className="text-[13px] leading-[18px] text-[#B8B8BE]">
                      Сгенерировать кампанию и Кодекс в один клик
                    </span>
                  </span>
                  <ChevronRight
                    className="w-[18px] h-[18px] text-[#F07A62] shrink-0"
                    strokeWidth={2}
                  />
                </button>

                {pendingAiImportPlan && (
                  <div className="px-4 py-3 rounded-[16px] border border-[#284631] bg-[#111F16] flex items-center justify-between gap-2 text-[13px] text-[#8FD6A0] shrink-0">
                    <span className="min-w-0">
                      К импорту после создания:{" "}
                      {[
                        pendingAiImportPlan.entities.filter((e) => e.included)
                          .length > 0 &&
                          `${pendingAiImportPlan.entities.filter((e) => e.included).length} сущн.`,
                        pendingAiImportPlan.links.filter((l) => l.included)
                          .length > 0 &&
                          `${pendingAiImportPlan.links.filter((l) => l.included).length} связ.`,
                        pendingAiImportPlan.worldState?.included && "HUD",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <button
                      type="button"
                      aria-label="Очистить отложенный импорт"
                      onClick={() => setPendingAiImportPlan(null)}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[#8FD6A0] active:bg-white/10 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" strokeWidth={1.8} />
                    </button>
                  </div>
                )}

                {/* Main fields */}
                <section className="flex flex-col gap-3.5 shrink-0">
                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-[#9A9AA0]">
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
                      className="w-full h-[52px] px-4 rounded-[16px] border border-[#2A2A2A] bg-[#161616] text-[16px] text-[#F2F2F2] placeholder:text-[#8E8E93] focus:border-[#DB5A42] focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-[#9A9AA0]">
                      Первая сцена
                    </span>
                    <input
                      type="text"
                      value={firstSceneTitle}
                      onChange={(e) => setFirstSceneTitle(e.target.value)}
                      className="w-full h-[52px] px-4 rounded-[16px] border border-[#2A2A2A] bg-[#161616] text-[16px] text-[#F2F2F2] focus:border-[#DB5A42] focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="mobile-gm-prompt"
                      className="px-1 text-[14px] font-medium text-[#9A9AA0]"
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
                      className="w-full px-3.5 py-3 rounded-[16px] border border-[#2A2A2A] bg-[#161616] text-[15px] leading-[1.5] text-[#F2F2F2] placeholder:text-[#8E8E93] resize-none focus:border-[#DB5A42] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={insertUserMacroIntoPrompt}
                      className="self-start h-[34px] px-3 rounded-[17px] border border-[#2A2A2A] bg-[#141414] active:bg-[#1E1E1E] text-[#D0D0D6] text-[13px] cursor-pointer"
                    >
                      + {"{{user}}"}
                    </button>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="px-1 text-[14px] font-medium text-[#9A9AA0]">
                      Вводная сцена / завязка (опционально)
                    </span>
                    <textarea
                      rows={3}
                      placeholder="Стартовый пост Мастера, с которого начинается кампания…"
                      value={openingMessage}
                      onChange={(e) => setOpeningMessage(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-[16px] border border-[#2A2A2A] bg-[#161616] text-[15px] leading-[1.5] text-[#F2F2F2] placeholder:text-[#8E8E93] resize-none focus:border-[#DB5A42] focus:outline-none"
                    />
                  </label>
                </section>

                {/* Director rules accordion */}
                <section className="rounded-[20px] bg-[#141414] flex flex-col overflow-hidden shrink-0">
                  <button
                    type="button"
                    aria-expanded={showHiddenRules}
                    onClick={() => setShowHiddenRules((v) => !v)}
                    className="min-h-[68px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[16px] font-semibold text-[#F2F2F2]">
                        Режиссёрские правила
                      </span>
                      <span className="text-[13px] text-[#9A9AA0]">
                        Скрытые директивы · {enabledRulesCount} из{" "}
                        {gmConfig.hiddenRules.length} вкл.
                      </span>
                    </span>
                    <span className="text-[13px] font-medium text-[#F07A62] shrink-0">
                      {showHiddenRules ? "Скрыть" : "Показать"}
                    </span>
                  </button>

                  {showHiddenRules && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#242424] flex flex-col gap-3">
                      {gmConfig.hiddenRules.map((rule, idx) => (
                        <div
                          key={rule.id}
                          className="p-3 rounded-[14px] border border-[#242424] bg-[#0E0E0E] flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-medium text-[#F2F2F2]">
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
                            className="w-full px-3 py-2 rounded-[10px] border border-[#242424] bg-[#141414] text-[13px] leading-[1.45] text-[#D0D0D6] resize-none focus:border-[#DB5A42] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {errorMsg && (
                  <p className="px-1 text-[13px] text-[#F07A62]">{errorMsg}</p>
                )}
              </main>

              <footer className="shrink-0 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] border-t border-[#1F1F1F] bg-[#0A0A0A]">
                <button
                  type="button"
                  disabled={!canCreate}
                  onClick={() => void handleSubmit()}
                  className={[
                    "w-full h-[52px] rounded-[26px] text-[16px] font-semibold transition-colors cursor-pointer disabled:cursor-default",
                    canCreate
                      ? "bg-[#DB5A42] active:opacity-90 text-white"
                      : "bg-[#1C1C1C] text-[#8E8E93]",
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
          className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.72)] flex items-center justify-center p-0 md:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className="w-full h-full max-w-none max-h-none rounded-none border-0 md:w-[680px] md:h-auto md:max-w-[92vw] md:max-h-[86vh] md:rounded-[var(--radius-lg)] md:border md:border-hairline bg-canvas overflow-hidden flex flex-col"
          >
            <header className="px-4 sm:px-5 py-3.5 border-b border-hairline bg-recessed flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 shrink-0">
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Compass className="w-4 h-4 text-accent shrink-0 mt-0.5" strokeWidth={1.6} />
                  <div className="min-w-0">
                    <h2
                      id="create-campaign-title"
                      className="text-[14.5px] font-medium text-primary truncate"
                    >
                      Новая GM-кампания
                    </h2>
                    <p className="text-[11.5px] text-muted leading-snug">
                      Сцены, скрытые режиссёрские правила и контроль контекста
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть"
                  className="sm:hidden w-8 h-8 -mr-1 -mt-0.5 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <AiImportTriggerButton
                  compact
                  onClick={() => setIsAiImportOpen(true)}
                />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть"
                  className="hidden sm:flex w-7 h-7 rounded-[var(--radius-sm)] items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="block text-[11.5px] text-muted">
                    Название кампании *
                  </span>
                  <TextInput
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Например, Хроники Белого Порта"
                    autoFocus
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-[11.5px] text-muted">
                    Первая сцена
                  </span>
                  <TextInput
                    value={firstSceneTitle}
                    onChange={(e) => setFirstSceneTitle(e.target.value)}
                    placeholder="Сцена 1"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="block text-[11.5px] text-muted">
                  Системный промпт Мастера (сеттинг, правила, тон)
                </span>
                <TextArea
                  rows={4}
                  autoGrow
                  maxAutoHeight={240}
                  showTokenHint
                  value={gmConfig.systemPrompt}
                  onChange={(e) =>
                    setGmConfig({ ...gmConfig, systemPrompt: e.target.value })
                  }
                  placeholder="Опишите мир, атмосферу, стиль повествования Мастера и роль {{user}}..."
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11.5px] text-muted">
                  Вводная сцена / завязка (опционально)
                </span>
                <TextArea
                  rows={3}
                  autoGrow
                  maxAutoHeight={200}
                  value={openingMessage}
                  onChange={(e) => setOpeningMessage(e.target.value)}
                  placeholder="Стартовый пост Мастера, с которого начинается кампания..."
                />
              </label>

              {/* Collapsible hidden director rules */}
              <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowHiddenRules((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-elevated/60 transition-colors duration-150 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <motion.span
                      animate={{ rotate: showHiddenRules ? 90 : 0 }}
                      transition={SPRING_TAB}
                      className="inline-flex items-center justify-center"
                    >
                      <ChevronRight
                        className="w-3.5 h-3.5 text-muted"
                        strokeWidth={1.6}
                      />
                    </motion.span>
                    <span className="text-[12.5px] font-medium text-primary">
                      Скрытые режиссёрские правила
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-muted">
                    {gmConfig.hiddenRules.filter((r) => r.enabled).length}/
                    {gmConfig.hiddenRules.length} вкл.
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {showHiddenRules && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRING_COLLAPSE}
                      className="overflow-hidden"
                    >
                      <div className="p-3.5 pt-2 border-t border-hairline space-y-3">
                        {gmConfig.hiddenRules.map((rule, idx) => (
                          <div
                            key={rule.id}
                            className="rounded-[var(--radius-sm)] border border-hairline bg-canvas p-2.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-medium text-primary">
                                {rule.title}
                              </span>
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
                            <TextArea
                              rows={2}
                              autoGrow
                              maxAutoHeight={140}
                              value={rule.content}
                              onChange={(e) => {
                                const next = [...gmConfig.hiddenRules];
                                next[idx] = { ...rule, content: e.target.value };
                                setGmConfig({ ...gmConfig, hiddenRules: next });
                              }}
                              className="text-[12px]"
                            />
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {pendingAiImportPlan && (
                <div className="rounded-[var(--radius-sm)] border border-accent/35 bg-accent-subtle/40 px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]">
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
                        pendingAiImportPlan.worldState?.included && "HUD",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingAiImportPlan(null)}
                    aria-label="Очистить отложенный импорт"
                    className="w-5 h-5 rounded-[4px] flex items-center justify-center text-muted hover:text-primary hover:bg-canvas/60 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" strokeWidth={1.7} />
                  </button>
                </div>
              )}

              {errorMsg && <p className="text-[12px] text-accent">{errorMsg}</p>}
            </div>

            <footer className="px-5 py-3 border-t border-hairline bg-recessed flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:bg-elevated/80 text-[12.5px] text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={isCreating}
                onClick={() => void handleSubmit()}
                className="h-8 px-4 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-[12.5px] font-medium text-primary transition-colors duration-150 cursor-pointer disabled:opacity-60"
              >
                Создать кампанию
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
