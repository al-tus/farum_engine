import { useEffect, useState } from "react";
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
import { applyMessageMacros } from "../../lib/macros";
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

  return (
    <aside
      aria-label="Инспектор персонажа и параметров"
      className={[
        "shrink-0 bg-recessed flex flex-col overflow-hidden transition-[width] duration-150",
        isOpen
          ? isGmMode
            ? "w-[340px] border-l border-hairline"
            : "w-[280px] border-l border-hairline"
          : "w-0 border-l-0",
      ].join(" ")}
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
                    <>
                      {activeCharacter.description && (
                        <p className="text-[12.5px] leading-[1.55] text-muted">
                          {applyMessageMacros(
                            activeCharacter.description,
                            activeCharacter.name,
                            settings.prompts.persona.name
                          )}
                        </p>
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
                              settings.prompts.persona.name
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
    </aside>
  );
}
