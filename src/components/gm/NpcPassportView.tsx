import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ImagePlus,
  Link2,
  MapPin,
  Pencil,
  ShieldAlert,
  Target,
  X,
} from "lucide-react";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { readAvatarFile, type PreparedAvatarFile } from "../../lib/avatarUpload";
import { CODEX_RELATION_LABELS } from "../../lib/codexLabels";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import { getToneMeta } from "../../lib/relationshipTones";
import {
  formatEffectiveNpcStatus,
  type CodexEntry,
  type CodexLink,
  type NpcDynamicState,
  type NpcStaticTraits,
} from "../../types";
import { SecretField, SplitMaximizeIcon } from "../ui";

interface NpcPassportViewProps {
  entry: CodexEntry;
  npcStatic: NpcStaticTraits;
  npcDynamic: NpcDynamicState;
  entryLinks: CodexLink[];
  entryById: Map<string, CodexEntry>;
  onSelectEntry: (entry: CodexEntry) => void;
  onEnterEdit: () => void;
  onUploadAvatar: (prepared: PreparedAvatarFile) => Promise<void>;
  onClearAvatar: () => Promise<void>;
  onError: (msg: string) => void;
}

export function NpcPassportView({
  entry,
  npcStatic,
  npcDynamic,
  entryLinks,
  entryById,
  onSelectEntry,
  onEnterEdit,
  onUploadAvatar,
  onClearAvatar,
  onError,
}: NpcPassportViewProps) {
  const avatarUrl = useAvatarUrl(entry.avatarPath);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  useEffect(() => {
    setIsLightboxOpen(false);
  }, [entry.id]);

  useEffect(() => {
    if (!isLightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setIsLightboxOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isLightboxOpen]);

  const handleFile = async (file: File) => {
    setIsUploadingAvatar(true);
    try {
      const prepared = await readAvatarFile(file);
      await onUploadAvatar(prepared);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void handleFile(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingAvatar(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const toneMeta = getToneMeta(
    npcDynamic.relationshipTone,
    npcDynamic.relationshipLabel
  );

  const roleText = (npcStatic.role ?? "").trim();
  const metaParts = [npcStatic.gender, npcStatic.age, npcStatic.height]
    .map((v) => (v ?? "").trim())
    .filter(Boolean);

  const appearanceRows = [
    { label: "Телосложение", value: (npcStatic.build ?? "").trim() },
    { label: "Волосы", value: (npcStatic.hair ?? "").trim() },
    { label: "Глаза", value: (npcStatic.eyes ?? "").trim() },
    {
      label: "Особые приметы",
      value: (npcStatic.distinctiveFeatures ?? "").trim(),
    },
    {
      label: "Речь и манеры",
      value: (npcStatic.voiceAndManner ?? "").trim(),
    },
  ].filter((row) => row.value.length > 0);

  const aliasesList = entry.aliases.map((a) => a.trim()).filter(Boolean);

  const locationEntry = npcDynamic.currentLocationId
    ? entryById.get(npcDynamic.currentLocationId)
    : undefined;
  const rawStatus = (npcDynamic.status ?? "").trim();
  const effectiveStatus = rawStatus ? formatEffectiveNpcStatus(npcDynamic) : "";
  const isAnchoredStatus = npcDynamic.statusPersistence === "anchored";
  const currentGoalText = (npcDynamic.currentGoal ?? "").trim();

  const hasWorldCard = Boolean(
    locationEntry || effectiveStatus || currentGoalText
  );

  const relationshipNoteText = (npcDynamic.relationshipNote ?? "").trim();
  const lastEncounterText = (npcDynamic.lastEncounterSummary ?? "").trim();
  const hasRelationCard = Boolean(relationshipNoteText || lastEncounterText);

  const nonEmptyFacts = npcStatic.facts.map((f) => f.trim()).filter(Boolean);
  const secretNotesText = entry.secretNotes.trim();

  const hasAnyPassportData =
    Boolean(roleText) ||
    metaParts.length > 0 ||
    appearanceRows.length > 0 ||
    aliasesList.length > 0 ||
    hasWorldCard ||
    hasRelationCard ||
    nonEmptyFacts.length > 0 ||
    entryLinks.length > 0 ||
    Boolean(secretNotesText);

  return (
    <>
      <div className="space-y-3.5">
        {/* Top block: Wide Passport */}
        <div className="flex flex-col sm:flex-row gap-4 items-stretch">
          {/* Left: 3:4 Portrait with direct upload/replace/clear/lightbox */}
          <div className="w-[156px] aspect-[3/4] shrink-0 rounded-xl overflow-hidden self-start sm:self-stretch">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              onChange={handleInputChange}
              className="hidden"
            />

            {avatarUrl ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingAvatar(true);
                }}
                onDragLeave={() => setIsDraggingAvatar(false)}
                onDrop={handleDrop}
                className={[
                  "group relative w-full h-full rounded-xl overflow-hidden border bg-[#121212] transition-colors duration-150",
                  isDraggingAvatar
                    ? "border-accent"
                    : "border-hairline hover:border-accent/50",
                ].join(" ")}
              >
                <button
                  type="button"
                  data-press="none"
                  onClick={() => setIsLightboxOpen(true)}
                  title="Открыть портрет"
                  aria-label="Открыть портрет"
                  className="portrait-trigger relative w-full h-full block active:scale-[0.98] transition-transform duration-150 cursor-pointer focus:outline-none"
                >
                  <img
                    src={avatarUrl}
                    alt={entry.name}
                    draggable={false}
                    className="w-full h-full object-cover select-none"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-center justify-center"
                  >
                    <SplitMaximizeIcon />
                  </span>
                </button>

                {/* Bottom-right quick actions on hover */}
                <div className="absolute bottom-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 z-10">
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    title="Заменить фото"
                    aria-label="Заменить фото"
                    className="w-6 h-6 rounded-md bg-canvas/90 border border-hairline text-muted hover:text-primary hover:border-accent/60 flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <Pencil className="w-3 h-3" strokeWidth={1.7} />
                  </button>
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={(e) => {
                      e.stopPropagation();
                      void onClearAvatar();
                    }}
                    title="Убрать фото"
                    aria-label="Убрать фото"
                    className="w-6 h-6 rounded-md bg-canvas/90 border border-hairline text-muted hover:text-accent hover:border-accent/60 flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-3 h-3" strokeWidth={1.7} />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-press="none"
                disabled={isUploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingAvatar(true);
                }}
                onDragLeave={() => setIsDraggingAvatar(false)}
                onDrop={handleDrop}
                className={[
                  "group w-full h-full rounded-xl border border-dashed flex flex-col items-center justify-center p-3 text-center gap-2 active:scale-[0.98] transition-[colors,transform] duration-150 cursor-pointer focus:outline-none focus-visible:border-accent disabled:opacity-60",
                  isDraggingAvatar
                    ? "border-accent bg-accent/10"
                    : "border-hairline hover:border-accent/60 bg-[#121212]/50",
                ].join(" ")}
              >
                <ImagePlus
                  className="w-6 h-6 text-muted group-hover:text-accent transition-colors duration-150"
                  strokeWidth={1.5}
                />
                <div className="space-y-0.5 leading-tight">
                  <div className="text-[12px] font-medium text-primary">
                    {isUploadingAvatar ? "Загрузка…" : "Загрузить фото"}
                  </div>
                  <div className="text-[10px] text-muted/80">PNG, JPG, WEBP</div>
                </div>
              </button>
            )}
          </div>

          {/* Right: Spacious Passport Card */}
          <div className="flex-1 min-w-0 rounded-xl border border-hairline bg-[#121212]/70 p-4 flex flex-col justify-between">
            <div>
              {/* Top identity block */}
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-primary leading-tight [overflow-wrap:anywhere]">
                  {entry.name}
                </h2>
                <span
                  className={[
                    "text-[11px] font-medium px-2 py-0.5 rounded-[5px] border shrink-0 leading-snug",
                    toneMeta.badgeClass,
                  ].join(" ")}
                >
                  {toneMeta.label}
                </span>
              </div>

              {roleText && (
                <p className="text-[13.5px] text-primary/85 mt-1 [overflow-wrap:anywhere]">
                  {roleText}
                </p>
              )}

              {metaParts.length > 0 && (
                <p className="text-[12.5px] text-muted mt-1.5 tabular-nums [overflow-wrap:anywhere]">
                  {metaParts.join(" · ")}
                </p>
              )}

              {/* Middle appearance & manners */}
              {appearanceRows.length > 0 && (
                <div className="border-t border-hairline/70 mt-3 pt-3 space-y-1.5 text-[13px] leading-snug">
                  {appearanceRows.map((row) => (
                    <div key={row.label}>
                      <span className="text-muted/80 font-medium">
                        {row.label}:{" "}
                      </span>
                      <span className="text-primary/90 [overflow-wrap:anywhere]">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom aliases */}
            {aliasesList.length > 0 && (
              <div className="pt-3 mt-3 border-t border-hairline/50 text-[11.5px] text-muted/75 italic [overflow-wrap:anywhere]">
                {aliasesList.join(", ")}
              </div>
            )}
          </div>
        </div>

        {/* Almost-empty prompt */}
        {!hasAnyPassportData && (
          <div className="rounded-xl border border-hairline bg-[#121212]/50 px-4 py-5 flex items-center justify-between gap-3">
            <p className="text-[12.5px] text-muted">
              Паспорт персонажа пока не заполнен.
            </p>
            <button
              type="button"
              onClick={onEnterEdit}
              className="h-7 px-3 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:border-accent/50 text-[12px] font-medium text-primary inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Pencil className="w-3 h-3 text-accent" strokeWidth={1.6} />
              <span>Заполнить паспорт</span>
            </button>
          </div>
        )}

        {/* Middle block: Bento Dynamics */}
        {(hasWorldCard || hasRelationCard) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {hasWorldCard && (
              <div
                className={[
                  "rounded-xl border border-hairline bg-[#121212]/70 p-4 space-y-2.5",
                  !hasRelationCard ? "md:col-span-2" : "",
                ].join(" ")}
              >
                <div className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted/70">
                  Сейчас в мире
                </div>

                <div className="space-y-2 text-[13px] leading-relaxed">
                  {locationEntry && (
                    <div className="flex items-start gap-2">
                      <MapPin
                        className="w-3.5 h-3.5 text-muted mt-[4px] shrink-0"
                        strokeWidth={1.6}
                      />
                      <div className="min-w-0">
                        <span className="text-muted/80 font-medium">
                          Локация:{" "}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectEntry(locationEntry)}
                          className="text-primary hover:text-accent transition-colors duration-150 underline decoration-hairline hover:decoration-accent/60 underline-offset-2 cursor-pointer text-left [overflow-wrap:anywhere]"
                        >
                          {locationEntry.name}
                        </button>
                      </div>
                    </div>
                  )}

                  {effectiveStatus && (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-muted/80 font-medium">
                          Статус:{" "}
                        </span>
                        <span className="text-primary/90 [overflow-wrap:anywhere]">
                          {effectiveStatus}
                        </span>
                      </div>
                      <span
                        className="text-[10.5px] px-1.5 py-0.5 rounded-[4px] border border-hairline bg-recessed text-muted/80 shrink-0 mt-0.5"
                        title={
                          isAnchoredStatus
                            ? "Закреплённый статус сохраняется между сценами"
                            : "Моментный статус устаревает после ухода из сцены"
                        }
                      >
                        {isAnchoredStatus ? "Закреплён" : "Моментный"}
                      </span>
                    </div>
                  )}

                  {currentGoalText && (
                    <div className="flex items-start gap-2">
                      <Target
                        className="w-3.5 h-3.5 text-accent/85 mt-[4px] shrink-0"
                        strokeWidth={1.6}
                      />
                      <div className="min-w-0">
                        <span className="text-muted/80 font-medium">
                          Текущая цель:{" "}
                        </span>
                        <span className="text-primary/90 [overflow-wrap:anywhere]">
                          {currentGoalText}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {hasRelationCard && (
              <div
                className={[
                  "rounded-xl border border-hairline bg-[#121212]/70 p-4 space-y-2.5",
                  !hasWorldCard ? "md:col-span-2" : "",
                ].join(" ")}
              >
                <div className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted/70">
                  Отношение и память
                </div>

                <div className="space-y-2.5">
                  {relationshipNoteText && (
                    <div className="flex items-stretch gap-2.5">
                      <span
                        aria-hidden="true"
                        className={[
                          "w-[2.5px] rounded-full shrink-0",
                          toneMeta.barClass,
                        ].join(" ")}
                      />
                      <div className="min-w-0 text-[13px] leading-relaxed">
                        <span className="text-muted/80 font-medium block text-[11px] mb-0.5">
                          Причина отношения
                        </span>
                        <p className="text-primary/90 [overflow-wrap:anywhere]">
                          {relationshipNoteText}
                        </p>
                      </div>
                    </div>
                  )}

                  {lastEncounterText && (
                    <div>
                      <span className="text-muted/80 font-medium block text-[11px] mb-0.5">
                        Последняя встреча
                      </span>
                      <p className="text-[13px] leading-relaxed text-primary/85 [overflow-wrap:anywhere]">
                        {lastEncounterText}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Bottom block: Full-width sections */}
        {nonEmptyFacts.length > 0 && (
          <div className="rounded-xl border border-hairline bg-[#121212]/70 p-4 space-y-2.5">
            <div className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted/70">
              Ключевые факты
            </div>
            <ul className="space-y-2 text-[13px] leading-relaxed text-primary/90">
              {nonEmptyFacts.map((fact, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-accent/75 shrink-0 mt-[8px]"
                  />
                  <span className="[overflow-wrap:anywhere]">{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {entryLinks.length > 0 && (
          <div className="rounded-xl border border-hairline bg-[#121212]/70 p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.09em] text-muted/70">
              <Link2 className="w-3 h-3" strokeWidth={1.7} />
              <span>Связи Кодекса ({entryLinks.length})</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {entryLinks.map((l) => {
                const otherId =
                  l.sourceId === entry.id ? l.targetId : l.sourceId;
                const other = entryById.get(otherId);
                const relLabel =
                  CODEX_RELATION_LABELS[
                    l.relationType as keyof typeof CODEX_RELATION_LABELS
                  ] ?? l.relationType;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => other && onSelectEntry(other)}
                    disabled={!other}
                    className="px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:border-accent/50 text-left inline-flex items-center gap-2 text-[12px] transition-colors duration-150 cursor-pointer disabled:opacity-50"
                  >
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded-[4px] border border-hairline bg-recessed text-muted shrink-0">
                      {relLabel}
                    </span>
                    <span className="font-medium text-primary hover:text-accent">
                      {other?.name ?? otherId}
                    </span>
                    {l.note && (
                      <span className="text-muted [overflow-wrap:anywhere]">
                        · {l.note}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {secretNotesText && (
          <div className="rounded-xl border border-accent/35 bg-[#121212]/70 p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.09em] text-accent">
              <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Скрытый мотив · За ширмой</span>
            </div>
            <SecretField
              readOnly
              value={entry.secretNotes}
              resetKey={`${entry.id}:passport`}
            />
          </div>
        )}
      </div>

      {/* Lightbox Portal */}
      {createPortal(
        <AnimatePresence>
          {isLightboxOpen && avatarUrl && (
            <motion.div
              key="npc-avatar-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label={`Портрет: ${entry.name}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={FADE_CRISP}
              onClick={() => setIsLightboxOpen(false)}
              className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-6"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsLightboxOpen(false);
                }}
                aria-label="Закрыть изображение"
                className="fixed top-4 right-4 w-9 h-9 rounded-md bg-elevated/90 border border-hairline text-muted hover:text-primary hover:border-accent/50 flex items-center justify-center transition-colors duration-150 cursor-pointer z-10"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>

              <motion.img
                src={avatarUrl}
                alt={entry.name}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={SPRING_POP}
                className="max-w-[90vw] max-h-[90vh] w-auto h-auto object-contain rounded-lg border border-hairline select-none"
              />
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
