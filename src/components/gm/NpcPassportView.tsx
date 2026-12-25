import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { useChat } from "../../context/ChatContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { readAvatarFile, type PreparedAvatarFile } from "../../lib/avatarUpload";
import { ACCEPT_AVATAR_IMAGE } from "../../lib/fileAccept";
import { CODEX_RELATION_LABELS } from "../../lib/codexLabels";
import { applyMessageMacros } from "../../lib/macros";
import { getToneMeta } from "../../lib/relationshipTones";
import {
  formatEffectiveNpcStatus,
  type CodexEntry,
  type CodexLink,
  type NpcDynamicState,
  type NpcStaticTraits,
} from "../../types";
import {
  ImageLightbox,
  AnchorIcon,
  CloseIcon,
  EditIcon,
  HourglassIcon,
  ImagePlusIcon,
  LinkIcon,
  MapPinIcon,
  SecretField,
  ShieldAlertIcon,
  SplitMaximizeIcon,
  TargetIcon,
} from "../ui";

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
  onToggleStatusPersistence: () => Promise<void>;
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
  onToggleStatusPersistence,
  onError,
}: NpcPassportViewProps) {
  const { activePersonaName } = useChat();
  const displayUserName = activePersonaName;
  const resolveMacro = (text: string) =>
    applyMessageMacros(text, entry.name, displayUserName);

  const avatarUrl = useAvatarUrl(entry.avatarPath);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isTogglingPersistence, setIsTogglingPersistence] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  useEffect(() => {
    setIsLightboxOpen(false);
  }, [entry.id]);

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

  const handleTogglePersistence = async () => {
    if (isTogglingPersistence) return;
    setIsTogglingPersistence(true);
    try {
      await onToggleStatusPersistence();
    } finally {
      setIsTogglingPersistence(false);
    }
  };

  const toneMeta = getToneMeta(
    npcDynamic.relationshipTone,
    npcDynamic.relationshipLabel
      ? resolveMacro(npcDynamic.relationshipLabel)
      : npcDynamic.relationshipLabel
  );

  const roleText = resolveMacro((npcStatic.role ?? "").trim());
  const passportParams = [
    { label: "Пол", value: resolveMacro((npcStatic.gender ?? "").trim()) },
    { label: "Возраст", value: resolveMacro((npcStatic.age ?? "").trim()) },
    { label: "Рост", value: resolveMacro((npcStatic.height ?? "").trim()) },
  ].filter((item) => item.value.length > 0);

  const physicalTraits = [
    { label: "Телосложение", value: resolveMacro((npcStatic.build ?? "").trim()) },
    { label: "Волосы", value: resolveMacro((npcStatic.hair ?? "").trim()) },
    { label: "Глаза", value: resolveMacro((npcStatic.eyes ?? "").trim()) },
  ].filter((row) => row.value.length > 0);

  const detailTraits = [
    {
      label: "Особые приметы",
      value: resolveMacro((npcStatic.distinctiveFeatures ?? "").trim()),
    },
    {
      label: "Речь и манеры",
      value: resolveMacro((npcStatic.voiceAndManner ?? "").trim()),
    },
  ].filter((row) => row.value.length > 0);

  const hasLongPhysicalTrait = physicalTraits.some((t) => t.value.length > 48);
  const hasAppearanceSection =
    physicalTraits.length > 0 || detailTraits.length > 0;

  const aliasesList = entry.aliases
    .map((a) => resolveMacro(a.trim()))
    .filter(Boolean);
  const mrzName =
    entry.name
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "<") || "UNKNOWN";
  const mrzLine = `ID<NPC<<${mrzName}${"<".repeat(64)}`;
  const shortDocCode = entry.id
    ? `${entry.id.slice(0, 4).replace(/[-_]+$/, "").toUpperCase()}-${entry.id.slice(-2).toUpperCase()}`
    : "NEW";

  const locationEntry = npcDynamic.currentLocationId
    ? entryById.get(npcDynamic.currentLocationId)
    : undefined;
  const rawStatus = (npcDynamic.status ?? "").trim();
  const effectiveStatus = rawStatus
    ? resolveMacro(formatEffectiveNpcStatus(npcDynamic))
    : "";
  const isAnchoredStatus = npcDynamic.statusPersistence === "anchored";
  const currentGoalText = resolveMacro((npcDynamic.currentGoal ?? "").trim());

  const hasWorldCard = Boolean(
    locationEntry || effectiveStatus || currentGoalText
  );

  const relationshipNoteText = resolveMacro(
    (npcDynamic.relationshipNote ?? "").trim()
  );
  const lastEncounterText = resolveMacro(
    (npcDynamic.lastEncounterSummary ?? "").trim()
  );
  const hasRelationCard = Boolean(relationshipNoteText || lastEncounterText);

  const nonEmptyFacts = npcStatic.facts
    .map((f) => resolveMacro(f.trim()))
    .filter(Boolean);
  const secretNotesText = resolveMacro(entry.secretNotes.trim());

  const hasAnyPassportData =
    Boolean(roleText) ||
    passportParams.length > 0 ||
    hasAppearanceSection ||
    aliasesList.length > 0 ||
    hasWorldCard ||
    hasRelationCard ||
    nonEmptyFacts.length > 0 ||
    entryLinks.length > 0 ||
    Boolean(secretNotesText);

  return (
    <>
      <div className="space-y-3.5">
        {/* Top block: Unified Passport ID Sheet */}
        <div className="@container rounded-[var(--radius-lg)] border border-hairline bg-surface overflow-hidden">
          {/* 1. Thin document header */}
          <div className="px-4 py-2 border-b border-hairline/70 bg-elevated flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-secondary">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-accent/70 shrink-0"
              />
              <span>FATUM // ID · NPC</span>
            </div>
            <span className="font-mono text-[11px] tracking-[0.12em] text-secondary tabular-nums">
              № {shortDocCode}
            </span>
          </div>

          {/* 2. Upper half — ID section (Rigid 3:4 Portrait + Form) */}
          <div className="p-4 flex flex-col @[460px]:flex-row items-start gap-4">
            <div className="w-[132px] aspect-[3/4] shrink-0 self-start rounded-lg overflow-hidden">
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_AVATAR_IMAGE}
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
                    "group relative w-full h-full rounded-lg overflow-hidden border bg-recessed transition-colors duration-150",
                    isDraggingAvatar
                      ? "border-accent"
                      : "border-hairline hover:border-accent/50",
                  ].join(" ")}
                >
                  <button
                    type="button"
                    data-press="card"
                    onClick={() => setIsLightboxOpen(true)}
                    title="Открыть портрет"
                    aria-label="Открыть портрет"
                    className="portrait-trigger relative w-full h-full block cursor-pointer"
                  >
                    <img
                      src={avatarUrl}
                      alt={entry.name}
                      draggable={false}
                      className="w-full h-full object-cover select-none"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 bg-black/45 opacity-0 can-hover:group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-center justify-center"
                    >
                      <SplitMaximizeIcon className="text-white overflow-visible" />
                    </span>
                  </button>

                  {/* Bottom-right quick actions on hover (always visible on touch devices) */}
                  <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 touch-ui:opacity-100 transition-opacity duration-150 z-10">
                    <button
                      type="button"
                      disabled={isUploadingAvatar}
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      title="Заменить фото"
                      aria-label="Заменить фото"
                      className="w-7 h-7 rounded-md bg-canvas/90 border border-hairline text-secondary hover:text-primary hover:border-accent/60 flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      <EditIcon className="w-3 h-3" strokeWidth={1.6} />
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
                      className="w-7 h-7 rounded-md bg-canvas/90 border border-hairline text-secondary hover:text-danger hover:border-danger/50 flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      <CloseIcon className="w-3 h-3" strokeWidth={1.6} />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-press="card"
                  disabled={isUploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingAvatar(true);
                  }}
                  onDragLeave={() => setIsDraggingAvatar(false)}
                  onDrop={handleDrop}
                  className={[
                    "group w-full h-full rounded-lg border border-dashed flex flex-col items-center justify-center p-2.5 text-center gap-2 transition-[color,background-color,border-color,transform] duration-150 cursor-pointer disabled:opacity-60",
                    isDraggingAvatar
                      ? "border-accent bg-accent-subtle"
                      : "border-hairline hover:border-accent/60 bg-surface",
                  ].join(" ")}
                >
                  <ImagePlusIcon
                    className="w-6 h-6 text-secondary group-hover:text-accent transition-colors duration-150"
                    strokeWidth={1.8}
                  />
                  <div className="space-y-0.5 leading-tight">
                    <div className="text-[12px] font-medium text-primary">
                      {isUploadingAvatar ? "Загрузка…" : "Загрузить фото"}
                    </div>
                    <div className="text-[11px] text-secondary">PNG, JPG, WEBP</div>
                  </div>
                </button>
              )}
            </div>

            {/* Right: Passport Form Fields */}
            <div className="flex-1 min-w-0 w-full flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-primary leading-tight [overflow-wrap:anywhere]">
                  {entry.name}
                </h2>
                <span
                  className={[
                    "text-[11px] font-medium px-2 py-0.5 rounded-[var(--radius-xs)] border shrink-0 leading-snug",
                    toneMeta.badgeClass,
                  ].join(" ")}
                >
                  {toneMeta.label}
                </span>
              </div>

              {roleText && (
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-secondary">
                    Роль / статус
                  </div>
                  <div className="text-[13px] text-primary/90 leading-snug mt-0.5 [overflow-wrap:anywhere]">
                    {roleText}
                  </div>
                </div>
              )}

              {passportParams.length > 0 && (
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {passportParams.map((param) => (
                    <div key={param.label} className="min-w-0">
                      <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-secondary">
                        {param.label}
                      </div>
                      <div className="text-[13px] font-medium text-primary/90 tabular-nums mt-0.5 [overflow-wrap:anywhere]">
                        {param.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {aliasesList.length > 0 && (
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-secondary">
                    Известен как
                  </div>
                  <div className="text-[12px] text-secondary italic mt-0.5 [overflow-wrap:anywhere]">
                    {aliasesList.join(", ")}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. Decorative MRZ strip */}
          <div
            aria-hidden="true"
            className="px-4 pb-2.5 font-mono text-[11px] tracking-[0.22em] text-secondary/35 select-none overflow-hidden whitespace-nowrap"
          >
            {mrzLine}
          </div>

          {/* 4. Lower half — Full-width Appearance & Manners */}
          {hasAppearanceSection && (
            <div className="border-t border-dashed border-hairline/80 px-4 py-3.5">
              {physicalTraits.length > 0 && (
                <div
                  className={
                    hasLongPhysicalTrait
                      ? "space-y-2.5"
                      : "grid grid-cols-1 sm:grid-cols-3 gap-3"
                  }
                >
                  {physicalTraits.map((item) => (
                    <div key={item.label} className="min-w-0">
                      <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-secondary">
                        {item.label}
                      </div>
                      <div className="text-[13px] text-primary/90 leading-snug mt-0.5 [overflow-wrap:anywhere]">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {detailTraits.length > 0 && (
                <div
                  className={
                    physicalTraits.length > 0
                      ? "space-y-2.5 mt-3"
                      : "space-y-2.5"
                  }
                >
                  {detailTraits.map((item) => (
                    <div key={item.label} className="min-w-0">
                      <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-secondary">
                        {item.label}
                      </div>
                      <div className="text-[13px] text-primary/90 leading-relaxed mt-0.5 [overflow-wrap:anywhere]">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Almost-empty prompt */}
        {!hasAnyPassportData && (
          <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface px-4 py-5 flex items-center justify-between gap-3">
            <p className="text-[12.5px] text-secondary">
              Паспорт персонажа пока не заполнен.
            </p>
            <button
              type="button"
              onClick={onEnterEdit}
              className="h-7 px-3 rounded-[var(--radius-sm)] border border-hairline bg-elevated hover:border-accent/50 text-[12px] font-medium text-primary inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <EditIcon className="w-3 h-3 text-accent" strokeWidth={1.6} />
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
                  "rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 space-y-2.5",
                  !hasRelationCard ? "md:col-span-2" : "",
                ].join(" ")}
              >
                <div className="text-[11px] font-medium uppercase tracking-[0.09em] text-secondary">
                  Сейчас в мире
                </div>

                <div className="space-y-2 text-[13px] leading-relaxed">
                  {locationEntry && (
                    <div className="flex items-start gap-2.5">
                      <MapPinIcon
                        className="w-3.5 h-3.5 text-secondary mt-[3px] shrink-0"
                        strokeWidth={1.6}
                      />
                      <div className="min-w-0">
                        <span className="text-secondary font-medium">
                          Локация:{" "}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectEntry(locationEntry)}
                          className="text-primary hover:text-accent transition-colors duration-150 underline decoration-hairline hover:decoration-accent/60 underline-offset-2 hit-area cursor-pointer text-left [overflow-wrap:anywhere]"
                        >
                          {locationEntry.name}
                        </button>
                      </div>
                    </div>
                  )}

                  {effectiveStatus && (
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        disabled={isTogglingPersistence}
                        onClick={() => void handleTogglePersistence()}
                        title={
                          isAnchoredStatus
                            ? "Постоянный статус — сохраняется за кадром. Кликните, чтобы сделать моментным"
                            : "Моментный статус — сбросится при выходе из сцены. Кликните, чтобы сделать постоянным"
                        }
                        aria-label={
                          isAnchoredStatus
                            ? "Постоянный статус — переключить на моментный"
                            : "Моментный статус — переключить на постоянный"
                        }
                        className={[
                          "hit-area w-3.5 h-3.5 mt-[3px] shrink-0 inline-flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-50",
                          isAnchoredStatus
                            ? "text-accent hover:text-accent-hover"
                            : "text-secondary hover:text-accent",
                        ].join(" ")}
                      >
                        {isAnchoredStatus ? (
                          <AnchorIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                        ) : (
                          <HourglassIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <span className="text-secondary font-medium">
                          Статус:{" "}
                        </span>
                        <span className="text-primary/90 [overflow-wrap:anywhere]">
                          {effectiveStatus}
                        </span>
                      </div>
                    </div>
                  )}

                  {currentGoalText && (
                    <div className="flex items-start gap-2.5">
                      <TargetIcon
                        className="w-3.5 h-3.5 text-accent mt-[3px] shrink-0"
                        strokeWidth={1.6}
                      />
                      <div className="min-w-0">
                        <span className="text-secondary font-medium">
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
                  "rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 space-y-2.5",
                  !hasWorldCard ? "md:col-span-2" : "",
                ].join(" ")}
              >
                <div className="text-[11px] font-medium uppercase tracking-[0.09em] text-secondary">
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
                        <span className="text-secondary font-medium block text-[11px] mb-0.5">
                          Примечание об отношении
                        </span>
                        <p className="text-primary/90 [overflow-wrap:anywhere]">
                          {relationshipNoteText}
                        </p>
                      </div>
                    </div>
                  )}

                  {lastEncounterText && (
                    <div>
                      <span className="text-secondary font-medium block text-[11px] mb-0.5">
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
          <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 space-y-2.5">
            <div className="text-[11px] font-medium uppercase tracking-[0.09em] text-secondary">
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
          <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.09em] text-secondary">
              <LinkIcon className="w-3 h-3" strokeWidth={1.6} />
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
                    <span className="text-[11px] px-1.5 py-0.5 rounded-[var(--radius-xs)] border border-hairline bg-recessed text-secondary shrink-0">
                      {relLabel}
                    </span>
                    <span className="font-medium text-primary hover:text-accent">
                      {other?.name ?? otherId}
                    </span>
                    {l.note && (
                      <span className="text-secondary [overflow-wrap:anywhere]">
                        · {resolveMacro(l.note)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {secretNotesText && (
          <div className="rounded-[var(--radius-lg)] border border-accent/35 bg-surface p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.09em] text-accent">
              <ShieldAlertIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Скрытый мотив · За ширмой</span>
            </div>
            <SecretField
              readOnly
              value={secretNotesText}
              resetKey={`${entry.id}:passport`}
            />
          </div>
        )}
      </div>

      <ImageLightbox
        isOpen={isLightboxOpen}
        src={avatarUrl}
        alt={entry.name}
        onClose={() => setIsLightboxOpen(false)}
      />
    </>
  );
}
