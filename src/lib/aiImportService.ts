import {
  createCodexLink,
  createGmCampaign,
  updateWorldState,
  upsertCodexEntry,
} from "./tauriApi";
import type { AiImportPlan, ImportedEntityPlan } from "./aiJsonParser";
import {
  createDefaultGmConfig,
  createDefaultWorldState,
  type CodexEntry,
  type NpcDynamicState,
  type WorldState,
} from "../types";

export interface AiImportApplySummary {
  createdEntries: number;
  updatedEntries: number;
  skippedEntries: number;
  createdLinks: number;
  skippedLinks: number;
  worldStateApplied: boolean;
  warnings: string[];
  resolvedNameToId?: Record<string, string>;
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase();
}

function buildUpsertPayload(
  chatId: string,
  item: ImportedEntityPlan,
  existing: CodexEntry | null,
  resolvedLocationId: string | null
): CodexEntry {
  const dynamicState =
    item.entryType === "npc"
      ? {
          ...(item.dynamicState as NpcDynamicState),
          currentLocationId:
            resolvedLocationId ??
            (existing && existing.entryType === "npc"
              ? ((existing.dynamicState as Partial<NpcDynamicState>)
                  .currentLocationId ?? null)
              : null),
        }
      : item.dynamicState;

  return {
    id: existing ? existing.id : "",
    chatId,
    entryType: item.entryType,
    name: item.name.trim(),
    aliases: item.aliases,
    staticTraits: item.staticTraits,
    dynamicState,
    secretNotes: item.secretNotes,
    avatarPath: existing?.avatarPath ?? null,
    isActiveInScene: item.isActiveInScene,
    alwaysInclude: item.alwaysInclude,
    updatedByAi: false,
    createdAt: existing ? existing.createdAt : "",
    updatedAt: "",
  };
}

/**
 * Applies an AI-import plan into an existing GM chat using two-pass name-to-UUID
 * resolution so non-NPC entries (especially locations) exist before NPCs and
 * links reference them.
 */
