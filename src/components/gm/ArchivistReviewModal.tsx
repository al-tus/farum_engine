import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useChat } from "../../context/ChatContext";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { useMobileLayerEscape } from "../../hooks/useMobileLayerEscape";
import { useBackHandler } from "../../lib/backHandler";
import {
  formatStatusPersistenceLabel,
  getCodexEntryTypeLabel,
  getCodexFieldLabel,
  getCodexRelationLabel,
} from "../../lib/codexLabels";
import { FADE_CRISP, SPRING_POP } from "../../lib/motion";
import { getToneMeta } from "../../lib/relationshipTones";
import type {
  ArchivistPatchPayload,
  ArchivistPatchRecord,
  WorldStatePatch,
} from "../../types";
import {
  AdventureIcon,
  AiGenerateIcon,
  ArchiveIcon,
  CheckIcon,
  Checkbox,
  CloseIcon,
  JournalIcon,
  LinkIcon,
  MapPinIcon,
  MessageTextIcon,
  SecretField,
  SegmentedControl,
  ShieldAlertIcon,
  TextArea,
  UserPlusIcon,
} from "../ui";

interface ArchivistReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TraitDisplayRow {
  key: string;
  label: string;
  value: string;
  badgeClass?: string;
}

function extractHiddenMotivesValue(
  explicit?: string | null,
  obj?: Record<string, unknown> | null
): string {
  const parts: string[] = [];
  if (explicit?.trim()) parts.push(explicit.trim());
  if (obj) {
    for (const k of ["hiddenMotives", "hidden_motives", "secrets", "secretNotes"]) {
      const val = obj[k];
      if (typeof val === "string" && val.trim()) {
        parts.push(val.trim());
      }
    }
  }
  return parts.join("\n").trim();
}

function formatTraitRows(
  obj: Record<string, unknown> | null | undefined
): TraitDisplayRow[] {
  if (!obj) return [];
  const rows: TraitDisplayRow[] = [];
  const rawTone =
    typeof obj.relationshipTone === "string" ? obj.relationshipTone : null;
  const rawCustomLabel =
    typeof obj.relationshipLabel === "string" ? obj.relationshipLabel : null;

  for (const [key, val] of Object.entries(obj)) {
    if (
      val === null ||
      val === undefined ||
      key === "hiddenMotives" ||
      key === "hidden_motives" ||
      key === "secrets" ||
      key === "secretNotes" ||
      key === "currentLocationId" ||
      key === "statusStale"
    ) {
      continue;
    }

    if (key === "statusPersistence" && typeof val === "string" && val.trim()) {
      rows.push({
        key,
        label: getCodexFieldLabel(key),
        value: formatStatusPersistenceLabel(val),
      });
      continue;
    }

    if (key === "relationshipTone" && typeof val === "string" && val.trim()) {
      const toneMeta = getToneMeta(val, rawCustomLabel);
      rows.push({
        key,
        label: getCodexFieldLabel(key),
        value: toneMeta.label,
        badgeClass: toneMeta.badgeClass,
      });
      continue;
    }

    if (key === "relationshipLabel" && rawTone) {
      // Already folded into relationshipTone badge
      continue;
    }

    if (Array.isArray(val)) {
      const items = val.map(String).map((s) => s.trim()).filter(Boolean);
      if (items.length > 0) {
        rows.push({
          key,
          label: getCodexFieldLabel(key),
          value: items.join("; "),
        });
      }
    } else if (typeof val === "string" && val.trim()) {
      rows.push({
        key,
        label: getCodexFieldLabel(key),
        value: val.trim(),
      });
    } else if (typeof val !== "object") {
      rows.push({
        key,
        label: getCodexFieldLabel(key),
        value: String(val),
      });
    }
  }
  return rows;
}

function MobileCheckbox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={[
        "w-[22px] h-[22px] rounded-[7px] border-[1.5px] flex items-center justify-center shrink-0 transition-colors",
        checked
          ? "bg-accent border-accent text-on-accent"
          : "bg-canvas border-[var(--control-border-off-hover)] text-transparent",
      ].join(" ")}
    >
      <CheckIcon className="w-3.5 h-3.5" strokeWidth={3} />
    </span>
  );
}

