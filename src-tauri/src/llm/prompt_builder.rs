use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

use crate::models::{
    format_effective_npc_status, normalize_narrative_person, normalize_narrative_tense,
    normalize_status_persistence, Character, CodexEntry, ContextPreview, ContextPreviewBlock,
    GenericStaticTraits, GmConfig, LocationDynamicState, LocationStaticTraits, Message,
    ModelCapabilities, NpcDynamicState, NpcStaticTraits, Scene, StoryConfig, StoryTurnMode,
    WorldState,
};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ArchivistConfig {
    pub enabled: bool,
    pub profile_id: Option<String>,
    pub model_override: String,
    pub trigger_mode: String,
    pub every_n_turns: usize,
    pub auto_apply: bool,
    pub auto_summarize_on_scene_close: bool,
}

impl Default for ArchivistConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            profile_id: None,
            model_override: String::new(),
            trigger_mode: "on_scene_close".to_string(),
            every_n_turns: 6,
            auto_apply: false,
            auto_summarize_on_scene_close: true,
        }
    }
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SuggestionsConfig {
    pub profile_id: Option<String>,
    pub model_override: Option<String>,
    pub custom_prompt: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SettingsSnapshot {
    pub general: GeneralConfig,
    pub connections: ConnectionsConfig,
    pub generation: GenerationConfig,
    pub prompts: PromptsConfig,
    pub archivist: ArchivistConfig,
    pub suggestions: SuggestionsConfig,
}

impl Default for SettingsSnapshot {
    fn default() -> Self {
        Self {
            general: GeneralConfig::default(),
            connections: ConnectionsConfig::default(),
            generation: GenerationConfig::default(),
            prompts: PromptsConfig::default(),
            archivist: ArchivistConfig::default(),
            suggestions: SuggestionsConfig::default(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct GeneralConfig {
    pub streaming: bool,
    pub music_enabled: bool,
    pub music_folder_path: Option<String>,
    pub music_volume: u8,
}

impl Default for GeneralConfig {
    fn default() -> Self {
        Self {
            streaming: true,
            music_enabled: false,
            music_folder_path: None,
            music_volume: 25,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ConnectionsConfig {
    pub active_profile_id: String,
    pub profiles: Vec<ApiProfileConfig>,
}

impl Default for ConnectionsConfig {
    fn default() -> Self {
        Self {
            active_profile_id: "local-ollama".to_string(),
            profiles: vec![ApiProfileConfig::default()],
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ApiProfileConfig {
    pub id: String,
    pub name: String,
    pub base_url: String,
    pub api_key: String,
    pub model_id: String,
    #[serde(default)]
    pub cached_models: Vec<ModelCapabilities>,
}

impl Default for ApiProfileConfig {
    fn default() -> Self {
        Self {
            id: "local-ollama".to_string(),
            name: "Local (Ollama / llama.cpp)".to_string(),
            base_url: "http://localhost:11434/v1".to_string(),
            api_key: String::new(),
            model_id: "Llama-3.3-70B-Instruct".to_string(),
            cached_models: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SamplerParam {
    pub enabled: bool,
    pub value: f64,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum RawSamplerInput {
    Structured {
        enabled: Option<bool>,
        value: f64,
    },
    LegacyNumber(f64),
}

fn deserialize_sampler<'de, D>(
    deserializer: D,
    default_enabled: bool,
) -> Result<SamplerParam, D::Error>
where
    D: Deserializer<'de>,
{
    let raw = RawSamplerInput::deserialize(deserializer)?;
    Ok(match raw {
        RawSamplerInput::Structured { enabled, value } => SamplerParam {
            enabled: enabled.unwrap_or(default_enabled),
            value,
        },
        RawSamplerInput::LegacyNumber(value) => SamplerParam {
            enabled: default_enabled,
            value,
        },
    })
}

fn de_sampler_enabled<'de, D>(deserializer: D) -> Result<SamplerParam, D::Error>
where
    D: Deserializer<'de>,
{
    deserialize_sampler(deserializer, true)
}

fn de_sampler_disabled<'de, D>(deserializer: D) -> Result<SamplerParam, D::Error>
where
    D: Deserializer<'de>,
{
    deserialize_sampler(deserializer, false)
}

fn default_max_tokens() -> SamplerParam {
    SamplerParam {
        enabled: true,
        value: 1024.0,
    }
}

fn default_temperature() -> SamplerParam {
    SamplerParam {
        enabled: true,
        value: 0.75,
    }
}

fn default_top_p() -> SamplerParam {
    SamplerParam {
        enabled: false,
        value: 0.9,
    }
}

fn default_min_p() -> SamplerParam {
    SamplerParam {
        enabled: false,
        value: 0.05,
    }
}

fn default_top_k() -> SamplerParam {
    SamplerParam {
        enabled: false,
        value: 40.0,
    }
}

fn default_repetition_penalty() -> SamplerParam {
    SamplerParam {
        enabled: false,
        value: 1.05,
    }
}

fn default_frequency_penalty() -> SamplerParam {
    SamplerParam {
        enabled: false,
        value: 0.0,
    }
}

fn default_presence_penalty() -> SamplerParam {
    SamplerParam {
        enabled: false,
        value: 0.0,
    }
}

fn default_context_length() -> usize {
    16384
}

#[derive(Debug, Clone, Deserialize)]
#[serde(default)]
pub struct GenerationConfig {
    #[serde(alias = "contextLength", default = "default_context_length")]
    pub context_length: usize,
    #[serde(
        alias = "maxTokens",
        default = "default_max_tokens",
        deserialize_with = "de_sampler_enabled"
    )]
    pub max_tokens: SamplerParam,
    #[serde(
        default = "default_temperature",
        deserialize_with = "de_sampler_enabled"
    )]
    pub temperature: SamplerParam,
    #[serde(
        alias = "topP",
        default = "default_top_p",
        deserialize_with = "de_sampler_disabled"
    )]
    pub top_p: SamplerParam,
    #[serde(
        alias = "minP",
        default = "default_min_p",
        deserialize_with = "de_sampler_disabled"
    )]
    pub min_p: SamplerParam,
    #[serde(
        alias = "topK",
        default = "default_top_k",
        deserialize_with = "de_sampler_disabled"
    )]
    pub top_k: SamplerParam,
    #[serde(
        alias = "repetitionPenalty",
        default = "default_repetition_penalty",
        deserialize_with = "de_sampler_disabled"
    )]
    pub repetition_penalty: SamplerParam,
    #[serde(
        alias = "frequencyPenalty",
        default = "default_frequency_penalty",
        deserialize_with = "de_sampler_disabled"
    )]
    pub frequency_penalty: SamplerParam,
    #[serde(
        alias = "presencePenalty",
        default = "default_presence_penalty",
        deserialize_with = "de_sampler_disabled"
    )]
    pub presence_penalty: SamplerParam,
    #[serde(alias = "excludedByModel", default)]
    pub excluded_by_model: HashMap<String, Vec<String>>,
}

