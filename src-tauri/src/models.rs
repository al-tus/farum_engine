use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ReplySuggestion {
    pub label: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Character {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub tagline: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub personality: String,
    #[serde(default)]
    pub scenario: String,
    #[serde(default)]
    pub first_message: String,
    #[serde(default)]
    pub example_dialogue: String,
    #[serde(default)]
    pub system_prompt: String,
    #[serde(default)]
    pub post_history_instructions: String,
    #[serde(default)]
    pub avatar_path: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HiddenRule {
    pub id: String,
    pub title: String,
    pub content: String,
    pub enabled: bool,
    pub builtin: bool,
}

pub fn default_hidden_rules() -> Vec<HiddenRule> {
    vec![
        HiddenRule {
            id: "anti_exposition".to_string(),
            title: "Анти-экспозиция лорбука".to_string(),
            content: "Приложенный лорбук и сводки прошлых сцен — твоя память о мире, героях и ходе истории, а не текст для пересказа. Ты знаешь всё из них так, как знает автор, и проявляешь это в поведении, интонациях и деталях, а не в объяснениях. Никаких экспозиций. Не пересказывай факты из лорбука и прошлых ходов, если сцена этого не требует. Герои не объясняют друг другу то, что оба давно знают.".to_string(),
            enabled: true,
            builtin: true,
        },
        HiddenRule {
            id: "no_godmoding".to_string(),
            title: "Не играть за игрока".to_string(),
            content: "Никогда не пиши действия, реплики, мысли и решения за {{user}}. Описывай окружение, реакции NPC и последствия действий игрока, оставляя следующий шаг за {{user}}.".to_string(),
            enabled: true,
            builtin: true,
        },
        HiddenRule {
            id: "fog_of_war".to_string(),
            title: "Соблюдение границ знаний".to_string(),
            content: "Строго разделяй знания Мастера (помеченные как GM SECRET / За ширмой) и знания конкретных персонажей в сцене. NPC не могут знать о событиях, секретах или мыслях {{user}}, свидетелями которых они не были.".to_string(),
            enabled: true,
            builtin: true,
        },
    ]
}

fn default_ooc_ttl() -> i32 {
    2
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct GmConfig {
    pub system_prompt: String,
    pub opening_prompt: String,
    pub hidden_rules: Vec<HiddenRule>,
    #[serde(default = "default_ooc_ttl")]
    pub default_ooc_ttl: i32,
    #[serde(default)]
    pub last_archived_message_id: Option<String>,
}

impl Default for GmConfig {
    fn default() -> Self {
        Self {
            system_prompt: String::new(),
            opening_prompt: String::new(),
            hidden_rules: default_hidden_rules(),
            default_ooc_ttl: default_ooc_ttl(),
            last_archived_message_id: None,
        }
    }
}

fn default_narrative_person() -> String {
    "third".to_string()
}

fn default_narrative_tense() -> String {
    "past".to_string()
}

pub fn normalize_narrative_person(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "first" | "1" | "1st" => "first",
        _ => "third",
    }
}

pub fn normalize_narrative_tense(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "present" => "present",
        _ => "past",
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct StoryConfig {
    pub synopsis: String,
    pub style_passport: String,
    pub style_sample: String,
    pub default_pov_entry_id: Option<String>,
    #[serde(default = "default_narrative_person")]
    pub default_person: String,
    #[serde(default = "default_narrative_tense")]
    pub default_tense: String,
    #[serde(default)]
    pub last_archived_message_id: Option<String>,
}

impl Default for StoryConfig {
    fn default() -> Self {
        Self {
            synopsis: String::new(),
            style_passport: String::new(),
            style_sample: String::new(),
            default_pov_entry_id: None,
            default_person: default_narrative_person(),
            default_tense: default_narrative_tense(),
            last_archived_message_id: None,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum StoryTurnMode {
    Weave,
    Polish,
    Continue,
    Manual,
}

impl StoryTurnMode {
    pub fn as_str(&self) -> &'static str {
        match self {
            StoryTurnMode::Weave => "weave",
            StoryTurnMode::Polish => "polish",
            StoryTurnMode::Continue => "continue",
            StoryTurnMode::Manual => "manual",
        }
    }

    pub fn from_opt(raw: Option<&str>) -> Self {
        match raw.map(str::trim).map(str::to_ascii_lowercase).as_deref() {
            Some("polish") => StoryTurnMode::Polish,
            Some("continue") => StoryTurnMode::Continue,
            Some("manual") => StoryTurnMode::Manual,
            _ => StoryTurnMode::Weave,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Scene {
    pub id: String,
    pub chat_id: String,
    pub order_index: i64,
    pub title: String,
    pub location_id: Option<String>,
    pub context_mode: String,
    pub summary: String,
    pub is_closed: bool,
    #[serde(default)]
    pub pov_mode: Option<String>,
    #[serde(default)]
    pub pov_entry_id: Option<String>,
    #[serde(default)]
    pub narrative_person: Option<String>,
    #[serde(default)]
    pub narrative_tense: Option<String>,
    #[serde(default)]
    pub document_json: Option<String>,
    #[serde(default)]
    pub document_text: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StoryAiSpan {
    pub id: String,
    pub chat_id: String,
    pub scene_id: String,
    pub beat_text: String,
    pub turn_mode: String,
    pub swipes: Vec<String>,
    pub active_swipe: usize,
    pub model: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoryDocumentPayload {
    pub scenes: Vec<Scene>,
    pub spans: Vec<StoryAiSpan>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Persona {
    pub id: String,
    pub name: String,
    pub description: String,
    pub private_note: String,
    pub avatar_path: Option<String>,
    pub is_default: bool,
    pub last_used_at: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSummary {
    pub id: String,
    pub character_id: Option<String>,
    pub persona_id: Option<String>,
    pub title: String,
    pub mode: String,
    pub gm_config: Option<GmConfig>,
    #[serde(default)]
    pub story_config: Option<StoryConfig>,
    pub world_state: Option<WorldState>,
    pub gm_scratchpad: Option<String>,
    pub character_name: Option<String>,
    pub character_avatar_path: Option<String>,
    pub last_message_preview: Option<String>,
    pub message_count: i64,
    #[serde(default)]
    pub is_pinned: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub chat_id: String,
    pub role: String,
    pub swipes: Vec<String>,
    pub active_swipe: usize,
    pub model: Option<String>,
    pub token_count: Option<i64>,
    pub scene_id: Option<String>,
    pub context_flag: String,
    pub ooc_ttl: Option<i32>,
    #[serde(default)]
    pub gm_hidden_notes: Option<String>,
    #[serde(default)]
    pub author_draft: Option<String>,
    #[serde(default)]
    pub turn_mode: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Chat {
    pub id: String,
    pub character_id: Option<String>,
    pub persona_id: Option<String>,
    pub title: String,
    pub mode: String,
    pub gm_config: Option<GmConfig>,
    #[serde(default)]
    pub story_config: Option<StoryConfig>,
    pub world_state: Option<WorldState>,
    pub gm_scratchpad: Option<String>,
    pub scenes: Vec<Scene>,
    pub created_at: String,
    pub updated_at: String,
    pub messages: Vec<Message>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct WorldState {
    pub current_location_id: Option<String>,
    pub current_location_name: String,
    pub time_of_day: String,
    pub date_label: String,
    pub protagonist_status: String,
    pub inventory: Vec<String>,
    pub active_quests: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct NpcStaticTraits {
    pub role: Option<String>,
    pub gender: Option<String>,
    pub age: Option<String>,
    pub height: Option<String>,
    pub hair: Option<String>,
    pub eyes: Option<String>,
    pub build: Option<String>,
    pub distinctive_features: Option<String>,
    pub voice_and_manner: Option<String>,
    pub facts: Vec<String>,
}

fn default_relationship_tone() -> String {
    "neutral".to_string()
}

pub fn default_status_persistence() -> String {
    "transient".to_string()
}

pub fn normalize_status_persistence(raw: Option<&str>) -> String {
    match raw
        .map(str::trim)
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some("anchored") => "anchored".to_string(),
        _ => "transient".to_string(),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct NpcDynamicState {
    pub current_location_id: Option<String>,
    #[serde(default = "default_relationship_tone")]
    pub relationship_tone: String,
    #[serde(default)]
    pub relationship_label: Option<String>,
    pub relationship_note: String,
    pub last_encounter_summary: String,
    pub current_goal: Option<String>,
    pub status: Option<String>,
    #[serde(default = "default_status_persistence")]
    pub status_persistence: String,
    #[serde(default)]
    pub status_stale: bool,
}

impl Default for NpcDynamicState {
    fn default() -> Self {
        Self {
            current_location_id: None,
            relationship_tone: default_relationship_tone(),
            relationship_label: None,
            relationship_note: String::new(),
            last_encounter_summary: String::new(),
            current_goal: None,
            status: None,
            status_persistence: default_status_persistence(),
            status_stale: false,
        }
    }
}

pub fn format_effective_npc_status(dyn_state: &NpcDynamicState) -> String {
    let status = dyn_state.status.as_deref().map(str::trim).unwrap_or("");
    if status.is_empty() {
        return "Неизвестно".to_string();
    }
    let persistence = normalize_status_persistence(Some(&dyn_state.status_persistence));
    if persistence == "transient" && dyn_state.status_stale {
        return format!("Неизвестно (последний раз: {status})");
    }
    status.to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LocationStaticTraits {
    pub region: Option<String>,
    pub atmosphere: Option<String>,
    pub description: String,
    pub landmarks: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LocationDynamicState {
    pub current_condition: Option<String>,
    pub latest_events: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GenericStaticTraits {
    pub summary: String,
    pub facts: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CodexEntry {
    pub id: String,
    pub chat_id: String,
    pub entry_type: String,
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub static_traits: serde_json::Value,
    #[serde(default)]
    pub dynamic_state: serde_json::Value,
    #[serde(default)]
    pub secret_notes: String,
    #[serde(default)]
    pub avatar_path: Option<String>,
    #[serde(default)]
    pub is_active_in_scene: bool,
    #[serde(default)]
    pub always_include: bool,
    #[serde(default)]
    pub updated_by_ai: bool,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CodexLink {
    pub id: String,
    pub chat_id: String,
    pub source_id: String,
    pub target_id: String,
    pub relation_type: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EncounterLog {
    pub id: String,
    pub chat_id: String,
    pub entry_id: String,
    pub location_id: Option<String>,
    pub scene_id: Option<String>,
    pub outcome: String,
    #[serde(default)]
    pub tone: String,
    #[serde(default)]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkedNpcItem {
    pub entry: CodexEntry,
    pub relation_type: String,
    pub link_note: String,
    pub last_encounter: Option<EncounterLog>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkedOtherItem {
    pub entry: CodexEntry,
    pub relation_type: String,
    pub link_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocationDossier {
    pub location: CodexEntry,
    pub linked_npcs: Vec<LinkedNpcItem>,
    pub other_linked_entries: Vec<LinkedOtherItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ContextPreviewBlock {
    pub id: String,
    pub label: String,
    pub category: String,
    pub estimated_tokens: usize,
    pub item_count: usize,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ContextPreview {
    pub total_estimated_tokens: usize,
    pub context_limit: usize,
    pub blocks: Vec<ContextPreviewBlock>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbStats {
    pub db_path: String,
    pub file_size_bytes: u64,
    pub chats_count: i64,
    pub messages_count: i64,
    pub characters_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ModelCapabilities {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context_length: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_completion_tokens: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub supported_parameters: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ArchivistScope {
    SinceLastSync,
    Scene {
        #[serde(rename = "sceneId")]
        scene_id: String,
    },
    LastNMessages {
        count: usize,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct WorldStatePatch {
    pub current_location_name: Option<String>,
    pub time_of_day: Option<String>,
    pub date_label: Option<String>,
    pub protagonist_status: Option<String>,
    pub add_inventory: Vec<String>,
    pub remove_inventory: Vec<String>,
    pub add_quests: Vec<String>,
    pub remove_quests: Vec<String>,
}

fn default_new_entry_type() -> String {
    "lore".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PatchNewEntry {
    pub temp_id: String,
    #[serde(default = "default_new_entry_type")]
    pub entry_type: String,
    pub name: String,
    pub aliases: Vec<String>,
    pub static_traits: serde_json::Value,
    pub dynamic_state: serde_json::Value,
    #[serde(default)]
    pub hidden_motives: Option<String>,
    pub is_active_in_scene: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PatchEntryUpdate {
    pub target_entry_id: Option<String>,
    pub target_name: String,
    pub add_aliases: Vec<String>,
    pub append_static_traits: Option<serde_json::Value>,
    pub update_dynamic_state: Option<serde_json::Value>,
    #[serde(default)]
    pub hidden_motives: Option<String>,
    pub is_active_in_scene: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PatchNewLink {
    pub source_ref: String,
    pub target_ref: String,
    pub relation_type: String,
    pub note: String,
}

fn default_encounter_tone() -> String {
    "neutral".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PatchNewEncounter {
    pub entry_ref: String,
    pub location_ref: Option<String>,
    pub outcome: String,
    #[serde(default = "default_encounter_tone")]
    pub tone: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ArchivistPatchPayload {
    pub scene_summary: Option<String>,
    #[serde(default)]
    pub gm_scratchpad_append: Option<String>,
    pub world_state_patch: Option<WorldStatePatch>,
    pub new_entries: Vec<PatchNewEntry>,
    pub entry_updates: Vec<PatchEntryUpdate>,
    pub new_links: Vec<PatchNewLink>,
    pub new_encounters: Vec<PatchNewEncounter>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchivistPatchRecord {
    pub id: String,
    pub chat_id: String,
    pub scene_id: Option<String>,
    pub patch: ArchivistPatchPayload,
    pub status: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyPatchResult {
    pub patch_id: String,
    pub created_entries: usize,
    pub updated_entries: usize,
    pub created_links: usize,
    pub created_encounters: usize,
    pub world_state_updated: bool,
    pub scene_summary_updated: bool,
}