export function ArchivistReviewModal({
  isOpen,
  onClose,
}: ArchivistReviewModalProps) {
  const {
    pendingPatches,
    codexEntries,
    applyArchivistPatchAction,
    rejectArchivistPatchAction,
  } = useChat();
  const isCompact = useCompactLayout();

  const [activePatchId, setActivePatchId] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Curated selection state for active patch
  const [includeSummary, setIncludeSummary] = useState(true);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [includeScratchpad, setIncludeScratchpad] = useState(true);
  const [wsChecks, setWsChecks] = useState<{
    location: boolean;
    timeOfDay: boolean;
    dateLabel: boolean;
    protagonistStatus: boolean;
    addInv: Record<number, boolean>;
    removeInv: Record<number, boolean>;
    addQuests: Record<number, boolean>;
    removeQuests: Record<number, boolean>;
  }>({
    location: true,
    timeOfDay: true,
    dateLabel: true,
    protagonistStatus: true,
    addInv: {},
    removeInv: {},
    addQuests: {},
    removeQuests: {},
  });
  const [newEntryChecks, setNewEntryChecks] = useState<Record<number, boolean>>(
    {}
  );
  const [updateChecks, setUpdateChecks] = useState<Record<number, boolean>>({});
  const [linkChecks, setLinkChecks] = useState<Record<number, boolean>>({});
  const [encounterChecks, setEncounterChecks] = useState<
    Record<number, boolean>
  >({});

  const activePatch: ArchivistPatchRecord | null = useMemo(() => {
    if (pendingPatches.length === 0) return null;
    if (activePatchId) {
      const found = pendingPatches.find((p) => p.id === activePatchId);
      if (found) return found;
    }
    return pendingPatches[0];
  }, [pendingPatches, activePatchId]);

  // Claims the top mobile layer so sheets underneath ignore this Escape.
  useMobileLayerEscape(isOpen, () => {});

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!activePatch) return;
    const p = activePatch.patch;
    setIncludeSummary(Boolean(p.sceneSummary?.trim()));
    setSummaryDraft(p.sceneSummary ?? "");
    setIncludeScratchpad(Boolean(p.gmScratchpadAppend?.trim()));

    const ws = p.worldStatePatch;
    const mapAllTrue = (len: number) => {
      const rec: Record<number, boolean> = {};
      for (let i = 0; i < len; i += 1) rec[i] = true;
      return rec;
    };

    setWsChecks({
      location: Boolean(ws?.currentLocationName?.trim()),
      timeOfDay: Boolean(ws?.timeOfDay?.trim()),
      dateLabel: Boolean(ws?.dateLabel?.trim()),
      protagonistStatus: Boolean(ws?.protagonistStatus?.trim()),
      addInv: mapAllTrue(ws?.addInventory.length ?? 0),
      removeInv: mapAllTrue(ws?.removeInventory.length ?? 0),
      addQuests: mapAllTrue(ws?.addQuests.length ?? 0),
      removeQuests: mapAllTrue(ws?.removeQuests.length ?? 0),
    });

    setNewEntryChecks(mapAllTrue(p.newEntries.length));
    setUpdateChecks(mapAllTrue(p.entryUpdates.length));
    setLinkChecks(mapAllTrue(p.newLinks.length));
    setEncounterChecks(mapAllTrue(p.newEncounters.length));
    setConfirmReject(false);
    setActionError(null);
  }, [activePatch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) {
      setConfirmReject(false);
      setActionError(null);
    }
  }, [isOpen]);

  const entryById = useMemo(
    () => new Map(codexEntries.map((e) => [e.id, e])),
    [codexEntries]
  );

  const nameByRef = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of codexEntries) {
      map.set(e.id, e.name);
    }
    if (activePatch) {
      for (const n of activePatch.patch.newEntries) {
        if (n.tempId) map.set(n.tempId, n.name);
      }
    }
    return map;
  }, [codexEntries, activePatch]);

  useBackHandler(isOpen, onClose, 80);
  useDialogFocusTrap(isOpen, dialogRef);

  const totalSelectableCount = (() => {
    if (!activePatch) return 0;
    const p = activePatch.patch;
    let count = 0;
    if (p.sceneSummary?.trim()) count += 1;
    if (p.gmScratchpadAppend?.trim()) count += 1;
    const ws = p.worldStatePatch;
    if (ws) {
      if (ws.currentLocationName?.trim()) count += 1;
      if (ws.timeOfDay?.trim()) count += 1;
      if (ws.dateLabel?.trim()) count += 1;
      if (ws.protagonistStatus?.trim()) count += 1;
      count += ws.addInventory.length;
      count += ws.removeInventory.length;
      count += ws.addQuests.length;
      count += ws.removeQuests.length;
    }
    count += p.newEntries.length;
    count += p.entryUpdates.length;
    count += p.newLinks.length;
    count += p.newEncounters.length;
    return count;
  })();

  const handleToggleAll = (selectAll: boolean) => {
    if (!activePatch) return;
    const p = activePatch.patch;
    setIncludeSummary(selectAll && Boolean(p.sceneSummary?.trim()));
    setIncludeScratchpad(selectAll && Boolean(p.gmScratchpadAppend?.trim()));
    const ws = p.worldStatePatch;
    const mapBool = (len: number) => {
      const rec: Record<number, boolean> = {};
      for (let i = 0; i < len; i += 1) rec[i] = selectAll;
      return rec;
    };
    setWsChecks({
      location: selectAll && Boolean(ws?.currentLocationName?.trim()),
      timeOfDay: selectAll && Boolean(ws?.timeOfDay?.trim()),
      dateLabel: selectAll && Boolean(ws?.dateLabel?.trim()),
      protagonistStatus: selectAll && Boolean(ws?.protagonistStatus?.trim()),
      addInv: mapBool(ws?.addInventory.length ?? 0),
      removeInv: mapBool(ws?.removeInventory.length ?? 0),
      addQuests: mapBool(ws?.addQuests.length ?? 0),
      removeQuests: mapBool(ws?.removeQuests.length ?? 0),
    });
    setNewEntryChecks(mapBool(p.newEntries.length));
    setUpdateChecks(mapBool(p.entryUpdates.length));
    setLinkChecks(mapBool(p.newLinks.length));
    setEncounterChecks(mapBool(p.newEncounters.length));
  };

  const selectedCount = (() => {
    if (!activePatch) return 0;
    const p = activePatch.patch;
    let count = 0;
    if (includeSummary && summaryDraft.trim()) count += 1;
    if (includeScratchpad && p.gmScratchpadAppend?.trim()) count += 1;
    const ws = p.worldStatePatch;
    if (ws) {
      if (ws.currentLocationName?.trim() && wsChecks.location) count += 1;
      if (ws.timeOfDay?.trim() && wsChecks.timeOfDay) count += 1;
      if (ws.dateLabel?.trim() && wsChecks.dateLabel) count += 1;
      if (ws.protagonistStatus?.trim() && wsChecks.protagonistStatus) count += 1;
      count += ws.addInventory.filter((_, i) => wsChecks.addInv[i]).length;
      count += ws.removeInventory.filter((_, i) => wsChecks.removeInv[i]).length;
      count += ws.addQuests.filter((_, i) => wsChecks.addQuests[i]).length;
      count += ws.removeQuests.filter((_, i) => wsChecks.removeQuests[i]).length;
    }
    count += p.newEntries.filter((_, i) => newEntryChecks[i]).length;
    count += p.entryUpdates.filter((_, i) => updateChecks[i]).length;
    count += p.newLinks.filter((_, i) => linkChecks[i]).length;
    count += p.newEncounters.filter((_, i) => encounterChecks[i]).length;
    return count;
  })();

  const handleApply = async () => {
    if (!activePatch) return;
    const p = activePatch.patch;

    const ws = p.worldStatePatch;
    const curatedWs: WorldStatePatch | null = ws
      ? {
          currentLocationName: wsChecks.location ? ws.currentLocationName : null,
          timeOfDay: wsChecks.timeOfDay ? ws.timeOfDay : null,
          dateLabel: wsChecks.dateLabel ? ws.dateLabel : null,
          protagonistStatus: wsChecks.protagonistStatus
            ? ws.protagonistStatus
            : null,
          addInventory: ws.addInventory.filter((_, i) => wsChecks.addInv[i]),
          removeInventory: ws.removeInventory.filter(
            (_, i) => wsChecks.removeInv[i]
          ),
          addQuests: ws.addQuests.filter((_, i) => wsChecks.addQuests[i]),
          removeQuests: ws.removeQuests.filter((_, i) => wsChecks.removeQuests[i]),
        }
      : null;

    const hasWsChanges =
      curatedWs &&
      (Boolean(curatedWs.currentLocationName?.trim()) ||
        Boolean(curatedWs.timeOfDay?.trim()) ||
        Boolean(curatedWs.dateLabel?.trim()) ||
        Boolean(curatedWs.protagonistStatus?.trim()) ||
        curatedWs.addInventory.length > 0 ||
        curatedWs.removeInventory.length > 0 ||
        curatedWs.addQuests.length > 0 ||
        curatedWs.removeQuests.length > 0);

    const curatedPayload: ArchivistPatchPayload = {
      sceneSummary:
        includeSummary && summaryDraft.trim() ? summaryDraft.trim() : null,
      gmScratchpadAppend:
        includeScratchpad && p.gmScratchpadAppend?.trim()
          ? p.gmScratchpadAppend.trim()
          : null,
      worldStatePatch: hasWsChanges ? curatedWs : null,
      newEntries: p.newEntries.filter((_, i) => newEntryChecks[i]),
      entryUpdates: p.entryUpdates.filter((_, i) => updateChecks[i]),
      newLinks: p.newLinks.filter((_, i) => linkChecks[i]),
      newEncounters: p.newEncounters.filter((_, i) => encounterChecks[i]),
    };

    setIsApplying(true);
    setActionError(null);
    try {
      await applyArchivistPatchAction(activePatch.id, curatedPayload);
      if (pendingPatches.length <= 1) {
        onClose();
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Не удалось применить патч"
      );
    } finally {
      setIsApplying(false);
    }
  };

  const handleReject = async () => {
    if (!activePatch || isRejecting || isApplying) return;
    setIsRejecting(true);
    setActionError(null);
    try {
      await rejectArchivistPatchAction(activePatch.id);
      setConfirmReject(false);
      if (pendingPatches.length <= 1) {
        onClose();
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Не удалось отклонить патч"
      );
    } finally {
      setIsRejecting(false);
    }
  };

  const p = activePatch?.patch;
  const ws = p?.worldStatePatch;

  // Native Mobile Archivist Review (Screen 7 in fatum-codex-archivist-new-7.html)
  if (isCompact) {
    const hasWsBlock = Boolean(
      ws &&
        (ws.currentLocationName?.trim() ||
          ws.timeOfDay?.trim() ||
          ws.dateLabel?.trim() ||
          ws.protagonistStatus?.trim() ||
          ws.addInventory.length > 0 ||
          ws.removeInventory.length > 0 ||
          ws.addQuests.length > 0 ||
          ws.removeQuests.length > 0)
    );
    const totalLinksAndEncounters =
      (p?.newLinks.length ?? 0) + (p?.newEncounters.length ?? 0);

    return (
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Предложения Архивариуса"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FADE_CRISP}
            className="fixed inset-0 z-[75] w-full h-full bg-canvas text-primary flex flex-col overflow-hidden"
          >
        {/* Header */}
        <header className="h-[calc(56px+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] px-4 border-b border-hairline flex items-center justify-between gap-2 shrink-0 bg-canvas">
          <div className="flex items-center gap-2.5 min-w-0">
            <ArchiveIcon
              className="w-[18px] h-[18px] text-accent shrink-0"
              strokeWidth={2}
            />
            <span className="text-[16px] font-bold text-primary truncate">
              Предложения Архивариуса
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно проверки"
            className="w-9 h-9 rounded-[10px] bg-elevated text-secondary active:text-primary flex items-center justify-center shrink-0 cursor-pointer"
          >
            <CloseIcon className="w-[18px] h-[18px]" strokeWidth={2} />
          </button>
        </header>

        {/* Multi-patch switcher bar */}
        {pendingPatches.length > 1 && (
          <div className="px-4 py-2 border-b border-hairline flex items-center gap-1.5 overflow-x-auto shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {pendingPatches.map((rec, idx) => {
              const isTabActive = rec.id === activePatch?.id;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setActivePatchId(rec.id)}
                  className={[
                    "h-8 px-3 rounded-full border text-[12px] font-mono font-semibold shrink-0 cursor-pointer",
                    isTabActive
                      ? "bg-accent-surface border-accent/45 text-accent"
                      : "bg-surface border-hairline text-secondary",
                  ].join(" ")}
                >
                  Патч #{idx + 1}
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3.5 pb-6 flex flex-col gap-4">
          {!activePatch || !p ? (
            <div className="py-12 text-center text-[14px] text-secondary">
              Ожидающих проверки патчей нет.
            </div>
          ) : (
            <>
              {/* Scene Summary */}
              {p.sceneSummary && (
                <section className="rounded-[20px] bg-surface border border-hairline p-3.5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setIncludeSummary((v) => !v)}
                    className="w-full flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <MobileCheckbox checked={includeSummary} />
                    <span className="text-[13px] font-semibold text-secondary">
                      Сводка сцены
                    </span>
                  </button>
                  <textarea
                    rows={3}
                    value={summaryDraft}
                    disabled={!includeSummary}
                    onChange={(e) => setSummaryDraft(e.target.value)}
                    className="w-full rounded-[14px] bg-canvas border border-hairline focus:border-accent px-3 py-2.5 text-[16px] leading-[1.45] text-primary disabled:opacity-45 resize-y"
                  />
                </section>
              )}

              {/* GM Scratchpad Append */}
              {p.gmScratchpadAppend?.trim() && (
                <section className="rounded-[20px] bg-surface border border-accent/40 p-3.5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setIncludeScratchpad((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <MobileCheckbox checked={includeScratchpad} />
                      <ShieldAlertIcon
                        className="w-4 h-4 text-accent shrink-0"
                        strokeWidth={1.8}
                      />
                      <span className="text-[13px] font-semibold text-accent truncate">
                        Заметка в Ширму ГМа
                      </span>
                    </span>
                    <span className="text-[11px] text-secondary shrink-0">
                      Вслепую
                    </span>
                  </button>
                  <p className="text-[11.5px] text-secondary leading-snug">
                    Можно применить вслепую — заметка попадёт в Ширму без
                    раскрытия спойлера.
                  </p>
                  <SecretField
                    readOnly
                    value={p.gmScratchpadAppend}
                    resetKey={`${activePatch.id}:${isOpen}:mob-scratchpad`}
                  />
                </section>
              )}

              {/* World State HUD Changes */}
              {hasWsBlock && ws && (
                <section className="rounded-[20px] bg-surface border border-hairline p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-secondary">
                    <AdventureIcon
                      className="w-3.5 h-3.5 text-accent"
                      strokeWidth={2}
                    />
                    <span>Состояние мира</span>
                  </div>

                  <div className="space-y-2">
                    {ws.currentLocationName?.trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            location: !prev.location,
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox checked={wsChecks.location} />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-secondary">Локация: </span>
                          <span className="text-primary font-medium">
                            {ws.currentLocationName}
                          </span>
                        </div>
                      </button>
                    )}

                    {ws.dateLabel?.trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            dateLabel: !prev.dateLabel,
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox checked={wsChecks.dateLabel} />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-secondary">Дата: </span>
                          <span className="text-primary font-medium">
                            {ws.dateLabel}
                          </span>
                        </div>
                      </button>
                    )}

                    {ws.timeOfDay?.trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            timeOfDay: !prev.timeOfDay,
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox checked={wsChecks.timeOfDay} />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-secondary">Время суток: </span>
                          <span className="text-primary font-medium">
                            {ws.timeOfDay}
                          </span>
                        </div>
                      </button>
                    )}

                    {ws.protagonistStatus?.trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            protagonistStatus: !prev.protagonistStatus,
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox checked={wsChecks.protagonistStatus} />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-secondary">
                            Состояние героя:{" "}
                          </span>
                          <span className="text-primary font-medium">
                            {ws.protagonistStatus}
                          </span>
                        </div>
                      </button>
                    )}

                    {ws.addInventory.map((item, idx) => (
                      <button
                        key={`mob-add-inv-${idx}`}
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            addInv: { ...prev.addInv, [idx]: !prev.addInv[idx] },
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox checked={Boolean(wsChecks.addInv[idx])} />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-success font-medium">
                            + Инвентарь:{" "}
                          </span>
                          <span className="text-primary">{item}</span>
                        </div>
                      </button>
                    ))}

                    {ws.removeInventory.map((item, idx) => (
                      <button
                        key={`mob-rem-inv-${idx}`}
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            removeInv: {
                              ...prev.removeInv,
                              [idx]: !prev.removeInv[idx],
                            },
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox
                          checked={Boolean(wsChecks.removeInv[idx])}
                        />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-accent font-medium">
                            − Инвентарь:{" "}
                          </span>
                          <span className="text-primary">{item}</span>
                        </div>
                      </button>
                    ))}

                    {ws.addQuests.map((q, idx) => (
                      <button
                        key={`mob-add-q-${idx}`}
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            addQuests: {
                              ...prev.addQuests,
                              [idx]: !prev.addQuests[idx],
                            },
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox
                          checked={Boolean(wsChecks.addQuests[idx])}
                        />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-success font-medium">
                            + Цель:{" "}
                          </span>
                          <span className="text-primary">{q}</span>
                        </div>
                      </button>
                    ))}

                    {ws.removeQuests.map((q, idx) => (
                      <button
                        key={`mob-rem-q-${idx}`}
                        type="button"
                        onClick={() =>
                          setWsChecks((prev) => ({
                            ...prev,
                            removeQuests: {
                              ...prev.removeQuests,
                              [idx]: !prev.removeQuests[idx],
                            },
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-[12px] bg-canvas border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox
                          checked={Boolean(wsChecks.removeQuests[idx])}
                        />
                        <div className="text-[13.5px] leading-[1.4] min-w-0">
                          <span className="text-accent font-medium">
                            − Цель:{" "}
                          </span>
                          <span className="text-primary">{q}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* New Codex Entries */}
              {p.newEntries.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-secondary">
                    <UserPlusIcon
                      className="w-3.5 h-3.5 text-accent"
                      strokeWidth={2}
                    />
                    <span>Новые карточки ({p.newEntries.length})</span>
                  </div>

                  {p.newEntries.map((entry, idx) => {
                    const staticRows = formatTraitRows(entry.staticTraits);
                    const dynRows = formatTraitRows(entry.dynamicState);
                    const secretText = extractHiddenMotivesValue(
                      entry.hiddenMotives,
                      entry.staticTraits
                    );

                    return (
                      <div
                        key={`mob-new-${entry.tempId}-${idx}`}
                        className="rounded-[20px] bg-surface border border-hairline p-3.5 space-y-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setNewEntryChecks((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <MobileCheckbox
                              checked={Boolean(newEntryChecks[idx])}
                            />
                            <span className="text-[15px] font-bold text-primary truncate">
                              {entry.name}
                            </span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-accent-surface border border-accent/35 text-accent text-[11px] font-semibold shrink-0">
                            {getCodexEntryTypeLabel(entry.entryType)}
                          </span>
                        </button>

                        {(staticRows.length > 0 || dynRows.length > 0) && (
                          <div className="space-y-2 text-[13px] leading-[1.45]">
                            {[...staticRows, ...dynRows].map((row) => (
                              <div
                                key={row.key}
                                className={
                                  row.badgeClass
                                    ? "flex items-center gap-2 flex-wrap"
                                    : ""
                                }
                              >
                                <span className="text-secondary">
                                  {row.label}:{" "}
                                </span>
                                {row.badgeClass ? (
                                  <span
                                    className={[
                                      "px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                                      row.badgeClass,
                                    ].join(" ")}
                                  >
                                    {row.value}
                                  </span>
                                ) : (
                                  <span className="text-primary">
                                    {row.value}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {entry.isActiveInScene && (
                          <div className="text-[12px] text-success font-medium">
                            В сцене
                          </div>
                        )}

                        {secretText && (
                          <SecretField
                            readOnly
                            value={secretText}
                            resetKey={`${activePatch.id}:${isOpen}:mob-new:${idx}`}
                          />
                        )}
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Existing Entry Updates */}
              {p.entryUpdates.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-secondary">
                    <AiGenerateIcon
                      className="w-3.5 h-3.5 text-accent"
                      strokeWidth={2}
                    />
                    <span>Обновления карточек ({p.entryUpdates.length})</span>
                  </div>

                  {p.entryUpdates.map((upd, idx) => {
                    const targetName =
                      (upd.targetEntryId && nameByRef.get(upd.targetEntryId)) ||
                      upd.targetName ||
                      upd.targetEntryId ||
                      "Запись";
                    const staticRows = formatTraitRows(upd.appendStaticTraits);
                    const dynRows = formatTraitRows(upd.updateDynamicState);
                    const persistenceRow = dynRows.find(
                      (r) => r.key === "statusPersistence"
                    );
                    const mainDynRows = dynRows.filter(
                      (r) => r.key !== "statusPersistence"
                    );
                    const secretText = extractHiddenMotivesValue(
                      upd.hiddenMotives,
                      upd.appendStaticTraits
                    );
                    const badgeText =
                      dynRows.length > 0 && staticRows.length > 0
                        ? "Обновление"
                        : dynRows.length > 0
                          ? "Динамика"
                          : "Статика";

                    return (
                      <div
                        key={`mob-upd-${targetName}-${idx}`}
                        className="rounded-[20px] bg-surface border border-hairline p-3.5 space-y-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setUpdateChecks((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <MobileCheckbox
                              checked={Boolean(updateChecks[idx])}
                            />
                            <span className="text-[15px] font-bold text-primary truncate">
                              {targetName}
                            </span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-accent-surface border border-accent/35 text-accent text-[11px] font-semibold shrink-0">
                            {badgeText}
                          </span>
                        </button>

                        {upd.addAliases.length > 0 && (
                          <div className="text-[12.5px] text-secondary">
                            Новые альясы:{" "}
                            <span className="text-primary">
                              {upd.addAliases.join(", ")}
                            </span>
                          </div>
                        )}

                        <div className="space-y-2 text-[13px] leading-[1.45]">
                          {[...staticRows, ...mainDynRows].map((row) => (
                            <div
                              key={row.key}
                              className={
                                row.badgeClass
                                  ? "flex items-center gap-2 flex-wrap"
                                  : ""
                              }
                            >
                              <span className="text-secondary">
                                {row.label}:{" "}
                              </span>
                              {row.badgeClass ? (
                                <span
                                  className={[
                                    "px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                                    row.badgeClass,
                                  ].join(" ")}
                                >
                                  {row.value}
                                </span>
                              ) : (
                                <span className="text-primary">
                                  {row.value}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>

                        {(persistenceRow ||
                          (upd.isActiveInScene !== null &&
                            upd.isActiveInScene !== undefined)) && (
                          <div className="flex items-center gap-2.5 text-[12px] text-secondary pt-0.5 flex-wrap">
                            {persistenceRow && (
                              <span>Тип статуса: {persistenceRow.value}</span>
                            )}
                            {persistenceRow &&
                              upd.isActiveInScene !== null &&
                              upd.isActiveInScene !== undefined && <span>·</span>}
                            {upd.isActiveInScene !== null &&
                              upd.isActiveInScene !== undefined && (
                                <span
                                  className={
                                    upd.isActiveInScene
                                      ? "text-success font-medium"
                                      : "text-secondary"
                                  }
                                >
                                  {upd.isActiveInScene
                                    ? "В сцене"
                                    : "Выведен из сцены"}
                                </span>
                              )}
                          </div>
                        )}

                        {secretText && (
                          <SecretField
                            readOnly
                            value={secretText}
                            resetKey={`${activePatch.id}:${isOpen}:mob-upd:${idx}`}
                          />
                        )}
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Links & Encounters */}
              {totalLinksAndEncounters > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-secondary">
                    <LinkIcon
                      className="w-3.5 h-3.5 text-accent"
                      strokeWidth={2}
                    />
                    <span>
                      Связи и журнал встреч ({totalLinksAndEncounters})
                    </span>
                  </div>

                  {p.newLinks.map((lnk, idx) => {
                    const src = nameByRef.get(lnk.sourceRef) ?? lnk.sourceRef;
                    const tgt = nameByRef.get(lnk.targetRef) ?? lnk.targetRef;
                    const relText = getCodexRelationLabel(lnk.relationType);
                    return (
                      <button
                        key={`mob-lnk-${idx}`}
                        type="button"
                        onClick={() =>
                          setLinkChecks((prev) => ({
                            ...prev,
                            [idx]: !prev[idx],
                          }))
                        }
                        className="w-full px-3.5 py-3 rounded-[16px] bg-surface border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox checked={Boolean(linkChecks[idx])} />
                        <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap text-[13.5px] font-semibold text-primary">
                          <MapPinIcon
                            className="w-3.5 h-3.5 text-secondary shrink-0"
                            strokeWidth={2}
                          />
                          <span>
                            {src} — {relText.toLowerCase()} — {tgt}
                            {lnk.note ? ` (${lnk.note})` : ""}
                          </span>
                        </div>
                      </button>
                    );
                  })}

                  {p.newEncounters.map((enc, idx) => {
                    const who = nameByRef.get(enc.entryRef) ?? enc.entryRef;
                    const where = enc.locationRef
                      ? (nameByRef.get(enc.locationRef) ?? enc.locationRef)
                      : null;
                    const toneMeta = getToneMeta(enc.tone);
                    return (
                      <button
                        key={`mob-enc-${idx}`}
                        type="button"
                        onClick={() =>
                          setEncounterChecks((prev) => ({
                            ...prev,
                            [idx]: !prev[idx],
                          }))
                        }
                        className="w-full px-3.5 py-3 rounded-[16px] bg-surface border border-hairline flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        <MobileCheckbox
                          checked={Boolean(encounterChecks[idx])}
                        />
                        <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                          <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-primary">
                            <MessageTextIcon
                              className="w-3.5 h-3.5 text-accent shrink-0"
                              strokeWidth={2}
                            />
                            <span className="truncate">
                              Встреча: {who}
                              {where ? ` · ${where}` : ""}
                            </span>
                          </div>
                          <span
                            className={[
                              "self-start px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                              toneMeta.badgeClass,
                            ].join(" ")}
                          >
                            {toneMeta.label}
                          </span>
                          <div className="text-[12.5px] text-secondary leading-[1.45]">
                            {enc.outcome}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </section>
              )}

              {p.sceneSummary == null &&
                !p.gmScratchpadAppend &&
                !hasWsBlock &&
                p.newEntries.length === 0 &&
                p.entryUpdates.length === 0 &&
                totalLinksAndEncounters === 0 && (
                  <div className="rounded-[18px] bg-surface border border-hairline px-4 py-8 text-center text-[14px] text-secondary">
                    Архивариус не нашёл существенных изменений Кодекса или мира.
                  </div>
                )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        {activePatch && (
          <footer className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] border-t border-hairline bg-canvas space-y-2 shrink-0">
            {actionError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-[10px] border border-danger/35 bg-danger-subtle text-[12.5px] text-danger"
              >
                {actionError}
              </div>
            )}
            <div className="flex items-center gap-2.5">
              {confirmReject ? (
                <>
                  <button
                    type="button"
                    disabled={isRejecting}
                    onClick={() => setConfirmReject(false)}
                    className="h-[46px] px-4 rounded-full bg-surface border border-hairline active:bg-hover text-secondary text-[13.5px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    disabled={isRejecting}
                    onClick={() => void handleReject()}
                    className="flex-1 h-[46px] rounded-full bg-danger-subtle border border-danger/45 text-danger text-[14px] font-semibold inline-flex items-center justify-center whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {isRejecting ? "Отклонение…" : "Да, отклонить патч"}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isApplying || isRejecting}
                    onClick={() => setConfirmReject(true)}
                    className="h-[46px] px-5 rounded-full bg-surface border border-hairline active:bg-hover text-secondary text-[13.5px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    Отклонить
                  </button>
                  <button
                    type="button"
                    disabled={isApplying || isRejecting || selectedCount === 0}
                    onClick={() => void handleApply()}
                    className="flex-1 h-[46px] rounded-full bg-accent active:opacity-90 disabled:opacity-45 text-on-accent text-[14.5px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <CheckIcon className="w-4 h-4" strokeWidth={2.3} />
                    <span>
                      {isApplying ? "Применение…" : `Применить (${selectedCount})`}
                    </span>
                  </button>
                </>
              )}
            </div>
          </footer>
        )}
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          className="fixed inset-0 z-[75] bg-black/75 flex items-center justify-center p-0 md:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Проверка патча Архивариуса"
            initial={{ opacity: 0, scale: 0.965, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className="w-full h-full max-w-none max-h-none rounded-none border-0 md:w-[780px] md:h-auto md:max-w-[92vw] md:max-h-[84vh] md:rounded-[10px] md:border md:border-hairline bg-canvas flex flex-col overflow-hidden"
          >
            <header className="h-12 px-5 border-b border-hairline bg-recessed flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <JournalIcon className="w-4 h-4 text-accent shrink-0" strokeWidth={1.6} />
                <span className="text-[14px] font-medium text-primary truncate">
                  Предложения Архивариуса
                </span>
                {pendingPatches.length > 1 && (
                  <div className="pl-2">
                    <SegmentedControl<string>
                      size="sm"
                      accentActive
                      ariaLabel="Выбор патча Архивариуса"
                      value={activePatch?.id ?? ""}
                      options={pendingPatches.map((rec, idx) => ({
                        value: rec.id,
                        label: `#${idx + 1}`,
                      }))}
                      onChange={setActivePatchId}
                    />
                  </div>
                )}
              </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно проверки"
            className="w-7 h-7 rounded-[var(--radius-sm)] text-secondary hover:text-primary hover:bg-elevated inline-flex items-center justify-center cursor-pointer"
          >
            <CloseIcon className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 font-sans">
          {actionError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-danger/35 bg-danger-subtle text-[12px] text-danger"
            >
              {actionError}
            </div>
          )}

          {!activePatch || !p ? (
            <div className="py-12 text-center text-[13px] text-secondary">
              Ожидающих проверки патчей нет.
            </div>
          ) : (
            <>
              {totalSelectableCount > 1 && (
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-hairline">
                  <span className="text-[11.5px] text-secondary tabular-nums">
                    Выбрано {selectedCount} из {totalSelectableCount}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleAll(selectedCount < totalSelectableCount)
                    }
                    className="h-6 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-recessed hover:border-accent/40 text-[11.5px] text-primary hover:text-accent transition-colors cursor-pointer"
                  >
                    {selectedCount < totalSelectableCount
                      ? "Выбрать все"
                      : "Снять все"}
                  </button>
                </div>
              )}
              {/* 1. Scene Summary */}
              {p.sceneSummary && (
                <section className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-2.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={includeSummary}
                      onChange={setIncludeSummary}
                    />
                    <span className="text-[12px] font-medium text-secondary">
                      Сводка сцены
                    </span>
                  </label>
                  <TextArea
                    rows={3}
                    autoGrow
                    maxAutoHeight={180}
                    value={summaryDraft}
                    disabled={!includeSummary}
                    onChange={(e) => setSummaryDraft(e.target.value)}
                    className="text-[12.5px]"
                  />
                </section>
              )}

              {/* 1b. Secret GM Scratchpad Append (Fog of War protected, blind-approvable) */}
              {p.gmScratchpadAppend?.trim() && (
                <section className="rounded-[var(--radius-md)] border border-accent/40 bg-recessed p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={includeScratchpad}
                        onChange={setIncludeScratchpad}
                      />
                      <ShieldAlertIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                      <span className="text-[12px] font-medium text-accent">
                        Заметка в Ширму ГМа (скрыто от игрока)
                      </span>
                    </label>
                    <span className="text-[11px] text-secondary">
                      Можно одобрить вслепую
                    </span>
                  </div>
                  <p className="text-[11px] text-secondary leading-snug">
                    Оставьте галочку, чтобы добавить заметку в Ширму без
                    раскрытия спойлера.
                  </p>
                  <SecretField
                    readOnly
                    value={p.gmScratchpadAppend}
                    resetKey={`${activePatch.id}:${isOpen}:scratchpad`}
                  />
                </section>
              )}

              {/* 2. World State HUD Changes */}
              {ws &&
                (ws.currentLocationName ||
                  ws.timeOfDay ||
                  ws.dateLabel ||
                  ws.protagonistStatus ||
                  ws.addInventory.length > 0 ||
                  ws.removeInventory.length > 0 ||
                  ws.addQuests.length > 0 ||
                  ws.removeQuests.length > 0) && (
                  <section className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-4 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                      <AdventureIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                      <span>Состояние мира</span>
                    </div>

                    <div className="space-y-1.5 text-[12.5px]">
                      {ws.currentLocationName?.trim() && (
                        <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer">
                          <Checkbox
                            checked={wsChecks.location}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                location: checked,
                              }))
                            }
                          />
                          <span className="text-secondary">Локация:</span>
                          <span className="text-primary font-medium">
                            {ws.currentLocationName}
                          </span>
                        </label>
                      )}
                      {ws.dateLabel?.trim() && (
                        <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer">
                          <Checkbox
                            checked={wsChecks.dateLabel}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                dateLabel: checked,
                              }))
                            }
                          />
                          <span className="text-secondary">Дата:</span>
                          <span className="text-primary">{ws.dateLabel}</span>
                        </label>
                      )}
                      {ws.timeOfDay?.trim() && (
                        <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer">
                          <Checkbox
                            checked={wsChecks.timeOfDay}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                timeOfDay: checked,
                              }))
                            }
                          />
                          <span className="text-secondary">Время суток:</span>
                          <span className="text-primary">{ws.timeOfDay}</span>
                        </label>
                      )}
                      {ws.protagonistStatus?.trim() && (
                        <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer">
                          <Checkbox
                            checked={wsChecks.protagonistStatus}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                protagonistStatus: checked,
                              }))
                            }
                          />
                          <span className="text-secondary">Состояние героя:</span>
                          <span className="text-primary">
                            {ws.protagonistStatus}
                          </span>
                        </label>
                      )}
                      {ws.addInventory.map((item, idx) => (
                        <label
                          key={`add-inv-${idx}`}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer"
                        >
                          <Checkbox
                            checked={Boolean(wsChecks.addInv[idx])}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                addInv: { ...prev.addInv, [idx]: checked },
                              }))
                            }
                          />
                          <span className="text-success text-[12px] font-medium">
                            + Инвентарь:
                          </span>
                          <span className="text-primary">{item}</span>
                        </label>
                      ))}
                      {ws.removeInventory.map((item, idx) => (
                        <label
                          key={`rem-inv-${idx}`}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer"
                        >
                          <Checkbox
                            checked={Boolean(wsChecks.removeInv[idx])}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                removeInv: {
                                  ...prev.removeInv,
                                  [idx]: checked,
                                },
                              }))
                            }
                          />
                          <span className="text-danger text-[12px] font-medium">
                            − Инвентарь:
                          </span>
                          <span className="text-primary">{item}</span>
                        </label>
                      ))}
                      {ws.addQuests.map((q, idx) => (
                        <label
                          key={`add-q-${idx}`}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer"
                        >
                          <Checkbox
                            checked={Boolean(wsChecks.addQuests[idx])}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                addQuests: {
                                  ...prev.addQuests,
                                  [idx]: checked,
                                },
                              }))
                            }
                          />
                          <span className="text-success text-[12px] font-medium">
                            + Цель:
                          </span>
                          <span className="text-primary">{q}</span>
                        </label>
                      ))}
                      {ws.removeQuests.map((q, idx) => (
                        <label
                          key={`rem-q-${idx}`}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-canvas border border-hairline cursor-pointer"
                        >
                          <Checkbox
                            checked={Boolean(wsChecks.removeQuests[idx])}
                            onChange={(checked) =>
                              setWsChecks((prev) => ({
                                ...prev,
                                removeQuests: {
                                  ...prev.removeQuests,
                                  [idx]: checked,
                                },
                              }))
                            }
                          />
                          <span className="text-danger text-[12px] font-medium">
                            − Цель:
                          </span>
                          <span className="text-primary">{q}</span>
                        </label>
                      ))}
                    </div>
                  </section>
                )}

              {/* 3. New Codex Entries */}
              {p.newEntries.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                    <UserPlusIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                    <span>Новые карточки Кодекса ({p.newEntries.length})</span>
                  </div>

                  <div className="space-y-2">
                    {p.newEntries.map((entry, idx) => {
                      const staticRows = formatTraitRows(entry.staticTraits);
                      const dynRows = formatTraitRows(entry.dynamicState);
                      const secretText = extractHiddenMotivesValue(
                        entry.hiddenMotives,
                        entry.staticTraits
                      );

                      return (
                        <div
                          key={`${entry.tempId}-${idx}`}
                          className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-3.5 space-y-2.5"
                        >
                          <label className="flex items-center justify-between gap-2 cursor-pointer">
                            <div className="flex items-center gap-2 min-w-0">
                              <Checkbox
                                checked={Boolean(newEntryChecks[idx])}
                                onChange={(checked) =>
                                  setNewEntryChecks((prev) => ({
                                    ...prev,
                                    [idx]: checked,
                                  }))
                                }
                              />
                              <span className="px-1.5 py-0.5 rounded-[4px] border border-hairline bg-canvas text-[11px] font-medium text-accent">
                                {getCodexEntryTypeLabel(entry.entryType)}
                              </span>
                              <span className="text-[13.5px] font-medium text-primary truncate">
                                {entry.name}
                              </span>
                              {entry.aliases.length > 0 && (
                                <span className="text-[11.5px] text-secondary truncate">
                                  ({entry.aliases.join(", ")})
                                </span>
                              )}
                            </div>

                            {entry.isActiveInScene && (
                              <span className="text-[11px] text-success shrink-0">
                                В сцене
                              </span>
                            )}
                          </label>

                          {staticRows.length > 0 && (
                            <div className="pl-6 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
                              {staticRows.map((row) => (
                                <div key={row.key} className="leading-snug">
                                  <span className="text-secondary">
                                    {row.label}:{" "}
                                  </span>
                                  <span className="text-primary">
                                    {row.value}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          {dynRows.length > 0 && (
                            <div className="pl-6 space-y-1 text-[12px] pt-1 border-t border-hairline">
                              {dynRows.map((row) => (
                                <div
                                  key={row.key}
                                  className="flex items-center gap-2 flex-wrap leading-snug"
                                >
                                  <span className="text-secondary">
                                    {row.label}:
                                  </span>
                                  {row.badgeClass ? (
                                    <span
                                      className={[
                                        "px-1.5 py-0.5 rounded-[4px] border text-[11px]",
                                        row.badgeClass,
                                      ].join(" ")}
                                    >
                                      {row.value}
                                    </span>
                                  ) : (
                                    <span className="text-primary">
                                      {row.value}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {secretText && (
                            <div className="pl-6 space-y-1.5 pt-1">
                              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-accent">
                                <ShieldAlertIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                                <span>{getCodexFieldLabel("hiddenMotives")}</span>
                              </div>
                              <SecretField
                                readOnly
                                value={secretText}
                                resetKey={`${activePatch.id}:${isOpen}:new:${idx}`}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4. Entry Updates */}
              {p.entryUpdates.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                    <AiGenerateIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                    <span>
                      Обновления существующих карточек ({p.entryUpdates.length})
                    </span>
                  </div>

                  <div className="space-y-2">
                    {p.entryUpdates.map((upd, idx) => {
                      const existingEntry = upd.targetEntryId
                        ? entryById.get(upd.targetEntryId)
                        : undefined;
                      const existingStaticMap = new Map(
                        formatTraitRows(
                          (existingEntry?.staticTraits ?? null) as Record<
                            string,
                            unknown
                          > | null
                        ).map((r) => [r.key, r.value])
                      );
                      const existingDynMap = new Map(
                        formatTraitRows(
                          (existingEntry?.dynamicState ?? null) as Record<
                            string,
                            unknown
                          > | null
                        ).map((r) => [r.key, r.value])
                      );
                      const targetName =
                        (upd.targetEntryId && nameByRef.get(upd.targetEntryId)) ||
                        upd.targetName ||
                        upd.targetEntryId ||
                        "Запись";
                      const staticRows = formatTraitRows(
                        upd.appendStaticTraits
                      );
                      const dynRows = formatTraitRows(upd.updateDynamicState);
                      const secretText = extractHiddenMotivesValue(
                        upd.hiddenMotives,
                        upd.appendStaticTraits
                      );

                      return (
                        <div
                          key={`${targetName}-${idx}`}
                          className="rounded-[var(--radius-md)] border border-hairline bg-recessed p-3.5 space-y-2"
                        >
                          <label className="flex items-center gap-2 cursor-pointer">
                            <Checkbox
                              checked={Boolean(updateChecks[idx])}
                              onChange={(checked) =>
                                setUpdateChecks((prev) => ({
                                  ...prev,
                                  [idx]: checked,
                                }))
                              }
                            />
                            <span className="text-[13px] font-medium text-primary">
                              {targetName}
                            </span>
                            {upd.addAliases.length > 0 && (
                              <span className="text-[11.5px] text-secondary">
                                · новые прозвища: {upd.addAliases.join(", ")}
                              </span>
                            )}
                          </label>

                          {staticRows.length > 0 && (
                            <div className="pl-6 flex items-start gap-2 text-[12px]">
                              <span className="px-1.5 py-0.5 rounded-[4px] bg-canvas border border-hairline text-success text-[10.5px] font-medium shrink-0">
                                + Статика
                              </span>
                              <div className="space-y-0.5">
                                {staticRows.map((row) => {
                                  const prevVal = existingStaticMap.get(row.key);
                                  const showDiff =
                                    Boolean(prevVal) && prevVal !== row.value;
                                  return (
                                    <div key={row.key}>
                                      <span className="text-secondary">
                                        {row.label}:{" "}
                                      </span>
                                      {showDiff && (
                                        <>
                                          <span className="text-secondary line-through">
                                            {prevVal}
                                          </span>
                                          <span className="text-secondary mx-1">→</span>
                                        </>
                                      )}
                                      <span className="text-primary">
                                        {row.value}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {dynRows.length > 0 && (
                            <div className="pl-6 flex items-start gap-2 text-[12px]">
                              <span className="px-1.5 py-0.5 rounded-[4px] bg-accent-subtle border border-accent/30 text-accent text-[10.5px] font-medium shrink-0">
                                → Динамика
                              </span>
                              <div className="space-y-0.5">
                                {dynRows.map((row) => {
                                  const prevVal = existingDynMap.get(row.key);
                                  const showDiff =
                                    Boolean(prevVal) && prevVal !== row.value;
                                  return (
                                    <div
                                      key={row.key}
                                      className="flex items-center gap-1.5 flex-wrap"
                                    >
                                      <span className="text-secondary">
                                        {row.label}:
                                      </span>
                                      {showDiff && (
                                        <>
                                          <span className="text-secondary line-through">
                                            {prevVal}
                                          </span>
                                          <span className="text-secondary">→</span>
                                        </>
                                      )}
                                      {row.badgeClass ? (
                                        <span
                                          className={[
                                            "px-1.5 py-0.5 rounded-[4px] border text-[11px]",
                                            row.badgeClass,
                                          ].join(" ")}
                                        >
                                          {row.value}
                                        </span>
                                      ) : (
                                        <span className="text-primary">
                                          {row.value}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {upd.isActiveInScene !== null &&
                            upd.isActiveInScene !== undefined && (
                              <div className="pl-6 text-[12px]">
                                <span className="text-secondary">Присутствие в сцене: </span>
                                {existingEntry &&
                                  existingEntry.isActiveInScene !==
                                    upd.isActiveInScene && (
                                    <>
                                      <span className="text-secondary line-through">
                                        {existingEntry.isActiveInScene
                                          ? "в сцене"
                                          : "вне сцены"}
                                      </span>
                                      <span className="text-secondary mx-1">→</span>
                                    </>
                                  )}
                                <span className="text-primary">
                                  {upd.isActiveInScene
                                    ? "активен в сцене"
                                    : "выведен из сцены"}
                                </span>
                              </div>
                            )}

                          {secretText && (
                            <div className="pl-6 space-y-1.5 pt-1">
                              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-accent">
                                <ShieldAlertIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
                                <span>{getCodexFieldLabel("hiddenMotives")}</span>
                              </div>
                              <SecretField
                                readOnly
                                value={secretText}
                                resetKey={`${activePatch.id}:${isOpen}:upd:${idx}`}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 5. Links & Encounter Logs */}
              {(p.newLinks.length > 0 || p.newEncounters.length > 0) && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-secondary">
                    <LinkIcon className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
                    <span>Связи и журнал встреч</span>
                  </div>

                  <div className="space-y-1.5 text-[12.5px]">
                    {p.newLinks.map((lnk, idx) => {
                      const src =
                        nameByRef.get(lnk.sourceRef) ?? lnk.sourceRef;
                      const tgt =
                        nameByRef.get(lnk.targetRef) ?? lnk.targetRef;
                      const relText = getCodexRelationLabel(lnk.relationType);
                      return (
                        <label
                          key={`lnk-${idx}`}
                          className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-recessed border border-hairline cursor-pointer"
                        >
                          <Checkbox
                            checked={Boolean(linkChecks[idx])}
                            onChange={(checked) =>
                              setLinkChecks((prev) => ({
                                ...prev,
                                [idx]: checked,
                              }))
                            }
                          />
                          <MapPinIcon className="w-3.5 h-3.5 text-secondary shrink-0" />
                          <span className="text-primary">
                            <span className="font-medium">{src}</span>
                            <span className="text-secondary mx-1.5">
                              — {relText.toLowerCase()} —
                            </span>
                            <span className="font-medium">{tgt}</span>
                            {lnk.note ? (
                              <span className="text-secondary"> ({lnk.note})</span>
                            ) : null}
                          </span>
                        </label>
                      );
                    })}

                    {p.newEncounters.map((enc, idx) => {
                      const who =
                        nameByRef.get(enc.entryRef) ?? enc.entryRef;
                      const where = enc.locationRef
                        ? (nameByRef.get(enc.locationRef) ?? enc.locationRef)
                        : null;
                      const toneMeta = getToneMeta(enc.tone);
                      return (
                        <label
                          key={`enc-${idx}`}
                          className="flex items-start gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-recessed border border-hairline cursor-pointer"
                        >
                          <Checkbox
                            checked={Boolean(encounterChecks[idx])}
                            onChange={(checked) =>
                              setEncounterChecks((prev) => ({
                                ...prev,
                                [idx]: checked,
                              }))
                            }
                            className="mt-0.5"
                          />
                          <MessageTextIcon className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                          <div className="text-primary space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium">
                                Встреча: {who}
                              </span>
                              {where && (
                                <span className="text-secondary text-[12px]">
                                  в «{where}»
                                </span>
                              )}
                              <span
                                className={[
                                  "px-1.5 py-0.5 rounded-[4px] border text-[11px]",
                                  toneMeta.badgeClass,
                                ].join(" ")}
                              >
                                {toneMeta.label}
                              </span>
                            </div>
                            <div className="text-primary/90">{enc.outcome}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </section>
              )}

              {p.sceneSummary == null &&
                !p.gmScratchpadAppend &&
                !ws &&
                p.newEntries.length === 0 &&
                p.entryUpdates.length === 0 &&
                p.newLinks.length === 0 &&
                p.newEncounters.length === 0 && (
                  <div className="rounded-[var(--radius-md)] border border-hairline bg-recessed px-4 py-6 text-center text-[12.5px] text-secondary">
                    Архивариус не нашёл существенных изменений Кодекса или мира в этом фрагменте.
                  </div>
                )}
            </>
          )}
        </div>

        {activePatch && (
          <footer className="h-14 px-5 border-t border-hairline bg-recessed flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {confirmReject ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] text-secondary">
                    Отклонить патч?
                  </span>
                  <button
                    type="button"
                    disabled={isRejecting}
                    onClick={() => setConfirmReject(false)}
                    className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-hairline bg-canvas text-[11.5px] text-secondary hover:text-primary cursor-pointer disabled:opacity-50"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    disabled={isRejecting}
                    onClick={() => void handleReject()}
                    className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-danger-subtle border border-danger/45 text-[11.5px] font-medium text-danger hover:bg-danger/25 cursor-pointer disabled:opacity-50"
                  >
                    {isRejecting ? "Отклонение…" : "Да, отклонить"}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isApplying || isRejecting}
                  onClick={() => setConfirmReject(true)}
                  className="h-8 px-3 rounded-[var(--radius-sm)] border border-hairline bg-canvas hover:border-danger/45 text-[12px] text-secondary hover:text-danger transition-colors cursor-pointer disabled:opacity-50"
                >
                  Отклонить патч
                </button>
              )}
              <span className="text-[12px] text-secondary hidden sm:inline truncate">
                Выбрано: <span className="text-primary font-medium tabular-nums">{selectedCount}</span>
              </span>
            </div>

            <button
              type="button"
              disabled={isApplying || isRejecting || selectedCount === 0}
              onClick={() => void handleApply()}
              className="h-8 px-3.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover text-on-accent text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0"
            >
              <CheckIcon className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>
                {isApplying ? "Применение…" : "Применить выбранное"}
              </span>
            </button>
          </footer>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