impl Default for GenerationConfig {
    fn default() -> Self {
        Self {
            context_length: default_context_length(),
            max_tokens: default_max_tokens(),
            temperature: default_temperature(),
            top_p: default_top_p(),
            min_p: default_min_p(),
            top_k: default_top_k(),
            repetition_penalty: default_repetition_penalty(),
            frequency_penalty: default_frequency_penalty(),
            presence_penalty: default_presence_penalty(),
            excluded_by_model: HashMap::new(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PromptsConfig {
    pub persona: PersonaConfig,
    pub global_system_prompt: String,
    pub use_base_prompt_in_gm: bool,
    pub gm_global_system_prompt: String,
    pub mature_mode_enabled: bool,
    pub mature_prompt: String,
}

impl Default for PromptsConfig {
    fn default() -> Self {
        Self {
            persona: PersonaConfig::default(),
            global_system_prompt: String::new(),
            use_base_prompt_in_gm: false,
            gm_global_system_prompt: String::new(),
            mature_mode_enabled: false,
            mature_prompt: String::new(),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PersonaConfig {
    pub name: String,
    pub description: String,
}

impl Default for PersonaConfig {
    fn default() -> Self {
        Self {
            name: "Вы".to_string(),
            description: String::new(),
        }
    }
}

impl SettingsSnapshot {
    pub fn from_json_value(value: Value) -> Self {
        if value.is_null() {
            return Self::default();
        }
        serde_json::from_value::<SettingsSnapshot>(value).unwrap_or_default()
    }

    pub fn active_profile(&self) -> ApiProfileConfig {
        self.connections
            .profiles
            .iter()
            .find(|p| p.id == self.connections.active_profile_id)
            .or_else(|| self.connections.profiles.first())
            .cloned()
            .unwrap_or_default()
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct ChatCompletionMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ChatCompletionsRequest {
    pub model: String,
    pub messages: Vec<ChatCompletionMessage>,
    pub stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_tokens: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub temperature: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub top_p: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min_p: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub top_k: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub repetition_penalty: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub frequency_penalty: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub presence_penalty: Option<f32>,
}

fn is_param_allowed(
    param: &SamplerParam,
    key: &str,
    supported_parameters: Option<&[String]>,
    excluded: &[String],
) -> bool {
    if !param.enabled {
        return false;
    }
    if excluded.iter().any(|k| k == key) {
        return false;
    }
    if let Some(supported) = supported_parameters {
        return supported.iter().any(|p| p == key);
    }
    true
}

fn resolve_f32(
    param: &SamplerParam,
    key: &str,
    supported_parameters: Option<&[String]>,
    excluded: &[String],
) -> Option<f32> {
    if is_param_allowed(param, key, supported_parameters, excluded) {
        Some(param.value as f32)
    } else {
        None
    }
}

fn resolve_u32(
    param: &SamplerParam,
    key: &str,
    supported_parameters: Option<&[String]>,
    excluded: &[String],
) -> Option<u32> {
    if is_param_allowed(param, key, supported_parameters, excluded) {
        Some(param.value.round().max(0.0) as u32)
    } else {
        None
    }
}

pub fn build_completions_request(
    model_id: String,
    messages: Vec<ChatCompletionMessage>,
    stream: bool,
    generation: &GenerationConfig,
    supported_parameters: Option<&[String]>,
) -> ChatCompletionsRequest {
    let excluded = generation
        .excluded_by_model
        .get(&model_id)
        .map(|v| v.as_slice())
        .unwrap_or(&[]);

    ChatCompletionsRequest {
        model: model_id,
        messages,
        stream,
        max_tokens: resolve_u32(&generation.max_tokens, "max_tokens", supported_parameters, excluded),
        temperature: resolve_f32(&generation.temperature, "temperature", supported_parameters, excluded),
        top_p: resolve_f32(&generation.top_p, "top_p", supported_parameters, excluded),
        min_p: resolve_f32(&generation.min_p, "min_p", supported_parameters, excluded),
        top_k: resolve_u32(&generation.top_k, "top_k", supported_parameters, excluded),
        repetition_penalty: resolve_f32(
            &generation.repetition_penalty,
            "repetition_penalty",
            supported_parameters,
            excluded,
        ),
        frequency_penalty: resolve_f32(
            &generation.frequency_penalty,
            "frequency_penalty",
            supported_parameters,
            excluded,
        ),
        presence_penalty: resolve_f32(
            &generation.presence_penalty,
            "presence_penalty",
            supported_parameters,
            excluded,
        ),
    }
}

pub fn estimate_tokens(text: &str) -> usize {
    let chars = text.chars().count();
    if chars == 0 {
        return 0;
    }
    ((chars as f64) / 3.5).ceil() as usize
}

pub fn normalize_consecutive_assistant_messages(
    messages: Vec<ChatCompletionMessage>,
) -> Vec<ChatCompletionMessage> {
    let mut normalized: Vec<ChatCompletionMessage> = Vec::with_capacity(messages.len());
    for msg in messages {
        if msg.role == "assistant" {
            if let Some(prev) = normalized.last_mut() {
                if prev.role == "assistant" {
                    let trimmed_next = msg.content.trim();
                    if !trimmed_next.is_empty() {
                        if !prev.content.trim().is_empty() {
                            prev.content.push_str("\n\n");
                        }
                        prev.content.push_str(&msg.content);
                    }
                    continue;
                }
            }
        }
        normalized.push(msg);
    }
    normalized
}

pub fn build_continue_scene_remark(
    settings: &SettingsSnapshot,
    is_gm: bool,
    char_name: &str,
) -> String {
    let user_name = settings.prompts.persona.name.trim();
    let effective_user = if user_name.is_empty() {
        "User"
    } else {
        user_name
    };

    let template = if is_gm {
        "[Системная ремарка: {{user}} сейчас воздерживается от реплик и активных действий. Не превращай это в искусственное событие и не заставляй всех обращать на него внимание, если сцена может спокойно идти дальше — просто развивай диалоги между NPC и события вокруг. Исключение: если к {{user}} только что напрямую обратились в упор и ждут ответа, NPC могут естественно отреагировать на его паузу согласно своему характеру. Никогда не пиши реплики, мысли или действия за {{user}}.]"
    } else {
        "[Системная ремарка: {{user}} сейчас молчит и просто наблюдает за происходящим. Естественно продолжай сцену и действия от лица {{char}}, не дописывая реплики, мысли или решения за {{user}}.]"
    };

    apply_macros(template, char_name, effective_user)
}

pub fn append_continue_scene_remark(
    messages: &mut Vec<ChatCompletionMessage>,
    settings: &SettingsSnapshot,
    is_gm: bool,
    char_name: &str,
) {
    messages.push(ChatCompletionMessage {
        role: "user".to_string(),
        content: build_continue_scene_remark(settings, is_gm, char_name),
    });
}

pub fn apply_macros(input: &str, char_name: &str, user_name: &str) -> String {
    if !input.contains("{{") {
        return input.to_string();
    }

    let mut result = String::with_capacity(input.len());
    let mut rest = input;

    while let Some(start) = rest.find("{{") {
        result.push_str(&rest[..start]);
        let after_open = &rest[start + 2..];
        if let Some(end) = after_open.find("}}") {
            let token = &after_open[..end];
            if token.eq_ignore_ascii_case("char") {
                result.push_str(char_name);
            } else if token.eq_ignore_ascii_case("user") {
                result.push_str(user_name);
            } else {
                result.push_str("{{");
                result.push_str(token);
                result.push_str("}}");
            }
            rest = &after_open[end + 2..];
        } else {
            result.push_str(&rest[start..]);
            rest = "";
            break;
        }
    }
    result.push_str(rest);
    result
}

pub fn build_completion_messages(
    settings: &SettingsSnapshot,
    character: Option<&Character>,
    history: &[Message],
) -> Vec<ChatCompletionMessage> {
    let char_name = character
        .map(|c| c.name.as_str())
        .filter(|n| !n.trim().is_empty())
        .unwrap_or("Assistant");
    let user_name = settings.prompts.persona.name.trim();
    let effective_user = if user_name.is_empty() {
        "User"
    } else {
        user_name
    };

    let mut system_blocks: Vec<String> = Vec::new();

    // 1. Global system prompt
    let global_prompt = settings.prompts.global_system_prompt.trim();
    if !global_prompt.is_empty() {
        system_blocks.push(apply_macros(global_prompt, char_name, effective_user));
    }

    // 2. Character system prompt + structured character card block
    if let Some(ch) = character {
        let mut char_parts: Vec<String> = Vec::new();
        if !ch.system_prompt.trim().is_empty() {
            char_parts.push(apply_macros(
                ch.system_prompt.trim(),
                char_name,
                effective_user,
            ));
        }

        let mut card_lines: Vec<String> = Vec::new();
        card_lines.push(format!("Character: {}", ch.name));
        if !ch.description.trim().is_empty() {
            card_lines.push(format!(
                "Description: {}",
                apply_macros(ch.description.trim(), char_name, effective_user)
            ));
        }
        if !ch.personality.trim().is_empty() {
            card_lines.push(format!(
                "Personality: {}",
                apply_macros(ch.personality.trim(), char_name, effective_user)
            ));
        }
        if !ch.scenario.trim().is_empty() {
            card_lines.push(format!(
                "Scenario: {}",
                apply_macros(ch.scenario.trim(), char_name, effective_user)
            ));
        }
        if !ch.example_dialogue.trim().is_empty() {
            card_lines.push(format!(
                "Example Dialogue:\n{}",
                apply_macros(ch.example_dialogue.trim(), char_name, effective_user)
            ));
        }

        if !card_lines.is_empty() {
            char_parts.push(card_lines.join("\n"));
        }

        if !char_parts.is_empty() {
            system_blocks.push(char_parts.join("\n\n"));
        }
    }

    // 3. User persona block
    let persona_desc = settings.prompts.persona.description.trim();
    if !persona_desc.is_empty() || effective_user != "Вы" {
        let mut persona_lines = vec![format!("User: {effective_user}")];
        if !persona_desc.is_empty() {
            persona_lines.push(format!(
                "Persona Description: {}",
                apply_macros(persona_desc, char_name, effective_user)
            ));
        }
        system_blocks.push(persona_lines.join("\n"));
    }

    // 4. Optional 18+ mature style instruction (active across all models when enabled)
    if settings.prompts.mature_mode_enabled {
        let mature_prompt = settings.prompts.mature_prompt.trim();
        if !mature_prompt.is_empty() {
            system_blocks.push(apply_macros(mature_prompt, char_name, effective_user));
        }
    }

    let mut result: Vec<ChatCompletionMessage> = Vec::new();
    let mut system_tokens = 0usize;

    if !system_blocks.is_empty() {
        let combined_system = system_blocks.join("\n\n---\n\n");
        system_tokens = estimate_tokens(&combined_system) + 4;
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: combined_system,
        });
    }

    // Optional post_history_instructions from character card (SillyTavern V2/V3)
    let post_history_msg = character
        .map(|c| c.post_history_instructions.trim())
        .filter(|s| !s.is_empty())
        .map(|s| apply_macros(s, char_name, effective_user));
    let post_history_tokens = post_history_msg
        .as_ref()
        .map(|s| estimate_tokens(s) + 4)
        .unwrap_or(0);

    // 4. Trim history from oldest so system + history + post_history + max_tokens fits context_length
    let max_tokens_reserve = if settings.generation.max_tokens.enabled {
        (settings.generation.max_tokens.value.round().max(0.0) as usize)
            .min(settings.generation.context_length / 2)
    } else {
        1024usize.min(settings.generation.context_length / 2)
    };
    let history_budget = settings
        .generation
        .context_length
        .saturating_sub(max_tokens_reserve)
        .saturating_sub(system_tokens)
        .saturating_sub(post_history_tokens);

    let mut selected_reversed: Vec<ChatCompletionMessage> = Vec::new();
    let mut used_tokens = 0usize;

    for msg in history.iter().rev() {
        let raw_content = msg
            .swipes
            .get(msg.active_swipe)
            .or_else(|| msg.swipes.first())
            .map(|s| s.as_str())
            .unwrap_or("");
        if raw_content.is_empty() {
            continue;
        }

        let content = apply_macros(raw_content, char_name, effective_user);
        let msg_tokens = estimate_tokens(&content) + 4;

        if !selected_reversed.is_empty() && used_tokens + msg_tokens > history_budget {
            break;
        }

        used_tokens += msg_tokens;
        selected_reversed.push(ChatCompletionMessage {
            role: msg.role.clone(),
            content,
        });
    }

    selected_reversed.reverse();
    result.extend(selected_reversed);

    if let Some(post_history) = post_history_msg {
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: post_history,
        });
    }

    normalize_consecutive_assistant_messages(result)
}

#[derive(Debug, Clone)]
pub struct BuiltPrompt {
    pub llm_messages: Vec<ChatCompletionMessage>,
    pub preview: ContextPreview,
}

fn format_world_state_hud(world_state: &WorldState) -> Option<String> {
    let mut lines: Vec<String> = Vec::new();
    if !world_state.current_location_name.trim().is_empty() {
        lines.push(format!(
            "- Текущая локация: {}",
            world_state.current_location_name.trim()
        ));
    }

    let mut time_parts: Vec<&str> = Vec::new();
    if !world_state.date_label.trim().is_empty() {
        time_parts.push(world_state.date_label.trim());
    }
    if !world_state.time_of_day.trim().is_empty() {
        time_parts.push(world_state.time_of_day.trim());
    }
    if !time_parts.is_empty() {
        lines.push(format!("- Время и дата: {}", time_parts.join(", ")));
    }

    if !world_state.protagonist_status.trim().is_empty() {
        lines.push(format!(
            "- Состояние {{{{user}}}}: {}",
            world_state.protagonist_status.trim()
        ));
    }

    let inv: Vec<&str> = world_state
        .inventory
        .iter()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect();
    if !inv.is_empty() {
        lines.push(format!("- Инвентарь: {}", inv.join(", ")));
    }

    let quests: Vec<&str> = world_state
        .active_quests
        .iter()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .collect();
    if !quests.is_empty() {
        lines.push(format!("- Активные цели: {}", quests.join("; ")));
    }

    if lines.is_empty() {
        None
    } else {
        Some(format!("### Состояние мира (HUD)\n{}", lines.join("\n")))
    }
}

fn push_opt_part(parts: &mut Vec<String>, label: &str, value: &Option<String>) {
    if let Some(v) = value.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        parts.push(format!("{label}: {v}"));
    }
}

fn format_relationship_title(dyn_state: &NpcDynamicState) -> String {
    let tone_label = match dyn_state.relationship_tone.trim().to_lowercase().as_str() {
        "hostile" => "враждебное",
        "wary" | "tense" | "secretive" => "настороженное",
        "rival" => "соперничество",
        "fearful" => "опасается / боится",
        "indebted" => "должник / обязан",
        "respectful" => "уважение",
        "friendly" | "warm" => "дружелюбное",
        "ally" => "союзник",
        "affectionate" => "симпатия",
        "romantic" => "влюблённость",
        _ => "нейтральное",
    };
    dyn_state
        .relationship_label
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|lbl| format!("{tone_label} ({lbl})"))
        .unwrap_or_else(|| tone_label.to_string())
}

fn resolve_npc_location_label<'a>(
    entry: &'a CodexEntry,
    dyn_state: &NpcDynamicState,
    location_names: &HashMap<&str, &'a str>,
) -> Option<&'a str> {
    if let Some(loc_id) = dyn_state.current_location_id.as_deref() {
        if let Some(name) = location_names.get(loc_id) {
            return Some(*name);
        }
    }
    entry
        .dynamic_state
        .get("currentLocationName")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
}

fn format_codex_entry(entry: &CodexEntry, location_names: &HashMap<&str, &str>) -> String {
    let type_label = match entry.entry_type.as_str() {
        "npc" => "NPC",
        "location" => "Локация",
        "faction" => "Фракция",
        "item" => "Предмет",
        _ => "Лор",
    };

    let mut tags: Vec<&str> = Vec::new();
    if entry.is_active_in_scene {
        tags.push("В сцене");
    }
    if entry.always_include {
        tags.push("Всегда в контексте");
    }

    let aliases_part = if entry.aliases.is_empty() {
        String::new()
    } else {
        format!(" (альясы: {})", entry.aliases.join(", "))
    };
    let tags_part = if tags.is_empty() {
        String::new()
    } else {
        format!(" [{}]", tags.join(", "))
    };

    let mut lines: Vec<String> = vec![format!(
        "#### {} ({type_label}){aliases_part}{tags_part}",
        entry.name.trim()
    )];

    match entry.entry_type.as_str() {
        "npc" => {
            let st: NpcStaticTraits =
                serde_json::from_value(entry.static_traits.clone()).unwrap_or_default();
            let dyn_state: NpcDynamicState =
                serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();

            let mut profile_parts: Vec<String> = Vec::new();
            push_opt_part(&mut profile_parts, "Роль", &st.role);
            push_opt_part(&mut profile_parts, "Пол", &st.gender);
            push_opt_part(&mut profile_parts, "Возраст", &st.age);
            push_opt_part(&mut profile_parts, "Рост", &st.height);
            push_opt_part(&mut profile_parts, "Телосложение", &st.build);
            push_opt_part(&mut profile_parts, "Волосы", &st.hair);
            push_opt_part(&mut profile_parts, "Глаза", &st.eyes);
            push_opt_part(&mut profile_parts, "Особые приметы", &st.distinctive_features);
            if !profile_parts.is_empty() {
                lines.push(format!("- Внешность и профиль: {}", profile_parts.join("; ")));
            }
            if let Some(voice) = st
                .voice_and_manner
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Речь и манеры: {voice}"));
            }
            let facts: Vec<&str> = st
                .facts
                .iter()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if !facts.is_empty() {
                lines.push(format!("- Ключевые факты: {}", facts.join("; ")));
            }

            let rel_title = format_relationship_title(&dyn_state);
            let rel_note = dyn_state.relationship_note.trim();
            if !rel_note.is_empty() {
                lines.push(format!("- Отношение к {{{{user}}}}: {rel_title} — {rel_note}"));
            } else if dyn_state.relationship_tone != "neutral" || dyn_state.relationship_label.is_some() {
                lines.push(format!("- Отношение к {{{{user}}}}: {rel_title}"));
            }

            let is_transient_stale =
                normalize_status_persistence(Some(&dyn_state.status_persistence)) == "transient"
                    && dyn_state.status_stale;
            if let Some(loc_name) = resolve_npc_location_label(entry, &dyn_state, location_names) {
                if is_transient_stale {
                    lines.push(format!("- Локация: последний раз видели в: {loc_name}"));
                } else {
                    lines.push(format!("- Текущая локация: {loc_name}"));
                }
            }

            if dyn_state
                .status
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .is_some()
            {
                lines.push(format!("- Статус: {}", format_effective_npc_status(&dyn_state)));
            }
            if let Some(goal) = dyn_state
                .current_goal
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Текущая цель: {goal}"));
            }
            if !dyn_state.last_encounter_summary.trim().is_empty() {
                lines.push(format!(
                    "- Итог последней встречи: {}",
                    dyn_state.last_encounter_summary.trim()
                ));
            }
        }
        "location" => {
            let st: LocationStaticTraits =
                serde_json::from_value(entry.static_traits.clone()).unwrap_or_default();
            let dyn_state: LocationDynamicState =
                serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();

            let mut loc_meta: Vec<String> = Vec::new();
            push_opt_part(&mut loc_meta, "Регион", &st.region);
            push_opt_part(&mut loc_meta, "Атмосфера", &st.atmosphere);
            if !loc_meta.is_empty() {
                lines.push(format!("- Детали: {}", loc_meta.join("; ")));
            }
            if !st.description.trim().is_empty() {
                lines.push(format!("- Описание: {}", st.description.trim()));
            }
            let landmarks: Vec<&str> = st
                .landmarks
                .iter()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if !landmarks.is_empty() {
                lines.push(format!("- Ориентиры: {}", landmarks.join(", ")));
            }
            if let Some(cond) = dyn_state
                .current_condition
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Текущая обстановка: {cond}"));
            }
            if let Some(events) = dyn_state
                .latest_events
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Последние события: {events}"));
            }
        }
        _ => {
            let st: GenericStaticTraits =
                serde_json::from_value(entry.static_traits.clone()).unwrap_or_default();
            if !st.summary.trim().is_empty() {
                lines.push(format!("- Описание: {}", st.summary.trim()));
            }
            let facts: Vec<&str> = st
                .facts
                .iter()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if !facts.is_empty() {
                lines.push(format!("- Факты: {}", facts.join("; ")));
            }
            if let Some(obj) = entry.dynamic_state.as_object() {
                for (k, v) in obj {
                    if let Some(s) = v.as_str().map(str::trim).filter(|s| !s.is_empty()) {
                        lines.push(format!("- {k}: {s}"));
                    }
                }
            }
        }
    }

    if !entry.secret_notes.trim().is_empty() {
        lines.push(format!(
            "[GM SECRET — скрыто от игрока]: {}",
            entry.secret_notes.trim()
        ));
    }

    lines.join("\n")
}

fn clean_single_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn format_offscreen_radar_line(entry: &CodexEntry) -> String {
    let st: NpcStaticTraits =
        serde_json::from_value(entry.static_traits.clone()).unwrap_or_default();
    let dyn_state: NpcDynamicState =
        serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();

    let mut summary_traits: Vec<String> = Vec::new();
    for raw in [
        st.role.as_deref(),
        st.age.as_deref(),
        st.hair.as_deref(),
        st.eyes.as_deref(),
        st.distinctive_features.as_deref(),
    ] {
        if let Some(cleaned) = raw.map(clean_single_line).filter(|s| !s.is_empty()) {
            summary_traits.push(cleaned);
            if summary_traits.len() >= 3 {
                break;
            }
        }
    }

    let paren_part = if summary_traits.is_empty() {
        String::new()
    } else {
        format!(" ({})", summary_traits.join(", "))
    };

    let mut segments: Vec<String> = Vec::new();
    if dyn_state
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .is_some()
    {
        segments.push(format!("статус: {}", format_effective_npc_status(&dyn_state)));
    }
    if dyn_state.relationship_tone != "neutral"
        || dyn_state
            .relationship_label
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .is_some()
    {
        segments.push(format!("отношение: {}", format_relationship_title(&dyn_state)));
    }
    if let Some(goal) = dyn_state
        .current_goal
        .as_deref()
        .map(clean_single_line)
        .filter(|s| !s.is_empty())
    {
        segments.push(format!("цель: {goal}"));
    }
    let secret = clean_single_line(&entry.secret_notes);
    if !secret.is_empty() {
        segments.push(format!("[GM SECRET]: {secret}"));
    }

    format!(
        "- {}{}: {}",
        entry.name.trim(),
        paren_part,
        segments.join(" | ")
    )
}

fn contains_word_ignore_case(haystack: &str, needle: &str) -> bool {
    let needle_lower = needle.trim().to_lowercase();
    if needle_lower.is_empty() {
        return false;
    }
    let hay_chars: Vec<char> = haystack.to_lowercase().chars().collect();
    let needle_chars: Vec<char> = needle_lower.chars().collect();
    let nlen = needle_chars.len();
    if nlen == 0 || nlen > hay_chars.len() {
        return false;
    }
    for start in 0..=(hay_chars.len() - nlen) {
        if hay_chars[start..start + nlen] == needle_chars[..] {
            let left_ok = start == 0 || !hay_chars[start - 1].is_alphanumeric();
            let right_ok =
                start + nlen == hay_chars.len() || !hay_chars[start + nlen].is_alphanumeric();
            if left_ok && right_ok {
                return true;
            }
        }
    }
    false
}

fn entry_mention_rank(entry: &CodexEntry, recent_messages_newest_first: &[String]) -> Option<usize> {
    let mut terms: Vec<&str> = Vec::new();
    let name = entry.name.trim();
    if !name.is_empty() {
        terms.push(name);
    }
    for alias in &entry.aliases {
        let al = alias.trim();
        if al.chars().count() >= 2 {
            terms.push(al);
        }
    }
    if terms.is_empty() {
        return None;
    }

    for (rank, msg_text) in recent_messages_newest_first.iter().enumerate() {
        if terms
            .iter()
            .any(|term| contains_word_ignore_case(msg_text, term))
        {
            return Some(rank);
        }
    }
    None
}

