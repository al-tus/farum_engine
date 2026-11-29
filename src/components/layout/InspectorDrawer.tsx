import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import { estimateTokens } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_PANEL } from "../../lib/motion";
import type { CodexEntryType } from "../../types";
import { InspectorGmConsole, type GmInspectorTab } from "../gm";
import { CharacterAvatar, TextArea } from "../ui";

interface InspectorDrawerProps {
  isOpen: boolean;
  activeGmTab?: GmInspectorTab;
  onChangeGmTab?: (tab: GmInspectorTab) => void;
  onOpenCodex?: (
    entryId?: string | null,
    createType?: CodexEntryType | null
  ) => void;
  onOpenArchivistReview?: () => void;
  onOpenArchivistSettings?: () => void;
  onOpenGenerationSettings: () => void;
}

export function InspectorDrawer({
  isOpen,
  activeGmTab = "scene",
  onChangeGmTab,
  onOpenCodex,
  onOpenArchivistReview,
  onOpenArchivistSettings,
  onOpenGenerationSettings,
}: InspectorDrawerProps) {
  const { activeChat, activeCharacter, saveCharacter } = useChat();
  const { settings } = useSettings();
  const { generation } = settings;

  const activeProfile =
    settings.connections.profiles.find(
      (p) => p.id === settings.connections.activeProfileId
    ) ?? settings.connections.profiles[0];

  const isGmMode = activeChat?.mode === "gm";

  // Standard character editing state
  const [isEditing, setIsEditing] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [scenarioDraft, setScenarioDraft] = useState("");
  const [systemPromptDraft, setSystemPromptDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setIsEditing(false);
  }, [activeCharacter?.id]);

  const startEditing = () => {
    if (!activeCharacter) return;
    setDescriptionDraft(activeCharacter.description);
    setScenarioDraft(activeCharacter.scenario);
    setSystemPromptDraft(activeCharacter.systemPrompt);
    setIsEditing(true);
  };

  const handleSaveCharacter = async () => {
    if (!activeCharacter) return;
    setIsSaving(true);
    try {
      await saveCharacter({
        ...activeCharacter,
        description: descriptionDraft,
        scenario: scenarioDraft,
        systemPrompt: systemPromptDraft,
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const targetWidth = isGmMode ? 340 : 280;

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.aside
          aria-label="Инспектор персонажа и параметров"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: targetWidth, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={SPRING_PANEL}
          className="shrink-0 bg-recessed border-l border-hairline flex flex-col overflow-hidden"
        >
          <motion.div
            initial={{ x: 16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 12, opacity: 0 }}
            transition={SPRING_PANEL}
            className={
              isGmMode
                ? "w-[340px] shrink-0 h-full flex flex-col"
                : "w-[280px] shrink-0 h-full flex flex-col"
            }
          >
            {isGmMode ? (
              <InspectorGmConsole
                activeTab={activeGmTab}
                onChangeTab={(tab) => onChangeGmTab?.(tab)}
                onOpenCodex={(entryId, createType) =>
                  onOpenCodex?.(entryId, createType)
                }
                onOpenArchivistReview={onOpenArchivistReview}
                onOpenArchivistSettings={onOpenArchivistSettings}
                onOpenGenerationSettings={onOpenGenerationSettings}
              />
            ) : (
              <div className="w-[280px] h-full overflow-y-auto flex flex-col">
            {/* Character summary */}
            <section className="p-4 border-b border-hairline space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
                  <UserRound className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Персонаж</span>
                </div>

                {activeCharacter && !isEditing && (
                  <button
                    type="button"
                    onClick={startEditing}
                    aria-label="Редактировать персонажа"
                    title="Быстрое редактирование"
                    className="w-6 h-6 rounded-[4px] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" strokeWidth={1.6} />
                  </button>
                )}
              </div>

              {activeCharacter ? (
                <>
                  <div className="flex items-center gap-3">
                    <CharacterAvatar
                      name={activeCharacter.name}
                      avatarPath={activeCharacter.avatarPath}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-primary truncate">
                        {activeCharacter.name}
                      </div>
                      {activeCharacter.tagline && (
                        <div className="text-[12px] text-muted truncate">
                          {activeCharacter.tagline}
                        </div>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5 pt-1">
                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Описание
                        </span>
                        <TextArea
                          rows={3}
                          value={descriptionDraft}
                          onChange={(e) => setDescriptionDraft(e.target.value)}
                          className="text-[12px]"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Сценарий
                        </span>
                        <TextArea
                          rows={2}
                          value={scenarioDraft}
                          onChange={(e) => setScenarioDraft(e.target.value)}
                          className="text-[12px]"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="block text-[11px] text-muted">
                          Системный промпт
                        </span>
                        <TextArea
                          rows={3}
                          value={systemPromptDraft}
                          onChange={(e) => setSystemPromptDraft(e.target.value)}
                          className="font-mono text-[11.5px]"
                        />
                      </label>

                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsEditing(false)}
                          className="h-7 px-2 rounded-[4px] border border-hairline text-[11.5px] text-muted hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3 h-3" strokeWidth={1.6} />
                          <span>Отмена</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleSaveCharacter()}
                          className="h-7 px-2.5 rounded-[4px] bg-accent hover:bg-accent-hover text-[11.5px] font-medium text-primary inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <Check className="w-3 h-3" strokeWidth={1.8} />
                          <span>Сохранить</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    (() => {
                      const personaName = settings.prompts.persona.name;
                      const resolvedDescription = activeCharacter.description.trim()
                        ? applyMessageMacros(
                            activeCharacter.description.trim(),
                            activeCharacter.name,
                            personaName
                          )
                        : "";
                      const descriptionTokens =
                        estimateTokens(resolvedDescription);

                      const cardPromptParts: string[] = [];
                      if (activeCharacter.systemPrompt.trim()) {
                        cardPromptParts.push(
                          applyMessageMacros(
                            activeCharacter.systemPrompt.trim(),
                            activeCharacter.name,
                            personaName
                          )
                        );
                      }
                      cardPromptParts.push(`Character: ${activeCharacter.name}`);
                      if (resolvedDescription) {
                        cardPromptParts.push(`Description: ${resolvedDescription}`);
                      }
                      if (activeCharacter.personality.trim()) {
                        cardPromptParts.push(
                          `Personality: ${applyMessageMacros(
                            activeCharacter.personality.trim(),
                            activeCharacter.name,
                            personaName
                          )}`
                        );
                      }
                      if (activeCharacter.scenario.trim()) {
                        cardPromptParts.push(
                          `Scenario: ${applyMessageMacros(
                            activeCharacter.scenario.trim(),
                            activeCharacter.name,
                            personaName
                          )}`
                        );
                      }
                      if (activeCharacter.exampleDialogue.trim()) {
                        cardPromptParts.push(
                          `Example Dialogue:\n${applyMessageMacros(
                            activeCharacter.exampleDialogue.trim(),
                            activeCharacter.name,
                            personaName
                          )}`
                        );
                      }
                      const postHistory =
                        activeCharacter.postHistoryInstructions?.trim() ?? "";
                      if (postHistory) {
                        cardPromptParts.push(
                          applyMessageMacros(
                            postHistory,
                            activeCharacter.name,
                            personaName
                          )
                        );
                      }
                      const totalCardTokens = estimateTokens(
                        cardPromptParts.join("\n")
                      );

                      return (
                        <>
                          {activeCharacter.description && (
                            <div>
                              <p className="text-[12.5px] leading-[1.55] text-muted">
                                {applyMessageMacros(
                                  activeCharacter.description,
                                  activeCharacter.name,
                                  personaName
                                )}
                              </p>
                              <div className="text-[11px] text-[var(--text-secondary)] tabular-nums mt-1.5">
                                {totalCardTokens > descriptionTokens
                                  ? `Описание: ~${descriptionTokens} · Вся карточка: ~${totalCardTokens} токенов`
                                  : `~${descriptionTokens} токенов`}
                              </div>
                            </div>
                          )}

                          {!activeCharacter.description && totalCardTokens > 0 && (
                            <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                              Вся карточка: ~{totalCardTokens} токенов
                            </div>
                          )}

                          {activeCharacter.scenario && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-medium text-muted">
                                Сценарий
                              </div>
                              <p className="text-[12px] leading-[1.5] text-muted">
                                {applyMessageMacros(
                                  activeCharacter.scenario,
                                  activeCharacter.name,
                                  personaName
                                )}
                              </p>
                            </div>
                          )}

                          {activeCharacter.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {activeCharacter.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2 py-0.5 rounded-md bg-accent-subtle text-accent text-[11px] font-medium"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()
                  )}
                </>
              ) : (
                <p className="text-[12.5px] text-muted">Персонаж не выбран</p>
              )}
            </section>

            {/* System prompt preview */}
            {!isEditing && (
              <section className="p-4 border-b border-hairline space-y-2.5">
                <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Системный промпт</span>
                </div>

                <div className="rounded-md bg-canvas border border-hairline p-2.5 text-[12px] leading-[1.55] text-muted max-h-40 overflow-y-auto">
                  {applyMessageMacros(
                    activeCharacter?.systemPrompt ||
                      settings.prompts.globalSystemPrompt ||
                      "—",
                    activeCharacter?.name,
                    settings.prompts.persona.name
                  )}
                </div>
              </section>
            )}

        {/* Active model & generation summary */}
        <section className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Модель и параметры</span>
          </div>

          <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
            <div className="text-[11px] text-muted">Активная модель</div>
            <div className="text-[12px] font-mono text-primary truncate mt-0.5">
              {activeProfile?.modelId || "Не выбрана"}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
              <div className="text-[11px] text-muted">Temperature</div>
              <div className="text-[13px] font-mono text-primary mt-0.5">
                {generation.temperature.enabled
                  ? generation.temperature.value.toFixed(2)
                  : "Выкл"}
              </div>
            </div>
            <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
              <div className="text-[11px] text-muted">Контекст</div>
              <div className="text-[13px] font-mono text-primary mt-0.5">
                {generation.contextLength}
              </div>
            </div>
          </div>

              <button
                type="button"
                onClick={onOpenGenerationSettings}
                className="w-full h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated hover:bg-elevated/80 border border-hairline text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
              >
                Параметры генерации…
              </button>
            </section>
            </div>
          )}
          </motion.div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