export async function applyAiImportPlan(
  chatId: string,
  plan: AiImportPlan,
  existingEntries: CodexEntry[],
  currentWorldState?: WorldState
): Promise<AiImportApplySummary> {
  const warnings: string[] = [];
  let createdEntries = 0;
  let updatedEntries = 0;
  let skippedEntries = 0;
  let createdLinks = 0;
  let skippedLinks = 0;
  let worldStateApplied = false;

  // Pass 1: seed name -> realUuid map from existing Codex entries
  const nameToId = new Map<string, string>();
  const existingById = new Map<string, CodexEntry>();
  const existingByName = new Map<string, CodexEntry>();

  for (const existing of existingEntries) {
    existingById.set(existing.id, existing);
    const key = normalizeNameKey(existing.name);
    if (key) {
      if (!nameToId.has(key)) {
        nameToId.set(key, existing.id);
      }
      if (!existingByName.has(key)) {
        existingByName.set(key, existing);
      }
    }
  }

  const persistEntity = async (
    item: ImportedEntityPlan,
    resolvedLocationId: string | null
  ) => {
    if (!item.included) {
      skippedEntries += 1;
      return;
    }

    const key = normalizeNameKey(item.name);
    if (!key) {
      skippedEntries += 1;
      return;
    }

    const matchedExisting =
      (item.existingMatchId
        ? existingById.get(item.existingMatchId)
        : undefined) ??
      existingByName.get(key) ??
      null;

    if (matchedExisting && item.conflictAction === "skip") {
      nameToId.set(key, matchedExisting.id);
      skippedEntries += 1;
      return;
    }

    const payload = buildUpsertPayload(
      chatId,
      item,
      matchedExisting,
      resolvedLocationId
    );
    const saved = await upsertCodexEntry(payload);
    nameToId.set(key, saved.id);
    nameToId.set(normalizeNameKey(saved.name), saved.id);

    if (matchedExisting) {
      updatedEntries += 1;
    } else {
      createdEntries += 1;
    }
  };

  // Pass 2: locations, factions, items, and lore
  const nonNpcEntities = plan.entities.filter((e) => e.entryType !== "npc");
  for (const item of nonNpcEntities) {
    await persistEntity(item, null);
  }

  // Pass 3: NPCs with resolved currentLocationId from combined map
  const npcEntities = plan.entities.filter((e) => e.entryType === "npc");
  for (const npc of npcEntities) {
    const locKey = npc.currentLocationName
      ? normalizeNameKey(npc.currentLocationName)
      : "";
    const resolvedLocationId = locKey ? (nameToId.get(locKey) ?? null) : null;
    if (npc.included && locKey && !resolvedLocationId) {
      warnings.push(
        `Для NPC «${npc.name}» не найдена локация «${npc.currentLocationName}» — оставлена непривязанной.`
      );
    }
    await persistEntity(npc, resolvedLocationId);
  }

  // Pass 4: links resolved by exact names (case-insensitive)
  for (const link of plan.links) {
    if (!link.included) {
      skippedLinks += 1;
      continue;
    }

    const sourceId = nameToId.get(normalizeNameKey(link.fromName));
    const targetId = nameToId.get(normalizeNameKey(link.toName));

    if (!sourceId || !targetId || sourceId === targetId) {
      skippedLinks += 1;
      warnings.push(
        `Связь «${link.fromName} → ${link.toName}» пропущена: не найдена одна из сущностей.`
      );
      continue;
    }

    await createCodexLink(
      chatId,
      sourceId,
      targetId,
      link.relationType,
      link.note
    );
    createdLinks += 1;
  }

  // Pass 5: World State HUD
  if (plan.worldState && plan.worldState.included) {
    const wsLocName = plan.worldState.currentLocationName.trim();
    const resolvedWsLocId = wsLocName
      ? (nameToId.get(normalizeNameKey(wsLocName)) ?? null)
      : null;

    const base = currentWorldState ?? createDefaultWorldState();
    await updateWorldState(chatId, {
      ...base,
      currentLocationId: wsLocName ? resolvedWsLocId : base.currentLocationId,
      currentLocationName: wsLocName || base.currentLocationName,
      timeOfDay: plan.worldState.timeOfDay || base.timeOfDay,
      dateLabel: plan.worldState.dateLabel || base.dateLabel,
      protagonistStatus:
        plan.worldState.protagonistStatus || base.protagonistStatus,
      inventory:
        plan.worldState.inventory.length > 0
          ? plan.worldState.inventory
          : base.inventory,
      activeQuests:
        plan.worldState.activeQuests.length > 0
          ? plan.worldState.activeQuests
          : base.activeQuests,
    });
    worldStateApplied = true;
  }

  return {
    createdEntries,
    updatedEntries,
    skippedEntries,
    createdLinks,
    skippedLinks,
    worldStateApplied,
    warnings,
    resolvedNameToId: Object.fromEntries(nameToId.entries()),
  };
}

/**
 * Creates a brand-new GM campaign from an AI-import plan and applies all
 * included Codex entities, links, and initial World State into it.
 */
export async function createGmCampaignFromAiPlan(plan: AiImportPlan): Promise<{
  chatId: string;
  summary: AiImportApplySummary;
}> {
  const camp = plan.campaign;
  const gmConfig = createDefaultGmConfig();
  if (camp) {
    gmConfig.systemPrompt = camp.systemPrompt;
    gmConfig.openingPrompt = camp.openingMessage;
    if (camp.hiddenRules && camp.hiddenRules.length > 0) {
      gmConfig.hiddenRules = camp.hiddenRules;
    }
    if (typeof camp.defaultOocTtl === "number") {
      gmConfig.defaultOocTtl = camp.defaultOocTtl;
    }
  }

  const createdChat = await createGmCampaign(
    camp?.title.trim() || "Импортированная кампания",
    gmConfig,
    camp?.openingMessage.trim() || null,
    camp?.firstSceneTitle.trim() || "Сцена 1"
  );

  const summary = await applyAiImportPlan(createdChat.id, plan, []);
  return {
    chatId: createdChat.id,
    summary,
  };
}