pub fn build_standard_preview(
    settings: &SettingsSnapshot,
    character: Option<&Character>,
    history: &[Message],
) -> ContextPreview {
    let msgs = build_completion_messages(settings, character, history);
    let mut blocks: Vec<ContextPreviewBlock> = Vec::new();
    let mut history_texts: Vec<String> = Vec::new();
    let mut history_count = 0usize;

    let has_post_history = character
        .map(|c| !c.post_history_instructions.trim().is_empty())
        .unwrap_or(false);

    let total_msgs = msgs.len();
    for (idx, msg) in msgs.iter().enumerate() {
        let is_first_system = idx == 0 && msg.role == "system";
        let is_post_history = has_post_history && idx + 1 == total_msgs && msg.role == "system";

        if is_first_system {
            blocks.push(ContextPreviewBlock {
                id: "standard_system".to_string(),
                label: "Системный промпт и карточка".to_string(),
                category: "system".to_string(),
                estimated_tokens: estimate_tokens(&msg.content) + 4,
                item_count: 1,
                content: msg.content.clone(),
            });
        } else if is_post_history {
            if !history_texts.is_empty() {
                let joined = history_texts.join("\n\n");
                blocks.push(ContextPreviewBlock {
                    id: "standard_history".to_string(),
                    label: "История диалога".to_string(),
                    category: "history".to_string(),
                    estimated_tokens: estimate_tokens(&joined) + history_count * 4,
                    item_count: history_count,
                    content: joined,
                });
                history_texts.clear();
                history_count = 0;
            }
            blocks.push(ContextPreviewBlock {
                id: "post_history".to_string(),
                label: "Post-History инструкции".to_string(),
                category: "system".to_string(),
                estimated_tokens: estimate_tokens(&msg.content) + 4,
                item_count: 1,
                content: msg.content.clone(),
            });
        } else {
            history_count += 1;
            history_texts.push(format!("[{}]: {}", msg.role, msg.content));
        }
    }

    if !history_texts.is_empty() {
        let joined = history_texts.join("\n\n");
        blocks.push(ContextPreviewBlock {
            id: "standard_history".to_string(),
            label: "История диалога".to_string(),
            category: "history".to_string(),
            estimated_tokens: estimate_tokens(&joined) + history_count * 4,
            item_count: history_count,
            content: joined,
        });
    }

    let total_estimated_tokens = blocks.iter().map(|b| b.estimated_tokens).sum();
    ContextPreview {
        total_estimated_tokens,
        context_limit: settings.generation.context_length,
        blocks,
    }
}

pub fn build_gm_prompt(
    settings: &SettingsSnapshot,
    chat_title: &str,
    gm_config: &GmConfig,
    world_state: &WorldState,
    gm_scratchpad: &str,
    scenes: &[Scene],
    codex_entries: &[CodexEntry],
    history: &[Message],
) -> BuiltPrompt {
    let char_name = if chat_title.trim().is_empty() {
        "ГМ"
    } else {
        chat_title.trim()
    };
    let user_name = settings.prompts.persona.name.trim();
    let effective_user = if user_name.is_empty() {
        "User"
    } else {
        user_name
    };

    let mut result: Vec<ChatCompletionMessage> = Vec::new();
    let mut preview_blocks: Vec<ContextPreviewBlock> = Vec::new();
    let mut fixed_tokens = 0usize;

    // 1. System (Core): optional base prompt (when use_base_prompt_in_gm), GM global prompt,
    // campaign systemPrompt, UserPersona, enabled hiddenRules, optional 18+ prompt, GM craft notes
    let mut core_blocks: Vec<String> = Vec::new();

    if settings.prompts.use_base_prompt_in_gm {
        let global_prompt = settings.prompts.global_system_prompt.trim();
        if !global_prompt.is_empty() {
            core_blocks.push(apply_macros(global_prompt, char_name, effective_user));
        }
    }

    let gm_global_prompt = settings.prompts.gm_global_system_prompt.trim();
    if !gm_global_prompt.is_empty() {
        core_blocks.push(apply_macros(gm_global_prompt, char_name, effective_user));
    }

    if !gm_config.system_prompt.trim().is_empty() {
        core_blocks.push(apply_macros(
            gm_config.system_prompt.trim(),
            char_name,
            effective_user,
        ));
    }

    let persona_desc = settings.prompts.persona.description.trim();
    if !persona_desc.is_empty() || effective_user != "Вы" {
        let mut persona_lines = vec![format!("User: {effective_user}")];
        if !persona_desc.is_empty() {
            persona_lines.push(format!(
                "Persona Description: {}",
                apply_macros(persona_desc, char_name, effective_user)
            ));
        }
        core_blocks.push(persona_lines.join("\n"));
    }

    let active_rules: Vec<String> = gm_config
        .hidden_rules
        .iter()
        .filter(|r| r.enabled && !r.content.trim().is_empty())
        .map(|r| {
            format!(
                "- {}: {}",
                apply_macros(r.title.trim(), char_name, effective_user),
                apply_macros(r.content.trim(), char_name, effective_user)
            )
        })
        .collect();

    if !active_rules.is_empty() {
        core_blocks.push(format!(
            "### Скрытые правила Мастера\n{}",
            active_rules.join("\n")
        ));
    }

    if settings.prompts.mature_mode_enabled {
        let mature_prompt = settings.prompts.mature_prompt.trim();
        if !mature_prompt.is_empty() {
            core_blocks.push(apply_macros(mature_prompt, char_name, effective_user));
        }
    }

    core_blocks.push(
        "### Внутренние режиссёрские приёмы Мастера (скрыто от игрока)\n\
- Визуальные якоря: при первом появлении значимого NPC естественно вплетай в литературный текст 2–3 конкретные детали внешности или манеры держаться (возраст, волосы/глаза, одежда, характерная мелочь), без сухих списков.\n\
- Скрытый слой `<gm_secrets>`: если в сцене появляется новый значимый NPC, меняется его тайная мотивация или за кадром зарождается скрытая интрига/угроза, опционально допиши в самом конце ответа закрытый блок:\n\
<gm_secrets>\n\
[NPC: Имя] Короткий скрытый мотив, секрет или истинная цель.\n\
[Мир] Скрытое событие или угроза за кадром (если есть).\n\
</gm_secrets>\n\
Игрок этот блок не видит. Пиши `<gm_secrets>` ТОЛЬКО когда реально появилось что-то новое (не добавляй на каждый ход ради галочки)."
            .to_string(),
    );

    if !core_blocks.is_empty() {
        let core_text = core_blocks.join("\n\n---\n\n");
        let tokens = estimate_tokens(&core_text) + 4;
        fixed_tokens += tokens;
        preview_blocks.push(ContextPreviewBlock {
            id: "core_system".to_string(),
            label: "Системный промпт и правила".to_string(),
            category: "system".to_string(),
            estimated_tokens: tokens,
            item_count: core_blocks.len(),
            content: core_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: core_text,
        });
    }

    // 2. System (World State HUD)
    if let Some(raw_hud) = format_world_state_hud(world_state) {
        let hud_text = apply_macros(&raw_hud, char_name, effective_user);
        let tokens = estimate_tokens(&hud_text) + 4;
        fixed_tokens += tokens;
        preview_blocks.push(ContextPreviewBlock {
            id: "world_state".to_string(),
            label: "Состояние мира (HUD)".to_string(),
            category: "world_state".to_string(),
            estimated_tokens: tokens,
            item_count: 1,
            content: hud_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: hud_text,
        });
    }

    // 3. Three-tier Codex LOD (Active Cast -> Auto-Mention -> Off-Screen Radar)
    let location_names: HashMap<&str, &str> = codex_entries
        .iter()
        .filter(|e| e.entry_type == "location")
        .map(|e| (e.id.as_str(), e.name.trim()))
        .collect();
    let mut included_ids: HashSet<String> = HashSet::new();

    // Layer 1: Active Cast & Always Include & Current Location
    let active_codex: Vec<&CodexEntry> = codex_entries
        .iter()
        .filter(|entry| {
            entry.is_active_in_scene
                || entry.always_include
                || world_state
                    .current_location_id
                    .as_deref()
                    .map(|loc_id| loc_id == entry.id.as_str())
                    .unwrap_or(false)
        })
        .collect();

    for entry in &active_codex {
        included_ids.insert(entry.id.clone());
    }

    if !active_codex.is_empty() {
        let formatted_entries: Vec<String> = active_codex
            .iter()
            .map(|entry| {
                apply_macros(
                    &format_codex_entry(entry, &location_names),
                    char_name,
                    effective_user,
                )
            })
            .collect();
        let codex_text = format!(
            "### Активный каст и лор (Живой Кодекс)\n\n{}",
            formatted_entries.join("\n\n")
        );
        let tokens = estimate_tokens(&codex_text) + 4;
        fixed_tokens += tokens;
        preview_blocks.push(ContextPreviewBlock {
            id: "codex_lore".to_string(),
            label: "Активная сцена (Active Cast)".to_string(),
            category: "lore".to_string(),
            estimated_tokens: tokens,
            item_count: active_codex.len(),
            content: codex_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: codex_text,
        });
    }

    // Layer 2: Auto-Mention Trigger (last 3 non-muted, non-OOC messages, max 6 entries)
    let recent_for_mentions: Vec<String> = history
        .iter()
        .rev()
        .filter(|m| m.context_flag != "muted" && m.context_flag != "ooc")
        .filter_map(|m| {
            m.swipes
                .get(m.active_swipe)
                .or_else(|| m.swipes.first())
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .map(|s| apply_macros(s, char_name, effective_user))
        })
        .take(3)
        .collect();

    let mut mentioned_entries: Vec<(usize, &CodexEntry)> = if !recent_for_mentions.is_empty() {
        codex_entries
            .iter()
            .filter(|entry| !included_ids.contains(&entry.id))
            .filter_map(|entry| {
                entry_mention_rank(entry, &recent_for_mentions).map(|rank| (rank, entry))
            })
            .collect()
    } else {
        Vec::new()
    };

    mentioned_entries.sort_by(|a, b| {
        a.0.cmp(&b.0)
            .then_with(|| b.1.updated_at.cmp(&a.1.updated_at))
            .then_with(|| a.1.name.cmp(&b.1.name))
    });
    mentioned_entries.truncate(6);

    for (_, entry) in &mentioned_entries {
        included_ids.insert(entry.id.clone());
    }

    if !mentioned_entries.is_empty() {
        let formatted_mentions: Vec<String> = mentioned_entries
            .iter()
            .map(|(_, entry)| {
                apply_macros(
                    &format_codex_entry(entry, &location_names),
                    char_name,
                    effective_user,
                )
            })
            .collect();
        let mentions_text = format!(
            "### Упомянуто в разговоре / на расстоянии (не обязательно находятся физически рядом)\n\n{}",
            formatted_mentions.join("\n\n")
        );
        let tokens = estimate_tokens(&mentions_text) + 4;
        fixed_tokens += tokens;
        preview_blocks.push(ContextPreviewBlock {
            id: "codex_auto_mention".to_string(),
            label: format!("Авто-подхват по упоминанию ({})", mentioned_entries.len()),
            category: "lore_mentions".to_string(),
            estimated_tokens: tokens,
            item_count: mentioned_entries.len(),
            content: mentions_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: mentions_text,
        });
    }

    // Layer 3: Off-Screen Radar (remaining NPCs with currentGoal or secret_notes, max 20)
    let mut radar_npcs: Vec<&CodexEntry> = codex_entries
        .iter()
        .filter(|entry| !included_ids.contains(&entry.id) && entry.entry_type == "npc")
        .filter(|entry| {
            let dyn_state: NpcDynamicState =
                serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();
            let has_goal = dyn_state
                .current_goal
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .is_some();
            let has_secret = !entry.secret_notes.trim().is_empty();
            has_goal || has_secret
        })
        .collect();

    radar_npcs.sort_by(|a, b| {
        b.updated_at
            .cmp(&a.updated_at)
            .then_with(|| a.name.cmp(&b.name))
    });
    radar_npcs.truncate(20);

    if !radar_npcs.is_empty() {
        let radar_lines: Vec<String> = radar_npcs
            .iter()
            .map(|entry| {
                apply_macros(
                    &format_offscreen_radar_line(entry),
                    char_name,
                    effective_user,
                )
            })
            .collect();
        let radar_text = format!(
            "### Закадровый радар (NPC вне сцены с активными целями или тайнами — могут вмешаться, прислать весть или появиться позже)\n{}",
            radar_lines.join("\n")
        );
        let tokens = estimate_tokens(&radar_text) + 4;
        fixed_tokens += tokens;
        preview_blocks.push(ContextPreviewBlock {
            id: "codex_offscreen_radar".to_string(),
            label: format!("Закадровый радар ({})", radar_npcs.len()),
            category: "lore_radar".to_string(),
            estimated_tokens: tokens,
            item_count: radar_npcs.len(),
            content: radar_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: radar_text,
        });
    }

    // 4. System (Folded Scenes): context_mode == "summary" sorted by order_index ASC
    let mut sorted_scenes: Vec<&Scene> = scenes.iter().collect();
    sorted_scenes.sort_by_key(|s| s.order_index);

    let summary_lines: Vec<String> = sorted_scenes
        .iter()
        .filter(|s| s.context_mode == "summary" && !s.summary.trim().is_empty())
        .map(|s| {
            format!(
                "- [Сцена {}: {}]: {}",
                s.order_index,
                apply_macros(s.title.trim(), char_name, effective_user),
                apply_macros(s.summary.trim(), char_name, effective_user)
            )
        })
        .collect();

    if !summary_lines.is_empty() {
        let folded_text = format!(
            "### Хронология прошлых сцен\n{}",
            summary_lines.join("\n")
        );
        let tokens = estimate_tokens(&folded_text) + 4;
        fixed_tokens += tokens;
        preview_blocks.push(ContextPreviewBlock {
            id: "folded_scenes".to_string(),
            label: "Сводки прошлых сцен".to_string(),
            category: "scenes".to_string(),
            estimated_tokens: tokens,
            item_count: summary_lines.len(),
            content: folded_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: folded_text,
        });
    }

    // Collect unsynced hidden notes from recent messages so GM remembers fresh secrets until Archivist syncs
    let cursor_pos = gm_config
        .last_archived_message_id
        .as_deref()
        .and_then(|cid| history.iter().position(|m| m.id == cid));
    let recent_slice = match cursor_pos {
        Some(pos) => &history[pos + 1..],
        None => history,
    };
    let unsynced_notes: Vec<String> = recent_slice
        .iter()
        .filter(|m| m.context_flag != "muted")
        .filter_map(|m| {
            m.gm_hidden_notes
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| apply_macros(s, char_name, effective_user))
        })
        .collect();

    // Precompute GM Scratchpad + unsynced hidden notes token budget so it always fits at the end
    let mut trailing_secret_sections: Vec<String> = Vec::new();
    if !unsynced_notes.is_empty() {
        trailing_secret_sections.push(format!(
            "### Несинхронизированные тайны недавних ходов (скрыто от игрока)\n{}",
            unsynced_notes.join("\n\n")
        ));
    }
    if !gm_scratchpad.trim().is_empty() {
        trailing_secret_sections.push(format!(
            "### Заметки за ширмой (GM Scratchpad — секретные планы Мастера)\n{}",
            apply_macros(gm_scratchpad.trim(), char_name, effective_user)
        ));
    }
    let scratchpad_text = if trailing_secret_sections.is_empty() {
        None
    } else {
        Some(trailing_secret_sections.join("\n\n"))
    };
    let scratchpad_tokens = scratchpad_text
        .as_ref()
        .map(|s| estimate_tokens(s) + 4)
        .unwrap_or(0);
    fixed_tokens += scratchpad_tokens;

    // Map scene_id -> context_mode
    let scene_modes: HashMap<&str, &str> = scenes
        .iter()
        .map(|s| (s.id.as_str(), s.context_mode.as_str()))
        .collect();

    // Separate pinned messages in folded scenes vs active/full history messages
    let mut folded_pinned_lines: Vec<String> = Vec::new();
    let mut active_candidates: Vec<(usize, &Message, String)> = Vec::new();

    for (idx, msg) in history.iter().enumerate() {
        let raw_content = msg
            .swipes
            .get(msg.active_swipe)
            .or_else(|| msg.swipes.first())
            .map(|s| s.as_str())
            .unwrap_or("");
        if raw_content.trim().is_empty() {
            continue;
        }

        let scene_mode = msg
            .scene_id
            .as_deref()
            .and_then(|sid| scene_modes.get(sid).copied())
            .unwrap_or("full");

        if msg.context_flag == "muted" {
            continue;
        }

        let macro_text = apply_macros(raw_content, char_name, effective_user);

        if scene_mode == "summary" || scene_mode == "muted" {
            if msg.context_flag == "pinned" {
                folded_pinned_lines.push(format!("- [{}]: {}", msg.role, macro_text));
            }
            continue;
        }

        if msg.context_flag == "ooc" {
            if msg.ooc_ttl.unwrap_or(0) <= 0 {
                continue;
            }
            let wrapped = format!(
                "[OOC / Режиссёрская правка — учти в ближайшем ответе, не ломая повествование]: {macro_text}"
            );
            active_candidates.push((idx, msg, wrapped));
        } else {
            active_candidates.push((idx, msg, macro_text));
        }
    }

    let folded_pinned_tokens = if folded_pinned_lines.is_empty() {
        0
    } else {
        estimate_tokens(&folded_pinned_lines.join("\n")) + 16
    };

    let max_tokens_reserve = if settings.generation.max_tokens.enabled {
        (settings.generation.max_tokens.value.round().max(0.0) as usize)
            .min(settings.generation.context_length / 2)
    } else {
        1024usize.min(settings.generation.context_length / 2)
    };

    let history_budget = settings
        .generation
        .context_length
        .saturating_sub(max_tokens_reserve)
        .saturating_sub(fixed_tokens)
        .saturating_sub(folded_pinned_tokens);

    let mut kept_indices: std::collections::HashSet<usize> = std::collections::HashSet::new();
    let mut used_history_tokens = 0usize;

    for (idx, _msg, content) in active_candidates.iter().rev() {
        let msg_tokens = estimate_tokens(content) + 4;
        if !kept_indices.is_empty() && used_history_tokens + msg_tokens > history_budget {
            break;
        }
        used_history_tokens += msg_tokens;
        kept_indices.insert(*idx);
    }

    let mut overflow_pinned_lines: Vec<String> = Vec::new();
    for (idx, msg, content) in &active_candidates {
        if msg.context_flag == "pinned" && !kept_indices.contains(idx) {
            overflow_pinned_lines.push(format!("- [{}]: {}", msg.role, content));
        }
    }
    let mut combined_pinned = folded_pinned_lines;
    combined_pinned.extend(overflow_pinned_lines);

    // 5. System (Pinned Anchors)
    if !combined_pinned.is_empty() {
        let pinned_text = format!(
            "### Закреплённые опорные события\n{}",
            combined_pinned.join("\n")
        );
        let tokens = estimate_tokens(&pinned_text) + 4;
        preview_blocks.push(ContextPreviewBlock {
            id: "pinned_anchors".to_string(),
            label: "Закреплённые сообщения".to_string(),
            category: "pinned".to_string(),
            estimated_tokens: tokens,
            item_count: combined_pinned.len(),
            content: pinned_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: pinned_text,
        });
    }

    // 6. History (Active & Full Scenes)
    let mut history_preview_lines: Vec<String> = Vec::new();
    let mut history_msg_count = 0usize;
    let mut history_tokens_total = 0usize;

    for (idx, msg, content) in active_candidates {
        if kept_indices.contains(&idx) {
            history_tokens_total += estimate_tokens(&content) + 4;
            history_msg_count += 1;
            history_preview_lines.push(format!("[{}]: {}", msg.role, content));
            result.push(ChatCompletionMessage {
                role: msg.role.clone(),
                content,
            });
        }
    }

    if history_msg_count > 0 {
        preview_blocks.push(ContextPreviewBlock {
            id: "active_history".to_string(),
            label: "История активных сцен".to_string(),
            category: "history".to_string(),
            estimated_tokens: history_tokens_total,
            item_count: history_msg_count,
            content: history_preview_lines.join("\n\n"),
        });
    }

    // 7. System (GM Scratchpad) as final block right before generation
    if let Some(scratch_text) = scratchpad_text {
        preview_blocks.push(ContextPreviewBlock {
            id: "gm_scratchpad".to_string(),
            label: "Ширма ГМа (Scratchpad)".to_string(),
            category: "scratchpad".to_string(),
            estimated_tokens: scratchpad_tokens,
            item_count: 1,
            content: scratch_text.clone(),
        });
        result.push(ChatCompletionMessage {
            role: "system".to_string(),
            content: scratch_text,
        });
    }

    let total_estimated_tokens = preview_blocks.iter().map(|b| b.estimated_tokens).sum();

    BuiltPrompt {
        llm_messages: normalize_consecutive_assistant_messages(result),
        preview: ContextPreview {
            total_estimated_tokens,
            context_limit: settings.generation.context_length,
            blocks: preview_blocks,
        },
    }
}

