import { useEffect, useState } from "react";
import { ChevronRight, Compass, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { FADE_CRISP, SPRING_COLLAPSE, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import { createDefaultGmConfig, type GmConfig } from "../../types/gm";
import { TextArea, TextInput, Toggle } from "../ui";

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CreateCampaignModal({
  isOpen,
  onClose,
}: CreateCampaignModalProps) {
  const { createGmCampaign } = useChat();

  const [title, setTitle] = useState("");
  const [firstSceneTitle, setFirstSceneTitle] = useState("Сцена 1");
  const [gmConfig, setGmConfig] = useState<GmConfig>(createDefaultGmConfig);
  const [openingMessage, setOpeningMessage] = useState("");
  const [showHiddenRules, setShowHiddenRules] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setTitle("");
      setFirstSceneTitle("Сцена 1");
      setGmConfig(createDefaultGmConfig());
      setOpeningMessage("");
      setShowHiddenRules(false);
      setErrorMsg(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg("Введите название кампании");
      return;
    }

    setIsCreating(true);
    setErrorMsg(null);
    try {
      await createGmCampaign(
        trimmedTitle,
        gmConfig,
        openingMessage.trim() || null,
        firstSceneTitle.trim() || "Сцена 1"
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreating(false);
    }
  };

  return (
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
          className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.72)] flex items-center justify-center p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className="w-[680px] max-w-[92vw] max-h-[86vh] rounded-[var(--radius-lg)] bg-canvas border border-hairline overflow-hidden flex flex-col"
          >
            <header className="px-5 py-3.5 border-b border-hairline bg-recessed flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <Compass className="w-4 h-4 text-accent" strokeWidth={1.6} />
                <div>
                  <h2
                    id="create-campaign-title"
                    className="text-[14.5px] font-medium text-primary"
                  >
                    Новая GM-кампания
                  </h2>
                  <p className="text-[11.5px] text-muted">
                    Сцены, скрытые режиссёрские правила и контроль контекста
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть"
                className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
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
  );
}