fn format_story_codex_entry(
    entry: &CodexEntry,
    location_names: &HashMap<&str, &str>,
) -> String {
    let type_label = match entry.entry_type.as_str() {
        "npc" => "Персонаж",
        "location" => "Локация",
        "faction" => "Фракция",
        "item" => "Предмет",
        _ => "Лор",
    };

    let mut tags: Vec<&str> = Vec::new();
    if entry.is_active_in_scene {
        tags.push("В главе");
    }
    if entry.always_include {
        tags.push("Всегда в контексте");
    }

    let aliases_part = if entry.aliases.is_empty() {
        String::new()
    } else {
        format!(" (альясы: {})", entry.aliases.join(", "))
    };
    let tags_part = if tags.is_empty() {
        String::new()
    } else {
        format!(" [{}]", tags.join(", "))
    };

    let mut lines: Vec<String> = vec![format!(
        "#### {} ({type_label}){aliases_part}{tags_part}",
        entry.name.trim()
    )];

    match entry.entry_type.as_str() {
        "npc" => {
            let st: NpcStaticTraits =
                serde_json::from_value(entry.static_traits.clone()).unwrap_or_default();
            let dyn_state: NpcDynamicState =
                serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();

            let mut profile_parts: Vec<String> = Vec::new();
            push_opt_part(&mut profile_parts, "Роль", &st.role);
            push_opt_part(&mut profile_parts, "Пол", &st.gender);
            push_opt_part(&mut profile_parts, "Возраст", &st.age);
            push_opt_part(&mut profile_parts, "Рост", &st.height);
            push_opt_part(&mut profile_parts, "Телосложение", &st.build);
            push_opt_part(&mut profile_parts, "Волосы", &st.hair);
            push_opt_part(&mut profile_parts, "Глаза", &st.eyes);
            push_opt_part(&mut profile_parts, "Особые приметы", &st.distinctive_features);
            if !profile_parts.is_empty() {
                lines.push(format!("- Внешность и профиль: {}", profile_parts.join("; ")));
            }
            if let Some(voice) = st
                .voice_and_manner
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Речь и манеры: {voice}"));
            }
            let facts: Vec<&str> = st
                .facts
                .iter()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if !facts.is_empty() {
                lines.push(format!("- Ключевые факты: {}", facts.join("; ")));
            }

            let is_transient_stale =
                normalize_status_persistence(Some(&dyn_state.status_persistence)) == "transient"
                    && dyn_state.status_stale;
            if let Some(loc_name) = resolve_npc_location_label(entry, &dyn_state, location_names) {
                if is_transient_stale {
                    lines.push(format!("- Локация: последний раз видели в: {loc_name}"));
                } else {
                    lines.push(format!("- Текущая локация: {loc_name}"));
                }
            }

            if dyn_state
                .status
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .is_some()
            {
                lines.push(format!("- Статус: {}", format_effective_npc_status(&dyn_state)));
            }
            if let Some(goal) = dyn_state
                .current_goal
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Текущая цель: {goal}"));
            }
            if !dyn_state.last_encounter_summary.trim().is_empty() {
                lines.push(format!(
                    "- Недавние события: {}",
                    dyn_state.last_encounter_summary.trim()
                ));
            }
        }
        "location" => {
            let st: LocationStaticTraits =
                serde_json::from_value(entry.static_traits.clone()).unwrap_or_default();
            let dyn_state: LocationDynamicState =
                serde_json::from_value(entry.dynamic_state.clone()).unwrap_or_default();

            let mut loc_meta: Vec<String> = Vec::new();
            push_opt_part(&mut loc_meta, "Регион", &st.region);
            push_opt_part(&mut loc_meta, "Атмосфера", &st.atmosphere);
            if !loc_meta.is_empty() {
                lines.push(format!("- Детали: {}", loc_meta.join("; ")));
            }
            if !st.description.trim().is_empty() {
                lines.push(format!("- Описание: {}", st.description.trim()));
            }
            let landmarks: Vec<&str> = st
                .landmarks
                .iter()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if !landmarks.is_empty() {
                lines.push(format!("- Ориентиры: {}", landmarks.join(", ")));
            }
            if let Some(cond) = dyn_state
                .current_condition
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Текущая обстановка: {cond}"));
            }
            if let Some(events) = dyn_state
                .latest_events
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                lines.push(format!("- Последние события: {events}"));
            }
        }
        _ => {
            let st: GenericStaticTraits =
                serde_json::from_value(entry.static_traits.clone()).unwrap_or_default();
            if !st.summary.trim().is_empty() {
                lines.push(format!("- Описание: {}", st.summary.trim()));
            }
            let facts: Vec<&str> = st
                .facts
                .iter()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .collect();
            if !facts.is_empty() {
                lines.push(format!("- Факты: {}", facts.join("; ")));
            }
            if let Some(obj) = entry.dynamic_state.as_object() {
                for (k, v) in obj {
                    if let Some(s) = v.as_str().map(str::trim).filter(|s| !s.is_empty()) {
                        lines.push(format!("- {k}: {s}"));
                    }
                }
            }
        }
    }

    if !entry.secret_notes.trim().is_empty() {
        lines.push(format!(
            "- Скрытые мотивы и подтекст: {}",
            entry.secret_notes.trim()
        ));
    }

    lines.join("\n")
}

fn resolve_story_pov_entry<'a>(
    story_config: &StoryConfig,
    active_scene: Option<&Scene>,
    codex_entries: &'a [CodexEntry],
) -> Option<&'a CodexEntry> {
    let target_id: Option<&str> = match active_scene {
        Some(scene) => match scene.pov_mode.as_deref() {
            Some("omniscient") => None,
            Some("focal") => scene.pov_entry_id.as_deref(),
            _ => scene
                .pov_entry_id
                .as_deref()
                .or(story_config.default_pov_entry_id.as_deref()),
        },
        None => story_config.default_pov_entry_id.as_deref(),
    };

    let entry_id = target_id.map(str::trim).filter(|s| !s.is_empty())?;
    codex_entries.iter().find(|e| e.id == entry_id)
}

#[derive(Debug, Clone, Copy, Default)]
pub struct StoryInfillContext<'a> {
    pub prefix_text: &'a str,
    pub suffix_text: &'a str,
}

fn build_story_task_instruction(
    turn_mode: StoryTurnMode,
    author_draft: Option<&str>,
    chapter_is_empty: bool,
    suffix_text: Option<&str>,
) -> String {
    let cleaned_draft = author_draft.map(str::trim).filter(|s| !s.is_empty());
    let cleaned_suffix = suffix_text.map(str::trim).filter(|s| !s.is_empty());

    let suffix_block = cleaned_suffix
        .map(|suf| {
            let truncated: String = suf.chars().take(3200).collect();
            format!(
                "\n\n[Ориентир: текст главы ПОСЛЕ этого места — НЕ повторяй его, лишь обеспечь плавный смысловой и стилистический переход к нему]:\n{truncated}"
            )
        })
        .unwrap_or_default();

    let infill_hint = if cleaned_suffix.is_some() {
        " Ты редактируешь фрагмент в середине главы: напиши ТОЛЬКО заменяющий отрывок, который плавно свяжет текст ДО с текстом ПОСЛЕ, не повторяя ни предыдущие, ни последующие абзацы."
    } else {
        ""
    };

    match (turn_mode, cleaned_draft) {
        (StoryTurnMode::Polish, Some(draft)) => format!(
            "[Задание: Только отшлифовать]\n\
            Литературно перепиши следующий набросок соавтора в стиле книги: выстрой ритм, выразительные детали, пластику и язык тела, бережно сохраняя смысл, интонацию и удачные формулировки прямой речи.\n\
            Работай строго в пределах событий этого наброска — не додумывай новых сюжетных поворотов за его границами. Если в Стилевом паспорте или наброске заданы требования к детализации и объёму, следуй им.{infill_hint}\n\
            Начинай ответ сразу с художественного текста, без комментариев и повторения уже написанного.\n\n\
            Набросок соавтора:\n{draft}{suffix_block}"
        ),
        (StoryTurnMode::Weave, Some(draft)) => {
            if chapter_is_empty && cleaned_suffix.is_none() {
                format!(
                    "[Задание: Вплести и написать — открытие главы]\n\
                    Открой главу, превратив следующий набросок/план соавтора в цельную, выразительную художественную прозу в стиле книги. Бережно сохрани смысл, интонацию и удачные формулировки прямой речи.\n\
                    Полностью раскрой все события, сцены и требования по объёму, темпу и детализации, заданные в Стилевом паспорте и самом наброске — не сокращай и не обрывай сцену раньше времени.\n\
                    Начинай ответ сразу с художественного текста, без заголовков, комментариев и вступлений.\n\n\
                    Набросок соавтора:\n{draft}"
                )
            } else if cleaned_suffix.is_some() {
                format!(
                    "[Задание: Вплести в середину главы]\n\
                    Преврати следующий набросок/план соавтора в выразительную художественную прозу в стиле книги. Бережно сохрани смысл, интонацию и удачные формулировки прямой речи. Полностью отработай все события и требования по объёму из Стилевого паспорта и наброска.{infill_hint}\n\
                    Начинай ответ сразу с художественного текста, без комментариев и повторения соседних абзацев.\n\n\
                    Набросок соавтора:\n{draft}{suffix_block}"
                )
            } else {
                format!(
                    "[Задание: Вплести и продолжить]\n\
                    Органично продолжи главу с места остановки, превратив следующий набросок/план соавтора в цельную, выразительную художественную прозу в стиле книги. Бережно сохрани смысл, интонацию и удачные формулировки прямой речи.\n\
                    Полностью раскрой все события, сцены и требования по объёму, темпу и детализации, заданные в Стилевом паспорте и самом наброске — не сокращай и не обрывай сцену раньше времени.\n\
                    Начинай ответ сразу с художественного текста, без комментариев и повторения уже написанного.\n\n\
                    Набросок соавтора:\n{draft}"
                )
            }
        }
        _ => {
            if chapter_is_empty && cleaned_suffix.is_none() {
                "[Задание: Начать главу]\n\
                Открой главу цельной, выразительной художественной прозой в стиле книги, опираясь на синопсис, Стилевой паспорт, активные сущности Кодекса, сводки прошлых глав и заданные параметры повествования (POV, лицо и время). Следуй требованиям по объёму, темпу и структуре из Стилевого паспорта и синопсиса.\n\
                Начинай ответ сразу с художественного текста, без заголовков, комментариев и вступлений."
                    .to_string()
            } else {
                format!(
                    "[Задание: Продолжить главу]\n\
                    Самостоятельно и органично продолжи художественный текст главы в стиле книги, опираясь на уже написанный текст, Стилевой паспорт, активных персонажей Кодекса и текущее состояние главы.{infill_hint} Следуй требованиям по объёму, темпу и структуре из Стилевого паспорта.\n\
                    Начинай ответ сразу с художественного текста, без комментариев и повторения уже написанного.{suffix_block}"
                )
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
pub fn build_story_prompt(
    settings: &SettingsSnapshot,
    chat_title: &str,
    story_config: &StoryConfig,
    world_state: &WorldState,
    scenes: &[Scene],
    codex_entries: &[CodexEntry],
    history: &[Message],
    active_scene_id: Option<&str>,
    turn_mode: StoryTurnMode,
    author_draft: Option<&str>,
) -> BuiltPrompt {
    build_story_prompt_with_infill(
        settings,
        chat_title,
        story_config,
        world_state,
        scenes,
        codex_entries,
        history,
        active_scene_id,
        turn_mode,
        author_draft,
        None,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn build_story_prompt_with_infill(
    settings: &SettingsSnapshot,
    chat_title: &str,
    story_config: &StoryConfig,
    world_state: &WorldState,
    scenes: &[Scene],
    codex_entries: &[CodexEntry],
    history: &[Message],
    active_scene_id: Option<&str>,
    turn_mode: StoryTurnMode,
    author_draft: Option<&str>,
    infill: Option<StoryInfillContext<'_>>,
) -> BuiltPrompt {
    let mut sorted_scenes: Vec<&Scene> = scenes.iter().collect();
    sorted_scenes.sort_by_key(|s| s.order_index);

    let active_scene: Option<&Scene> = active_scene_id
        .and_then(|sid| sorted_scenes.iter().copied().find(|s| s.id == sid))
        .or_else(|| sorted_scenes.iter().rev().copied().find(|s| !s.is_closed))
        .or_else(|| sorted_scenes.last().copied());

    let resolved_active_scene_id = active_scene.map(|s| s.id.as_str()).or(active_scene_id);

    let mut system_sections: Vec<String> = Vec::new();
    let mut preview_blocks: Vec<ContextPreviewBlock> = Vec::new();

    // 1. Literary Co-Author Role + Synopsis + Style Passport (stable prefix)
    let mut role_and_style_parts: Vec<String> = Vec::new();
    let title_line = if chat_title.trim().is_empty() {
        String::new()
    } else {
        format!("Работа над книгой «{}».\n", chat_title.trim())
    };
    role_and_style_parts.push(format!(
        "{title_line}Ты — литературный соавтор художественной прозы. Ты пишешь цельную, выразительную книгу вместе с автором, а не ведёшь переписку и не выступаешь игровым мастером.\n\
        Базовые принципы работы:\n\
        - Бережное отношение к прямой речи: если соавтор даёт в наброске прямую речь или реплики персонажей, обязательно сохраняй их смысл, интонацию и удачные формулировки, лишь аккуратно обрамляя действием, паузами и ритмом.\n\
        - Чистый выход: начинай ответ сразу с художественного текста — без комментариев от себя, вступлений, оценок, заголовков и повторения уже написанного.\n\
        - Анти-экспозиция: Кодекс и сводки прошлых глав — это твоя авторская память о мире и героях. Проявляй факты через жесты, детали, подтекст и интонации, а не через пересказ анкет."
    ));

    if !story_config.synopsis.trim().is_empty() {
        role_and_style_parts.push(format!(
            "### Мир и завязка\n{}",
            story_config.synopsis.trim()
        ));
    }

    if !story_config.style_passport.trim().is_empty() {
        role_and_style_parts.push(format!(
            "### Стилевой паспорт\n{}",
            story_config.style_passport.trim()
        ));
    }

    if !story_config.style_sample.trim().is_empty() {
        role_and_style_parts.push(format!(
            "### Образец слога (ориентир по ритму, лексике и интонации)\n{}",
            story_config.style_sample.trim()
        ));
    }

    let role_and_style_text = role_and_style_parts.join("\n\n");
    preview_blocks.push(ContextPreviewBlock {
        id: "story_system".to_string(),
        label: "Роль соавтора и Стилевой паспорт".to_string(),
        category: "system".to_string(),
        estimated_tokens: estimate_tokens(&role_and_style_text) + 4,
        item_count: role_and_style_parts.len(),
        content: role_and_style_text.clone(),
    });
    system_sections.push(role_and_style_text);

    // 2. Past chapter summaries (context_mode == "summary" and non-empty, strictly before active chapter)
    let active_order_index = active_scene.map(|s| s.order_index);
    let is_past_scene = |s: &Scene| -> bool {
        if Some(s.id.as_str()) == resolved_active_scene_id {
            return false;
        }
        match active_order_index {
            Some(active_idx) => s.order_index < active_idx,
            None => true,
        }
    };

    let summary_lines: Vec<String> = sorted_scenes
        .iter()
        .filter(|s| {
            is_past_scene(s)
                && s.context_mode == "summary"
                && !s.summary.trim().is_empty()
        })
        .map(|s| {
            format!(
                "- [Глава {}: {}]: {}",
                s.order_index,
                s.title.trim(),
                s.summary.trim()
            )
        })
        .collect();

    if !summary_lines.is_empty() {
        let summaries_text = format!("### Сводки прошлых глав\n{}", summary_lines.join("\n"));
        preview_blocks.push(ContextPreviewBlock {
            id: "story_summaries".to_string(),
            label: "Сводки прошлых глав".to_string(),
            category: "scenes".to_string(),
            estimated_tokens: estimate_tokens(&summaries_text) + 4,
            item_count: summary_lines.len(),
            content: summaries_text.clone(),
        });
        system_sections.push(summaries_text);
    }

    // 3. Active Codex entities (Active in chapter + Always Include + Current Location + Focal POV + Auto-Mention)
    let location_names: HashMap<&str, &str> = codex_entries
        .iter()
        .filter(|e| e.entry_type == "location")
        .map(|e| (e.id.as_str(), e.name.trim()))
        .collect();

    let resolved_pov_entry = resolve_story_pov_entry(story_config, active_scene, codex_entries);
    let current_loc_id = world_state
        .current_location_id
        .as_deref()
        .or_else(|| active_scene.and_then(|s| s.location_id.as_deref()));

    let mut included_ids: HashSet<String> = HashSet::new();
    let active_codex: Vec<&CodexEntry> = codex_entries
        .iter()
        .filter(|entry| {
            entry.is_active_in_scene
                || entry.always_include
                || current_loc_id == Some(entry.id.as_str())
                || resolved_pov_entry.map(|p| p.id.as_str()) == Some(entry.id.as_str())
        })
        .collect();

    for entry in &active_codex {
        included_ids.insert(entry.id.clone());
    }

    if !active_codex.is_empty() {
        let formatted: Vec<String> = active_codex
            .iter()
            .map(|entry| format_story_codex_entry(entry, &location_names))
            .collect();
        let codex_text = format!("### Активные сущности Кодекса\n\n{}", formatted.join("\n\n"));
        preview_blocks.push(ContextPreviewBlock {
            id: "story_codex".to_string(),
            label: "Активный Кодекс".to_string(),
            category: "lore".to_string(),
            estimated_tokens: estimate_tokens(&codex_text) + 4,
            item_count: active_codex.len(),
            content: codex_text.clone(),
        });
        system_sections.push(codex_text);
    }

    // Collect clean prose fragments belonging to previous chapters with context_mode == "full"
    // so creating a new chapter never drops prior Full chapters from context.
    let mut past_full_entries: Vec<(String, Vec<String>)> = Vec::new();
    for s in sorted_scenes.iter().filter(|s| is_past_scene(s) && s.context_mode == "full") {
        let mut frags: Vec<String> = if !s.document_text.trim().is_empty() {
            s.document_text
                .trim()
                .split("\n\n")
                .map(str::trim)
                .filter(|p| !p.is_empty())
                .map(ToString::to_string)
                .collect()
        } else {
            history
                .iter()
                .filter(|m| {
                    m.role == "assistant"
                        && m.context_flag != "muted"
                        && m.context_flag != "ooc"
                        && m.scene_id.as_deref() == Some(s.id.as_str())
                })
                .filter_map(|m| {
                    m.swipes
                        .get(m.active_swipe)
                        .or_else(|| m.swipes.first())
                        .map(|t| t.trim())
                        .filter(|t| !t.is_empty())
                        .map(ToString::to_string)
                })
                .collect()
        };
        if !frags.is_empty() {
            let trimmed_title = s.title.trim();
            let heading = if trimmed_title.is_empty() {
                format!("Глава {}", s.order_index)
            } else {
                trimmed_title.to_string()
            };
            // Prepend a clean chapter divider before the first paragraph of each past Full chapter
            frags.insert(0, format!("### {heading}"));
            past_full_entries.push((heading, frags));
        }
    }

    // Collect clean prose fragments belonging to the current chapter:
    // 1) Explicit infill prefix (when transforming a span inside the continuous editor)
    // 2) Persisted chapter document_text (Story v2 continuous document)
    // 3) Legacy assistant messages in `history`
    let chapter_fragments: Vec<String> = if let Some(ctx) = infill {
        ctx.prefix_text
            .split("\n\n")
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .collect()
    } else if let Some(doc_text) = active_scene
        .map(|s| s.document_text.trim())
        .filter(|s| !s.is_empty())
    {
        doc_text
            .split("\n\n")
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .collect()
    } else {
        history
            .iter()
            .filter(|m| {
                if m.role != "assistant" || m.context_flag == "muted" || m.context_flag == "ooc" {
                    return false;
                }
                match resolved_active_scene_id {
                    Some(active_id) => m.scene_id.as_deref() == Some(active_id),
                    None => true,
                }
            })
            .filter_map(|m| {
                m.swipes
                    .get(m.active_swipe)
                    .or_else(|| m.swipes.first())
                    .map(|s| s.trim())
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
            })
            .collect()
    };

    // Auto-mention Codex entries from the current draft + last 3 prose fragments (falling back into past Full chapters) + nearby suffix
    let mut mention_sources: Vec<String> = Vec::new();
    if let Some(d) = author_draft.map(str::trim).filter(|s| !s.is_empty()) {
        mention_sources.push(d.to_string());
    }
    if let Some(suf) = infill
        .map(|c| c.suffix_text.trim())
        .filter(|s| !s.is_empty())
    {
        mention_sources.push(suf.chars().take(800).collect());
    }
    let mut mention_prose_count = 0usize;
    for frag in chapter_fragments.iter().rev() {
        mention_sources.push(frag.clone());
        mention_prose_count += 1;
        if mention_prose_count >= 3 {
            break;
        }
    }
    if mention_prose_count < 3 {
        'past_mentions: for (_, frags) in past_full_entries.iter().rev() {
            for frag in frags.iter().rev() {
                if frag.starts_with("### ") {
                    continue;
                }
                mention_sources.push(frag.clone());
                mention_prose_count += 1;
                if mention_prose_count >= 3 {
                    break 'past_mentions;
                }
            }
        }
    }

    let mut mentioned_entries: Vec<(usize, &CodexEntry)> = if !mention_sources.is_empty() {
        codex_entries
            .iter()
            .filter(|entry| !included_ids.contains(&entry.id))
            .filter_map(|entry| {
                entry_mention_rank(entry, &mention_sources).map(|rank| (rank, entry))
            })
            .collect()
    } else {
        Vec::new()
    };

    mentioned_entries.sort_by(|a, b| {
        a.0.cmp(&b.0)
            .then_with(|| b.1.updated_at.cmp(&a.1.updated_at))
            .then_with(|| a.1.name.cmp(&b.1.name))
    });
    mentioned_entries.truncate(6);

    if !mentioned_entries.is_empty() {
        let formatted_mentions: Vec<String> = mentioned_entries
            .iter()
            .map(|(_, entry)| format_story_codex_entry(entry, &location_names))
            .collect();
        let mentions_text = format!(
            "### Упомянутые сущности Кодекса\n\n{}",
            formatted_mentions.join("\n\n")
        );
        preview_blocks.push(ContextPreviewBlock {
            id: "story_codex_mentions".to_string(),
            label: format!("Авто-подхват Кодекса ({})", mentioned_entries.len()),
            category: "lore_mentions".to_string(),
            estimated_tokens: estimate_tokens(&mentions_text) + 4,
            item_count: mentioned_entries.len(),
            content: mentions_text.clone(),
        });
        system_sections.push(mentions_text);
    }

    // 4. Current chapter state (Location, Time, POV, Person, Tense)
    let mut state_lines: Vec<String> = Vec::new();
    let chapter_display_title = active_scene
        .map(|s| {
            let trimmed = s.title.trim();
            if trimmed.is_empty() {
                format!("Глава {}", s.order_index)
            } else {
                trimmed.to_string()
            }
        })
        .unwrap_or_else(|| "Глава 1".to_string());

    if let Some(scene) = active_scene {
        state_lines.push(format!("- Текущая глава: {} ({})", scene.title.trim(), scene.order_index));
    }

    let resolved_location_name = if !world_state.current_location_name.trim().is_empty() {
        Some(world_state.current_location_name.trim())
    } else {
        current_loc_id.and_then(|id| location_names.get(id).copied())
    };
    if let Some(loc_name) = resolved_location_name {
        state_lines.push(format!("- Локация: {loc_name}"));
    }

    let mut time_parts: Vec<&str> = Vec::new();
    if !world_state.date_label.trim().is_empty() {
        time_parts.push(world_state.date_label.trim());
    }
    if !world_state.time_of_day.trim().is_empty() {
        time_parts.push(world_state.time_of_day.trim());
    }
    if !time_parts.is_empty() {
        state_lines.push(format!("- Время: {}", time_parts.join(", ")));
    }

    match resolved_pov_entry {
        Some(pov_entry) => {
            state_lines.push(format!(
                "- Перспектива (POV): фокальный персонаж — {} (веди повествование через его восприятие, мысли и границы знаний).",
                pov_entry.name.trim()
            ));
        }
        None => {
            state_lines.push("- Перспектива (POV): всезнающий рассказчик.".to_string());
        }
    }

    let effective_person = active_scene
        .and_then(|s| s.narrative_person.as_deref())
        .map(normalize_narrative_person)
        .unwrap_or_else(|| normalize_narrative_person(&story_config.default_person));
    let person_label = match effective_person {
        "first" => "1-е лицо",
        _ => "3-е лицо",
    };
    state_lines.push(format!("- Лицо повествования: {person_label}."));

    let effective_tense = active_scene
        .and_then(|s| s.narrative_tense.as_deref())
        .map(normalize_narrative_tense)
        .unwrap_or_else(|| normalize_narrative_tense(&story_config.default_tense));
    let tense_label = match effective_tense {
        "present" => "настоящее время",
        _ => "прошедшее время",
    };
    state_lines.push(format!("- Время повествования: {tense_label}."));

    let chapter_state_text = format!("### Текущее состояние главы\n{}", state_lines.join("\n"));
    preview_blocks.push(ContextPreviewBlock {
        id: "story_chapter_state".to_string(),
        label: "Состояние главы и POV".to_string(),
        category: "world_state".to_string(),
        estimated_tokens: estimate_tokens(&chapter_state_text) + 4,
        item_count: state_lines.len(),
        content: chapter_state_text.clone(),
    });
    system_sections.push(chapter_state_text);

    // Combine all system sections into one leading system message for optimal caching and provider compatibility
    let combined_system = system_sections.join("\n\n---\n\n");
    let system_tokens = estimate_tokens(&combined_system) + 4;

    // Determine context budget for the accumulated clean chapter text
    let max_tokens_reserve = if settings.generation.max_tokens.enabled {
        (settings.generation.max_tokens.value.round().max(0.0) as usize)
            .min(settings.generation.context_length / 2)
    } else {
        1024usize.min(settings.generation.context_length / 2)
    };

    let has_past_full = !past_full_entries.is_empty();
    let chapter_start_marker = if has_past_full {
        format!(
            "[Накопленный художественный текст предыдущих глав (режим Full) и текущей главы «{chapter_display_title}».]"
        )
    } else {
        format!(
            "[Начало главы «{chapter_display_title}». Ниже следует накопленный художественный текст главы.]"
        )
    };
    let preliminary_empty = chapter_fragments.is_empty();
    let task_text = build_story_task_instruction(
        turn_mode,
        author_draft,
        preliminary_empty,
        infill.map(|c| c.suffix_text),
    );
    let overhead_tokens = system_tokens
        + estimate_tokens(&chapter_start_marker)
        + estimate_tokens(&task_text)
        + 12;

    let chapter_budget = settings
        .generation
        .context_length
        .saturating_sub(max_tokens_reserve)
        .saturating_sub(overhead_tokens);

    // Budget allocation: prioritize current chapter text first, then pull as much of previous Full chapters as fits (newest first)
    let mut kept_current_rev: Vec<String> = Vec::new();
    let mut used_prose_tokens = 0usize;
    for frag in chapter_fragments.iter().rev() {
        let frag_tokens = estimate_tokens(frag) + 2;
        if !kept_current_rev.is_empty() && used_prose_tokens + frag_tokens > chapter_budget {
            break;
        }
        used_prose_tokens += frag_tokens;
        kept_current_rev.push(frag.clone());
    }
    kept_current_rev.reverse();

    let mut kept_past_rev: Vec<String> = Vec::new();
    let mut kept_past_chapters_count = 0usize;
    if has_past_full {
        let current_header_tokens = if !kept_current_rev.is_empty() {
            estimate_tokens(&format!("### {chapter_display_title}")) + 2
        } else {
            0
        };
        let mut past_budget_used = used_prose_tokens + current_header_tokens;

        'past_chapters: for (_, frags) in past_full_entries.iter().rev() {
            let mut added_from_this_chapter = false;
            for frag in frags.iter().rev() {
                let frag_tokens = estimate_tokens(frag) + 2;
                if (!kept_current_rev.is_empty() || !kept_past_rev.is_empty())
                    && past_budget_used + frag_tokens > chapter_budget
                {
                    if added_from_this_chapter {
                        kept_past_chapters_count += 1;
                    }
                    break 'past_chapters;
                }
                past_budget_used += frag_tokens;
                kept_past_rev.push(frag.clone());
                added_from_this_chapter = true;
            }
            if added_from_this_chapter {
                kept_past_chapters_count += 1;
            }
        }
        kept_past_rev.reverse();
    }

    let past_prose = kept_past_rev.join("\n\n");
    let current_prose = kept_current_rev.join("\n\n");

    let combined_prose = match (past_prose.is_empty(), current_prose.is_empty()) {
        (true, true) => String::new(),
        (true, false) => current_prose.clone(),
        (false, true) => past_prose.clone(),
        (false, false) => format!("{past_prose}\n\n### {chapter_display_title}\n\n{current_prose}"),
    };

    let mut llm_messages: Vec<ChatCompletionMessage> = Vec::with_capacity(4);
    llm_messages.push(ChatCompletionMessage {
        role: "system".to_string(),
        content: combined_system,
    });

    if !past_prose.is_empty() {
        let past_tokens = estimate_tokens(&past_prose) + 4;
        preview_blocks.push(ContextPreviewBlock {
            id: "story_past_full_chapters".to_string(),
            label: format!("Прошлые главы (Full: {})", kept_past_chapters_count),
            category: "history".to_string(),
            estimated_tokens: past_tokens,
            item_count: kept_past_chapters_count,
            content: past_prose.clone(),
        });
    }

    if !current_prose.is_empty() {
        let chapter_tokens = estimate_tokens(&current_prose) + 4;
        preview_blocks.push(ContextPreviewBlock {
            id: "story_chapter_text".to_string(),
            label: format!("Текст текущей главы ({})", kept_current_rev.len()),
            category: "history".to_string(),
            estimated_tokens: chapter_tokens,
            item_count: kept_current_rev.len(),
            content: current_prose.clone(),
        });
    }

    if combined_prose.is_empty() {
        // Strict role alternation [system, user] when neither past Full chapters nor current chapter have prose yet
        let combined_start_user = format!(
            "[Начало главы «{chapter_display_title}»]\n\n{task_text}"
        );
        llm_messages.push(ChatCompletionMessage {
            role: "user".to_string(),
            content: combined_start_user,
        });
    } else {
        // Strict role alternation [system, user (service start), assistant (clean manuscript text), user (current task)]
        let final_task_user = if current_prose.is_empty() {
            format!("[Начало новой главы «{chapter_display_title}»]\n\n{task_text}")
        } else {
            task_text
        };

        llm_messages.push(ChatCompletionMessage {
            role: "user".to_string(),
            content: chapter_start_marker,
        });
        llm_messages.push(ChatCompletionMessage {
            role: "assistant".to_string(),
            content: combined_prose,
        });
        llm_messages.push(ChatCompletionMessage {
            role: "user".to_string(),
            content: final_task_user,
        });
    }

    let total_estimated_tokens = preview_blocks.iter().map(|b| b.estimated_tokens).sum();

    BuiltPrompt {
        llm_messages,
        preview: ContextPreview {
            total_estimated_tokens,
            context_limit: settings.generation.context_length,
            blocks: preview_blocks,
        },
    }
}

#[cfg(test)]
pub fn build_gm_completion_messages(
    settings: &SettingsSnapshot,
    chat_title: &str,
    gm_config: &GmConfig,
    scenes: &[Scene],
    history: &[Message],
) -> Vec<ChatCompletionMessage> {
    build_gm_prompt(
        settings,
        chat_title,
        gm_config,
        &WorldState::default(),
        "",
        scenes,
        &[],
        history,
    )
    .llm_messages
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn omits_disabled_and_unsupported_samplers_from_json() {
        let mut gen = GenerationConfig::default();
        gen.temperature = SamplerParam {
            enabled: true,
            value: 0.8,
        };
        gen.frequency_penalty = SamplerParam {
            enabled: false,
            value: 0.5,
        };
        gen.min_p = SamplerParam {
            enabled: true,
            value: 0.05,
        };

        // Without supported_parameters: enabled parameters are included, disabled omitted
        let req_manual = build_completions_request(
            "test-model".to_string(),
            vec![ChatCompletionMessage {
                role: "user".to_string(),
                content: "hi".to_string(),
            }],
            true,
            &gen,
            None,
        );
        let json_manual = serde_json::to_value(&req_manual).unwrap();
        let obj = json_manual.as_object().unwrap();
        assert!(obj.contains_key("temperature"));
        assert!(obj.contains_key("min_p"));
        assert!(!obj.contains_key("frequency_penalty"));
        assert!(!obj.contains_key("presence_penalty"));
        assert!(!obj.contains_key("top_p"));
        assert!(!obj.contains_key("top_k"));

        // With supported_parameters: even if enabled=true, unsupported min_p is omitted
        let supported = vec!["temperature".to_string(), "max_tokens".to_string()];
        let req_auto = build_completions_request(
            "test-model".to_string(),
            vec![],
            false,
            &gen,
            Some(&supported),
        );
        let json_auto = serde_json::to_value(&req_auto).unwrap();
        let obj_auto = json_auto.as_object().unwrap();
        assert!(obj_auto.contains_key("temperature"));
        assert!(obj_auto.contains_key("max_tokens"));
        assert!(!obj_auto.contains_key("min_p"));
        assert!(!obj_auto.contains_key("frequency_penalty"));
    }

    #[test]
    fn migrates_legacy_generation_numbers_safely() {
        let legacy_json = json!({
            "generation": {
                "activePresetId": "balanced",
                "temperature": 0.9,
                "topP": 0.85,
                "maxTokens": 2048,
                "contextLength": 32768,
                "frequencyPenalty": 0.3,
                "presencePenalty": 0.2
            }
        });

        let snapshot = SettingsSnapshot::from_json_value(legacy_json);
        assert!(snapshot.generation.temperature.enabled);
        assert!((snapshot.generation.temperature.value - 0.9).abs() < 1e-6);
        assert!(!snapshot.generation.top_p.enabled);
        assert!((snapshot.generation.top_p.value - 0.85).abs() < 1e-6);
        assert!(snapshot.generation.max_tokens.enabled);
        assert_eq!(snapshot.generation.max_tokens.value as u32, 2048);
        assert_eq!(snapshot.generation.context_length, 32768);
        assert!(!snapshot.generation.frequency_penalty.enabled);
        assert!((snapshot.generation.frequency_penalty.value - 0.3).abs() < 1e-6);
    }

    #[test]
    fn replaces_macros_case_insensitively_across_all_fields() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Алекс".to_string();
        settings.prompts.global_system_prompt = "Глобально: {{USER}} общается с {{CHAR}}.".to_string();
        settings.generation.context_length = 1_000_000;

        let character = Character {
            id: "c1".to_string(),
            name: "Нора".to_string(),
            tagline: String::new(),
            description: "Описание {{Char}} для {{user}}".to_string(),
            personality: "Характер {{CHAR}}".to_string(),
            scenario: "Сцена с {{User}}".to_string(),
            first_message: "Привет, {{user}}! Я {{char}}.".to_string(),
            example_dialogue: "{{USER}}: Привет\n{{char}}: Здравствуй".to_string(),
            system_prompt: "Веди себя как {{Char}}".to_string(),
            post_history_instructions: "Не забудь про {{USER}} и {{CHAR}}".to_string(),
            avatar_path: None,
            tags: vec![],
            created_at: String::new(),
            updated_at: String::new(),
        };

        let history = vec![Message {
            id: "m1".to_string(),
            chat_id: "ch1".to_string(),
            role: "assistant".to_string(),
            swipes: vec!["Привет, {{user}}! Я {{CHAR}}.".to_string()],
            active_swipe: 0,
            model: None,
            token_count: None,
            scene_id: None,
            context_flag: "normal".to_string(),
            ooc_ttl: None,
            gm_hidden_notes: None,
            author_draft: None,
            turn_mode: None,
            created_at: String::new(),
            updated_at: String::new(),
        }];

        let messages = build_completion_messages(&settings, Some(&character), &history);
        assert_eq!(messages.len(), 3);
        let sys = &messages[0].content;
        assert!(!sys.contains("{{"));
        assert!(sys.contains("Алекс общается с Нора"));
        assert!(sys.contains("Описание Нора для Алекс"));
        assert!(sys.contains("Характер Нора"));
        assert!(sys.contains("Сцена с Алекс"));
        assert!(sys.contains("Алекс: Привет"));
        assert_eq!(messages[1].content, "Привет, Алекс! Я Нора.");
        assert_eq!(messages[2].content, "Не забудь про Алекс и Нора");
    }

    #[test]
    fn builds_gm_prompt_respecting_scenes_pinned_muted_and_ooc_ttl() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.generation.context_length = 32768;

        let mut gm_config = GmConfig::default();
        gm_config.system_prompt = "Ты Мастер кампании {{char}} для {{user}}.".to_string();

        let scenes = vec![
            Scene {
                id: "s1".to_string(),
                chat_id: "c1".to_string(),
                order_index: 1,
                title: "Таверна".to_string(),
                location_id: None,
                context_mode: "summary".to_string(),
                summary: "{{user}} договорился со стражей.".to_string(),
                is_closed: true,
                pov_mode: None,
                pov_entry_id: None,
                narrative_person: None,
                narrative_tense: None,
                document_json: None,
                document_text: String::new(),
                created_at: String::new(),
                updated_at: String::new(),
            },
            Scene {
                id: "s2".to_string(),
                chat_id: "c1".to_string(),
                order_index: 2,
                title: "Секретный подвал".to_string(),
                location_id: None,
                context_mode: "muted".to_string(),
                summary: "Это не должно попасть".to_string(),
                is_closed: true,
                pov_mode: None,
                pov_entry_id: None,
                narrative_person: None,
                narrative_tense: None,
                document_json: None,
                document_text: String::new(),
                created_at: String::new(),
                updated_at: String::new(),
            },
            Scene {
                id: "s3".to_string(),
                chat_id: "c1".to_string(),
                order_index: 3,
                title: "Допрос".to_string(),
                location_id: None,
                context_mode: "full".to_string(),
                summary: String::new(),
                is_closed: false,
                pov_mode: None,
                pov_entry_id: None,
                narrative_person: None,
                narrative_tense: None,
                document_json: None,
                document_text: String::new(),
                created_at: String::new(),
                updated_at: String::new(),
            },
        ];

        let make_msg = |id: &str, role: &str, text: &str, scene: &str, flag: &str, ttl: Option<i32>| Message {
            id: id.to_string(),
            chat_id: "c1".to_string(),
            role: role.to_string(),
            swipes: vec![text.to_string()],
            active_swipe: 0,
            model: None,
            token_count: None,
            scene_id: Some(scene.to_string()),
            context_flag: flag.to_string(),
            ooc_ttl: ttl,
            gm_hidden_notes: None,
            author_draft: None,
            turn_mode: None,
            created_at: String::new(),
            updated_at: String::new(),
        };

        let history = vec![
            make_msg("m1", "assistant", "Ключ у трактирщика", "s1", "pinned", None),
            make_msg("m2", "user", "Обычное из свернутой сцены", "s1", "normal", None),
            make_msg("m3", "assistant", "Сцена в подвале", "s2", "normal", None),
            make_msg("m4", "user", "Заглушенная реплика", "s3", "muted", None),
            make_msg("m5", "user", "Старый OOC истёк", "s3", "ooc", Some(0)),
            make_msg("m6", "user", "Свежий OOC для {{user}}", "s3", "ooc", Some(2)),
            make_msg("m7", "user", "Я захожу в комнату.", "s3", "normal", None),
        ];

        let out = build_gm_completion_messages(
            &settings,
            "Хроники Ворона",
            &gm_config,
            &scenes,
            &history,
        );

        let joined = out
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n---\n");

        // Core & folded summary
        assert!(joined.contains("Ты Мастер кампании Хроники Ворона для Лиам."));
        assert!(joined.contains("[Сцена 1: Таверна]: Лиам договорился со стражей."));
        // Muted scene & muted message excluded
        assert!(!joined.contains("Секретный подвал"));
        assert!(!joined.contains("Это не должно попасть"));
        assert!(!joined.contains("Сцена в подвале"));
        assert!(!joined.contains("Заглушенная реплика"));
        assert!(!joined.contains("Обычное из свернутой сцены"));
        // Pinned message from folded scene preserved
        assert!(joined.contains("Ключ у трактирщика"));
        // OOC TTL=0 excluded, TTL=2 included with wrapper
        assert!(!joined.contains("Старый OOC истёк"));
        assert!(joined.contains("[OOC / Режиссёрская правка — учти в ближайшем ответе, не ломая повествование]: Свежий OOC для Лиам"));
        // Normal active message included
        assert!(joined.contains("Я захожу в комнату."));
    }

    #[test]
    fn gm_prompt_injects_active_cast_and_places_scratchpad_last() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.generation.context_length = 32768;

        let gm_config = GmConfig::default();
        let world_state = WorldState {
            current_location_id: Some("loc_1".to_string()),
            current_location_name: "Таверна".to_string(),
            time_of_day: "Поздний вечер".to_string(),
            date_label: "День 3".to_string(),
            protagonist_status: "Лёгкое ранение".to_string(),
            inventory: vec!["Фонарь".to_string(), "Серебряный ключ".to_string()],
            active_quests: vec!["Найти информатора".to_string()],
        };

        let mut npc = CodexEntry {
            id: "npc_1".to_string(),
            chat_id: "c1".to_string(),
            entry_type: "npc".to_string(),
            name: "Мира".to_string(),
            aliases: vec!["Тень".to_string()],
            static_traits: serde_json::to_value(NpcStaticTraits {
                role: Some("Связной".to_string()),
                hair: Some("Рыжие".to_string()),
                ..Default::default()
            })
            .unwrap(),
            dynamic_state: serde_json::to_value(NpcDynamicState {
                relationship_tone: "tense".to_string(),
                relationship_note: "Не доверяет {{user}}".to_string(),
                ..Default::default()
            })
            .unwrap(),
            secret_notes: "Работает на стражу".to_string(),
            avatar_path: None,
            is_active_in_scene: false,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: String::new(),
        };

        let history = vec![Message {
            id: "m1".to_string(),
            chat_id: "c1".to_string(),
            role: "user".to_string(),
            swipes: vec!["Я оглядываю зал.".to_string()],
            active_swipe: 0,
            model: None,
            token_count: None,
            scene_id: None,
            context_flag: "normal".to_string(),
            ooc_ttl: None,
            gm_hidden_notes: None,
            author_draft: None,
            turn_mode: None,
            created_at: String::new(),
            updated_at: String::new(),
        }];

        // With is_active_in_scene = false, Мира is NOT in Active Cast; because she has secret_notes,
        // she appears only as a compact 1-line entry in Off-Screen Radar without full card traits
        let built_without = build_gm_prompt(
            &settings,
            "Тёмный град",
            &gm_config,
            &world_state,
            "Тайный план: наёмник ждёт у чёрного хода.",
            &[],
            &[npc.clone()],
            &history,
        );
        let text_without: String = built_without
            .llm_messages
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(built_without
            .preview
            .blocks
            .iter()
            .all(|b| b.id != "codex_lore"));
        assert!(built_without
            .preview
            .blocks
            .iter()
            .any(|b| b.id == "codex_offscreen_radar"));
        assert!(!text_without.contains("Мира (NPC)"));
        assert!(!text_without.contains("Не доверяет Лиам"));
        assert!(text_without.contains("Текущая локация: Таверна"));
        assert!(text_without.contains("Состояние Лиам: Лёгкое ранение"));

        // Scratchpad must be the very last message & preview block
        let last_msg = built_without.llm_messages.last().unwrap();
        assert_eq!(last_msg.role, "system");
        assert!(last_msg.content.contains("Тайный план: наёмник ждёт у чёрного хода."));
        let last_block = built_without.preview.blocks.last().unwrap();
        assert_eq!(last_block.category, "scratchpad");

        // Now toggle is_active_in_scene = true -> Мира + secret + formatted traits appear
        npc.is_active_in_scene = true;
        let built_with = build_gm_prompt(
            &settings,
            "Тёмный град",
            &gm_config,
            &world_state,
            "Тайный план: наёмник ждёт у чёрного хода.",
            &[],
            &[npc],
            &history,
        );
        let text_with: String = built_with
            .llm_messages
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(text_with.contains("Мира (NPC)"));
        assert!(text_with.contains("Рыжие"));
        assert!(text_with.contains("Не доверяет Лиам"));
        assert!(text_with.contains("[GM SECRET — скрыто от игрока]: Работает на стражу"));
        assert_eq!(
            built_with.preview.blocks.last().unwrap().category,
            "scratchpad"
        );
    }

    #[test]
    fn gm_prompt_respects_use_base_prompt_in_gm_and_gm_global_prompt() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.prompts.global_system_prompt = "BASE_ONLY_FOR_STANDARD".to_string();
        settings.prompts.gm_global_system_prompt =
            "GM_GLOBAL_RULES для {{user}} и {{char}}".to_string();
        settings.prompts.use_base_prompt_in_gm = false;

        let mut gm_config = GmConfig::default();
        gm_config.system_prompt = "CAMPAIGN_PROMPT".to_string();

        let built_without_base = build_gm_prompt(
            &settings,
            "Тёмный град",
            &gm_config,
            &WorldState::default(),
            "",
            &[],
            &[],
            &[],
        );
        let core_without = &built_without_base.llm_messages[0].content;
        assert!(!core_without.contains("BASE_ONLY_FOR_STANDARD"));
        assert!(core_without.contains("GM_GLOBAL_RULES для Лиам и Тёмный град"));
        assert!(core_without.contains("CAMPAIGN_PROMPT"));
        // GM global rules precede campaign-specific system prompt
        assert!(
            core_without.find("GM_GLOBAL_RULES").unwrap()
                < core_without.find("CAMPAIGN_PROMPT").unwrap()
        );
        // X-Ray preview matches assembled core_system block
        let xray_core = &built_without_base.preview.blocks[0].content;
        assert!(!xray_core.contains("BASE_ONLY_FOR_STANDARD"));
        assert!(xray_core.contains("GM_GLOBAL_RULES для Лиам и Тёмный град"));

        // Now enable use_base_prompt_in_gm -> both base and GM global prompts appear
        settings.prompts.use_base_prompt_in_gm = true;
        let built_with_base = build_gm_prompt(
            &settings,
            "Тёмный град",
            &gm_config,
            &WorldState::default(),
            "",
            &[],
            &[],
            &[],
        );
        let core_with = &built_with_base.llm_messages[0].content;
        assert!(core_with.contains("BASE_ONLY_FOR_STANDARD"));
        assert!(core_with.contains("GM_GLOBAL_RULES для Лиам и Тёмный град"));
        assert!(built_with_base.preview.blocks[0]
            .content
            .contains("BASE_ONLY_FOR_STANDARD"));
    }

    #[test]
    fn mature_prompt_applies_to_standard_and_gm_only_when_enabled() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.prompts.global_system_prompt = "Обычный стиль.".to_string();
        settings.prompts.mature_mode_enabled = false;
        settings.prompts.mature_prompt = "MATURE_DIRECTIVE для {{user}} и {{char}}".to_string();

        let character = Character {
            id: "c1".to_string(),
            name: "Нора".to_string(),
            tagline: String::new(),
            description: "Описание".to_string(),
            personality: String::new(),
            scenario: String::new(),
            first_message: String::new(),
            example_dialogue: String::new(),
            system_prompt: String::new(),
            post_history_instructions: String::new(),
            avatar_path: None,
            tags: vec![],
            created_at: String::new(),
            updated_at: String::new(),
        };
        let gm_config = GmConfig::default();

        // Disabled: must NOT appear in either mode (nor in X-Ray)
        let std_off = build_completion_messages(&settings, Some(&character), &[]);
        assert!(!std_off[0].content.contains("MATURE_DIRECTIVE"));
        let std_preview_off = build_standard_preview(&settings, Some(&character), &[]);
        assert!(!std_preview_off.blocks[0].content.contains("MATURE_DIRECTIVE"));

        let gm_off = build_gm_prompt(
            &settings,
            "Хроники",
            &gm_config,
            &WorldState::default(),
            "",
            &[],
            &[],
            &[],
        );
        assert!(!gm_off.llm_messages[0].content.contains("MATURE_DIRECTIVE"));
        assert!(!gm_off.preview.blocks[0].content.contains("MATURE_DIRECTIVE"));

        // Enabled: MUST appear in both standard and GM prompts with macros resolved, and in X-Ray
        settings.prompts.mature_mode_enabled = true;
        let std_on = build_completion_messages(&settings, Some(&character), &[]);
        assert!(std_on[0]
            .content
            .contains("MATURE_DIRECTIVE для Лиам и Нора"));
        let std_preview_on = build_standard_preview(&settings, Some(&character), &[]);
        assert!(std_preview_on.blocks[0]
            .content
            .contains("MATURE_DIRECTIVE для Лиам и Нора"));

        let gm_on = build_gm_prompt(
            &settings,
            "Хроники",
            &gm_config,
            &WorldState::default(),
            "",
            &[],
            &[],
            &[],
        );
        assert!(gm_on.llm_messages[0]
            .content
            .contains("MATURE_DIRECTIVE для Лиам и Хроники"));
        assert!(gm_on.preview.blocks[0]
            .content
            .contains("MATURE_DIRECTIVE для Лиам и Хроники"));
    }

    #[test]
    fn test_codex_three_tier_lod() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.generation.context_length = 32768;

        let make_npc = |id: &str,
                        name: &str,
                        aliases: Vec<&str>,
                        is_active: bool,
                        goal: Option<&str>,
                        secret: &str,
                        updated_at: &str| CodexEntry {
            id: id.to_string(),
            chat_id: "c1".to_string(),
            entry_type: "npc".to_string(),
            name: name.to_string(),
            aliases: aliases.into_iter().map(String::from).collect(),
            static_traits: serde_json::to_value(NpcStaticTraits {
                role: Some("Торговец".to_string()),
                hair: Some("Тёмные".to_string()),
                ..Default::default()
            })
            .unwrap(),
            dynamic_state: serde_json::to_value(NpcDynamicState {
                relationship_tone: "wary".to_string(),
                current_goal: goal.map(String::from),
                status: Some("В лавке".to_string()),
                ..Default::default()
            })
            .unwrap(),
            secret_notes: secret.to_string(),
            avatar_path: None,
            is_active_in_scene: is_active,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: updated_at.to_string(),
        };

        // NPC #1: active in scene -> Layer 1 only
        let npc1 = make_npc("n1", "Элион", vec![], true, Some("Наблюдает"), "Свой тайник", "2026-01-04");
        // NPC #2: inactive, alias "Мико" mentioned in recent 3 msgs -> Layer 2 full card, NOT duplicated in Layer 3
        let npc2 = make_npc(
            "n2",
            "Леди Акари",
            vec!["Мико"],
            false,
            Some("Ждёт письма"),
            "Шпионка двора",
            "2026-01-03",
        );
        // NPC #3: inactive, not mentioned, has currentGoal/secret -> Layer 3 compact radar (1 line)
        let npc3 = make_npc(
            "n3",
            "Капитан Ворн",
            vec![],
            false,
            Some("Перехватить груз"),
            "Подкуплен гильдией",
            "2026-01-02",
        );
        // NPC #4: inactive, not mentioned, NO goal and NO secret -> omitted completely
        let npc4 = make_npc("n4", "Трактирщик Боб", vec![], false, None, "", "2026-01-01");

        let history = vec![Message {
            id: "m1".to_string(),
            chat_id: "c1".to_string(),
            role: "user".to_string(),
            swipes: vec!["Я достаю запечатанное письмо от Мико.".to_string()],
            active_swipe: 0,
            model: None,
            token_count: None,
            scene_id: None,
            context_flag: "normal".to_string(),
            ooc_ttl: None,
            gm_hidden_notes: None,
            author_draft: None,
            turn_mode: None,
            created_at: String::new(),
            updated_at: String::new(),
        }];

        let built = build_gm_prompt(
            &settings,
            "Порт",
            &GmConfig::default(),
            &WorldState::default(),
            "",
            &[],
            &[npc1, npc2, npc3, npc4],
            &history,
        );

        let layer1 = built
            .preview
            .blocks
            .iter()
            .find(|b| b.id == "codex_lore")
            .unwrap();
        let layer2 = built
            .preview
            .blocks
            .iter()
            .find(|b| b.id == "codex_auto_mention")
            .unwrap();
        let layer3 = built
            .preview
            .blocks
            .iter()
            .find(|b| b.id == "codex_offscreen_radar")
            .unwrap();

        assert!(layer1.content.contains("Элион"));
        assert!(!layer1.content.contains("Леди Акари"));

        assert!(layer2.content.contains("Леди Акари"));
        assert!(layer2.content.contains("Шпионка двора"));
        assert!(!layer2.content.contains("Капитан Ворн"));

        assert!(layer3.content.contains("- Капитан Ворн"));
        assert!(layer3.content.contains("цель: Перехватить груз"));
        assert!(layer3.content.contains("[GM SECRET]: Подкуплен гильдией"));
        // No duplication across layers & sleeping NPC #4 excluded
        assert!(!layer3.content.contains("Элион"));
        assert!(!layer3.content.contains("Леди Акари"));
        let full_text: String = built
            .llm_messages
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(!full_text.contains("Трактирщик Боб"));
    }

    #[test]
    fn replaces_user_macro_across_all_codex_lod_layers() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.generation.context_length = 32768;

        let active_npc = CodexEntry {
            id: "npc_active".to_string(),
            chat_id: "c1".to_string(),
            entry_type: "npc".to_string(),
            name: "Элион".to_string(),
            aliases: vec![],
            static_traits: json!({
                "role": "Телохранитель {{user}}",
                "voiceAndManner": "Говорит с {{user}} на ты",
                "facts": ["Служил отцу {{user}}"]
            }),
            dynamic_state: json!({
                "relationshipTone": "friendly",
                "relationshipNote": "Благодарен {{user}} за спасение",
                "status": "прикрывает {{user}}",
                "currentGoal": "Защитить {{user}}",
                "lastEncounterSummary": "Помог {{user}} в порту"
            }),
            secret_notes: "Скрывает от {{user}} своё прошлое".to_string(),
            avatar_path: None,
            is_active_in_scene: true,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        };

        let mentioned_npc = CodexEntry {
            id: "npc_mentioned".to_string(),
            chat_id: "c1".to_string(),
            entry_type: "npc".to_string(),
            name: "Акари".to_string(),
            aliases: vec![],
            static_traits: json!({ "role": "Связной {{user}}" }),
            dynamic_state: json!({
                "relationshipTone": "wary",
                "relationshipNote": "Не доверяет {{user}}",
                "status": "ждёт письма от {{user}}",
                "currentGoal": "Проверить {{user}}",
                "lastEncounterSummary": "Спорила с {{user}}"
            }),
            secret_notes: "Шпионит за {{user}}".to_string(),
            avatar_path: None,
            is_active_in_scene: false,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: "2026-01-02T00:00:00Z".to_string(),
        };

        let radar_npc = CodexEntry {
            id: "npc_radar".to_string(),
            chat_id: "c1".to_string(),
            entry_type: "npc".to_string(),
            name: "Ворн".to_string(),
            aliases: vec![],
            static_traits: json!({ "role": "Капитан наёмников {{user}}" }),
            dynamic_state: json!({
                "status": "ищет {{user}}",
                "currentGoal": "Перехватить {{user}} у причала"
            }),
            secret_notes: "Купил долги {{user}}".to_string(),
            avatar_path: None,
            is_active_in_scene: false,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: "2026-01-03T00:00:00Z".to_string(),
        };

        let history = vec![Message {
            id: "m1".to_string(),
            chat_id: "c1".to_string(),
            role: "user".to_string(),
            swipes: vec!["Нужно предупредить Акари.".to_string()],
            active_swipe: 0,
            model: None,
            token_count: None,
            scene_id: None,
            context_flag: "normal".to_string(),
            ooc_ttl: None,
            gm_hidden_notes: None,
            author_draft: None,
            turn_mode: None,
            created_at: String::new(),
            updated_at: String::new(),
        }];

        let built = build_gm_prompt(
            &settings,
            "Порт",
            &GmConfig::default(),
            &WorldState::default(),
            "",
            &[],
            &[active_npc, mentioned_npc, radar_npc],
            &history,
        );

        let layer1 = built
            .preview
            .blocks
            .iter()
            .find(|b| b.id == "codex_lore")
            .unwrap();
        let layer2 = built
            .preview
            .blocks
            .iter()
            .find(|b| b.id == "codex_auto_mention")
            .unwrap();
        let layer3 = built
            .preview
            .blocks
            .iter()
            .find(|b| b.id == "codex_offscreen_radar")
            .unwrap();

        for block in [layer1, layer2, layer3] {
            assert!(!block.content.contains("{{"));
            assert!(block.content.contains("Лиам"));
        }
        assert!(layer1.content.contains("Отношение к Лиам: дружелюбное — Благодарен Лиам за спасение"));
        assert!(layer2.content.contains("Не доверяет Лиам"));
        assert!(layer3.content.contains("Перехватить Лиам у причала"));
        assert!(layer3.content.contains("Купил долги Лиам"));
    }

    #[test]
    fn merges_consecutive_assistant_messages_and_appends_continue_remark() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "Лиам".to_string();
        settings.generation.context_length = 32768;

        let character = Character {
            id: "ch1".to_string(),
            name: "Нора".to_string(),
            tagline: String::new(),
            description: String::new(),
            personality: String::new(),
            scenario: String::new(),
            first_message: String::new(),
            example_dialogue: String::new(),
            system_prompt: String::new(),
            post_history_instructions: String::new(),
            avatar_path: None,
            tags: vec![],
            created_at: String::new(),
            updated_at: String::new(),
        };

        let history = vec![
            Message {
                id: "m1".to_string(),
                chat_id: "c1".to_string(),
                role: "user".to_string(),
                swipes: vec!["Привет".to_string()],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: None,
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: None,
                turn_mode: None,
                created_at: String::new(),
                updated_at: String::new(),
            },
            Message {
                id: "m2".to_string(),
                chat_id: "c1".to_string(),
                role: "assistant".to_string(),
                swipes: vec!["Первый ответ.".to_string()],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: None,
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: None,
                turn_mode: None,
                created_at: String::new(),
                updated_at: String::new(),
            },
            Message {
                id: "m3".to_string(),
                chat_id: "c1".to_string(),
                role: "assistant".to_string(),
                swipes: vec!["Второе продолжение.".to_string()],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: None,
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: None,
                turn_mode: None,
                created_at: String::new(),
                updated_at: String::new(),
            },
        ];

        let mut msgs = build_completion_messages(&settings, Some(&character), &history);
        let assistant_msgs: Vec<&ChatCompletionMessage> =
            msgs.iter().filter(|m| m.role == "assistant").collect();
        assert_eq!(assistant_msgs.len(), 1);
        assert_eq!(
            assistant_msgs[0].content,
            "Первый ответ.\n\nВторое продолжение."
        );

        append_continue_scene_remark(&mut msgs, &settings, false, "Нора");
        let last = msgs.last().unwrap();
        assert_eq!(last.role, "user");
        assert!(last.content.contains("Лиам сейчас молчит"));
        assert!(last.content.contains("от лица Нора"));
        assert!(!last.content.contains("{{"));

        let gm_remark = build_continue_scene_remark(&settings, true, "Порт");
        assert!(gm_remark.contains("Лиам сейчас воздерживается"));
        assert!(gm_remark.contains("диалоги между NPC"));
        assert!(!gm_remark.contains("{{"));
    }

    #[test]
    fn story_prompt_enforces_role_alternation_hides_old_drafts_and_isolates_persona() {
        let mut settings = SettingsSnapshot::default();
        settings.prompts.persona.name = "ИГРОК_УТЕЧКА_ИМЯ".to_string();
        settings.prompts.persona.description = "ИГРОК_УТЕЧКА_ОПИСАНИЕ".to_string();
        settings.prompts.global_system_prompt = "ГЛОБАЛЬНЫЙ_RP_ПРОМПТ".to_string();
        settings.prompts.gm_global_system_prompt = "ГМ_RP_ПРОМПТ".to_string();
        settings.generation.context_length = 32768;

        let story_config = StoryConfig {
            synopsis: "Туманный северный порт на грани бунта.".to_string(),
            style_passport: "Сдержанный нуар, короткие фразы, без штампов.".to_string(),
            style_sample: "Фонарь на пирсе мигнул и погас, оставив только запах мокрого железа."
                .to_string(),
            default_pov_entry_id: Some("hero_1".to_string()),
            default_person: "third".to_string(),
            default_tense: "past".to_string(),
            last_archived_message_id: None,
        };

        let scenes = vec![
            Scene {
                id: "ch1".to_string(),
                chat_id: "st1".to_string(),
                order_index: 1,
                title: "Прибытие".to_string(),
                location_id: None,
                context_mode: "summary".to_string(),
                summary: "Марта нашла судовой журнал в старом доке.".to_string(),
                is_closed: true,
                pov_mode: None,
                pov_entry_id: None,
                narrative_person: None,
                narrative_tense: None,
                document_json: None,
                document_text: String::new(),
                created_at: String::new(),
                updated_at: String::new(),
            },
            Scene {
                id: "ch2".to_string(),
                chat_id: "st1".to_string(),
                order_index: 2,
                title: "Допрос на причале".to_string(),
                location_id: None,
                context_mode: "full".to_string(),
                summary: String::new(),
                is_closed: false,
                pov_mode: None,
                pov_entry_id: None,
                narrative_person: Some("first".to_string()),
                narrative_tense: Some("present".to_string()),
                document_json: None,
                document_text: String::new(),
                created_at: String::new(),
                updated_at: String::new(),
            },
        ];

        let hero = CodexEntry {
            id: "hero_1".to_string(),
            chat_id: "st1".to_string(),
            entry_type: "npc".to_string(),
            name: "Марта".to_string(),
            aliases: vec!["Марты".to_string()],
            static_traits: json!({ "role": "Следователь" }),
            dynamic_state: json!({
                "relationshipTone": "friendly",
                "relationshipNote": "Отношение к {{user}}"
            }),
            secret_notes: "Скрывает письмо отца.".to_string(),
            avatar_path: None,
            is_active_in_scene: false,
            always_include: false,
            updated_by_ai: false,
            created_at: String::new(),
            updated_at: String::new(),
        };

        let history = vec![
            Message {
                id: "m1".to_string(),
                chat_id: "st1".to_string(),
                role: "assistant".to_string(),
                swipes: vec!["Ветер с залива рвал полы её пальто.".to_string()],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: Some("ch2".to_string()),
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: Some("СТАРЫЙ_СЫРОЙ_НАБРОСОК_НЕ_ПЕРЕДАВАТЬ".to_string()),
                turn_mode: Some("weave".to_string()),
                created_at: String::new(),
                updated_at: String::new(),
            },
            Message {
                id: "m2".to_string(),
                chat_id: "st1".to_string(),
                role: "assistant".to_string(),
                swipes: vec!["Вдали ударил колокол маяка.".to_string()],
                active_swipe: 0,
                model: None,
                token_count: None,
                scene_id: Some("ch2".to_string()),
                context_flag: "normal".to_string(),
                ooc_ttl: None,
                gm_hidden_notes: None,
                author_draft: Some("ВТОРОЙ_СТАРЫЙ_НАБРОСОК".to_string()),
                turn_mode: Some("polish".to_string()),
                created_at: String::new(),
                updated_at: String::new(),
            },
        ];

        let built = build_story_prompt(
            &settings,
            "Соль и туман",
            &story_config,
            &WorldState {
                current_location_name: "Северный причал".to_string(),
                time_of_day: "Поздний вечер".to_string(),
                ..WorldState::default()
            },
            &scenes,
            &[hero],
            &history,
            Some("ch2"),
            StoryTurnMode::Weave,
            Some("Марта шагает вперёд и говорит: «Отдай ключи, сейчас же»."),
        );

        // Strict alternation: [system, user, assistant, user]
        let roles: Vec<&str> = built.llm_messages.iter().map(|m| m.role.as_str()).collect();
        assert_eq!(roles, vec!["system", "user", "assistant", "user"]);

        let sys = &built.llm_messages[0].content;
        assert!(sys.contains("Стилевой паспорт"));
        assert!(sys.contains("Образец слога"));
        assert!(sys.contains("Марта нашла судовой журнал"));
        assert!(sys.contains("фокальный персонаж — Марта"));
        assert!(sys.contains("1-е лицо"));
        assert!(sys.contains("настоящее время"));
        assert!(sys.contains("прямую речь"));
        // Strictly isolated from RP personas & prompts
        assert!(!sys.contains("ИГРОК_УТЕЧКА_ИМЯ"));
        assert!(!sys.contains("ИГРОК_УТЕЧКА_ОПИСАНИЕ"));
        assert!(!sys.contains("ГЛОБАЛЬНЫЙ_RP_ПРОМПТ"));
        assert!(!sys.contains("ГМ_RP_ПРОМПТ"));
        assert!(!sys.contains("Отношение к"));
        assert!(!sys.contains("GM SECRET"));

        // Chapter prose glued cleanly without old raw drafts
        let chapter_block = &built.llm_messages[2].content;
        assert_eq!(
            chapter_block,
            "Ветер с залива рвал полы её пальто.\n\nВдали ударил колокол маяка."
        );
        let full_joined: String = built
            .llm_messages
            .iter()
            .map(|m| m.content.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(!full_joined.contains("СТАРЫЙ_СЫРОЙ_НАБРОСОК_НЕ_ПЕРЕДАВАТЬ"));
        assert!(!full_joined.contains("ВТОРОЙ_СТАРЫЙ_НАБРОСОК"));
        assert!(built.llm_messages[3].content.contains("Отдай ключи, сейчас же"));
    }

    #[test]
    fn story_prompt_handles_empty_chapter_empty_style_passport_and_deleted_pov() {
        let settings = SettingsSnapshot::default();
        let story_config = StoryConfig {
            synopsis: String::new(),
            style_passport: String::new(),
            style_sample: String::new(),
            default_pov_entry_id: Some("deleted_char_id".to_string()),
            default_person: "third".to_string(),
            default_tense: "past".to_string(),
            last_archived_message_id: None,
        };
        let scenes = vec![Scene {
            id: "ch1".to_string(),
            chat_id: "st1".to_string(),
            order_index: 1,
            title: "Глава 1".to_string(),
            location_id: None,
            context_mode: "full".to_string(),
            summary: String::new(),
            is_closed: false,
            pov_mode: None,
            pov_entry_id: None,
            narrative_person: None,
            narrative_tense: None,
            document_json: None,
            document_text: String::new(),
            created_at: String::new(),
            updated_at: String::new(),
        }];

        let built = build_story_prompt(
            &settings,
            "Чистый лист",
            &story_config,
            &WorldState::default(),
            &scenes,
            &[], // deleted_char_id is absent -> must fallback to omniscient
            &[], // empty chapter -> no empty assistant message
            Some("ch1"),
            StoryTurnMode::Polish,
            Some("Он открыл дверь и замер."),
        );

        let roles: Vec<&str> = built.llm_messages.iter().map(|m| m.role.as_str()).collect();
        assert_eq!(roles, vec!["system", "user"]);
        assert!(built.llm_messages.iter().all(|m| !m.content.trim().is_empty()));

        let sys = &built.llm_messages[0].content;
        assert!(!sys.contains("### Стилевой паспорт"));
        assert!(!sys.contains("### Образец слога"));
        assert!(!sys.contains("### Мир и завязка"));
        assert!(sys.contains("всезнающий рассказчик"));

        let task = &built.llm_messages[1].content;
        assert!(task.contains("Только отшлифовать"));
        assert!(task.contains("Он открыл дверь и замер."));
    }

    #[test]
    fn story_task_instructions_have_no_hidden_paragraph_caps() {
        let cases = [
            build_story_task_instruction(StoryTurnMode::Weave, Some("План главы на 6000 слов"), true, None),
            build_story_task_instruction(StoryTurnMode::Weave, Some("План сцены"), false, None),
            build_story_task_instruction(StoryTurnMode::Weave, Some("Вставка"), false, Some("Текст дальше")),
            build_story_task_instruction(StoryTurnMode::Continue, None, true, None),
            build_story_task_instruction(StoryTurnMode::Continue, None, false, None),
        ];
        for text in cases {
            assert!(!text.contains("1–3 абзаца"), "hidden cap leaked: {text}");
            assert!(!text.contains("2–3 абзаца"), "hidden cap leaked: {text}");
            assert!(!text.contains("естественной паузе"), "hidden stop leaked: {text}");
        }
    }

    #[test]
    fn story_prompt_includes_previous_full_chapters_and_respects_summary_and_muted() {
        let mut settings = SettingsSnapshot::default();
        settings.generation.context_length = 32768;

        let story_config = StoryConfig::default();
        let make_scene = |id: &str, order: i64, title: &str, mode: &str, summary: &str, doc_text: &str| Scene {
            id: id.to_string(),
            chat_id: "st_full".to_string(),
            order_index: order,
            title: title.to_string(),
            location_id: None,
            context_mode: mode.to_string(),
            summary: summary.to_string(),
            is_closed: order < 4,
            pov_mode: None,
            pov_entry_id: None,
            narrative_person: None,
            narrative_tense: None,
            document_json: None,
            document_text: doc_text.to_string(),
            created_at: String::new(),
            updated_at: String::new(),
        };

        let scenes = vec![
            make_scene("ch1", 1, "Заглушенная", "muted", "Секрет мутеда", "ТЕКСТ_MUTED_НЕ_ПЕРЕДАВАТЬ"),
            make_scene("ch2", 2, "Свёрнутая", "summary", "Артём нашёл старый ключ.", "ТЕКСТ_SUMMARY_НЕ_ПЕРЕДАВАТЬ"),
            make_scene("ch3", 3, "Полная глава", "full", "", "Дождь бил по окнам старого вокзала.\n\nАртём сжал билет в кармане."),
            make_scene("ch4", 4, "Новая глава", "full", "", ""),
        ];

        // Case 1: Opening empty Chapter 4 with Chapter 3 in Full mode
        let built = build_story_prompt_with_infill(
            &settings,
            "Тест глав",
            &story_config,
            &WorldState::default(),
            &scenes,
            &[],
            &[],
            Some("ch4"),
            StoryTurnMode::Weave,
            Some("Артём выходит на перрон."),
            Some(StoryInfillContext {
                prefix_text: "",
                suffix_text: "",
            }),
        );

        let roles: Vec<&str> = built.llm_messages.iter().map(|m| m.role.as_str()).collect();
        assert_eq!(roles, vec!["system", "user", "assistant", "user"]);

        let sys = &built.llm_messages[0].content;
        assert!(sys.contains("Артём нашёл старый ключ."));
        assert!(!sys.contains("ТЕКСТ_MUTED_НЕ_ПЕРЕДАВАТЬ"));
        assert!(!sys.contains("Секрет мутеда"));

        let manuscript = &built.llm_messages[2].content;
        assert!(manuscript.contains("### Полная глава"));
        assert!(manuscript.contains("Дождь бил по окнам старого вокзала."));
        assert!(manuscript.contains("Артём сжал билет в кармане."));
        assert!(!manuscript.contains("ТЕКСТ_MUTED_НЕ_ПЕРЕДАВАТЬ"));
        assert!(!manuscript.contains("ТЕКСТ_SUMMARY_НЕ_ПЕРЕДАВАТЬ"));

        let task = &built.llm_messages[3].content;
        assert!(task.contains("Начало новой главы «Новая глава»"));
        assert!(task.contains("Артём выходит на перрон."));

        assert!(built
            .preview
            .blocks
            .iter()
            .any(|b| b.id == "story_past_full_chapters"));

        // Case 2: Continuing Chapter 4 once it already has text
        let built_nonempty = build_story_prompt_with_infill(
            &settings,
            "Тест глав",
            &story_config,
            &WorldState::default(),
            &scenes,
            &[],
            &[],
            Some("ch4"),
            StoryTurnMode::Continue,
            None,
            Some(StoryInfillContext {
                prefix_text: "Перрон встретил его запахом мокрого угля.",
                suffix_text: "",
            }),
        );
        let manuscript2 = &built_nonempty.llm_messages[2].content;
        assert!(manuscript2.contains("Дождь бил по окнам старого вокзала."));
        assert!(manuscript2.contains("### Новая глава"));
        assert!(manuscript2.contains("Перрон встретил его запахом мокрого угля."));
    }
}
