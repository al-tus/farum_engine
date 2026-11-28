const OPEN_TAG: &str = "<gm_secrets>";
const CLOSE_TAG: &str = "</gm_secrets>";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FilterChunkOutput {
    pub visible_chunk: String,
    pub entered_secret_mode: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FilterFinishOutput {
    pub visible_tail: String,
    pub hidden_notes: String,
}

fn find_ascii_tag_ignore_case(haystack: &str, ascii_tag: &str) -> Option<usize> {
    let hb = haystack.as_bytes();
    let tb = ascii_tag.as_bytes();
    if tb.is_empty() || hb.len() < tb.len() {
        return None;
    }
    let limit = hb.len() - tb.len();
    for i in 0..=limit {
        if hb[i] == tb[0] && hb[i..i + tb.len()].eq_ignore_ascii_case(tb) {
            return Some(i);
        }
    }
    None
}

fn find_trailing_partial_tag(haystack: &str, ascii_tag: &str) -> usize {
    let hb = haystack.as_bytes();
    let tb = ascii_tag.as_bytes();
    if tb.len() <= 1 || hb.is_empty() {
        return haystack.len();
    }
    let max_prefix = (tb.len() - 1).min(hb.len());
    for len in (1..=max_prefix).rev() {
        let start = hb.len() - len;
        if hb[start] == tb[0] && hb[start..].eq_ignore_ascii_case(&tb[..len]) {
            return start;
        }
    }
    haystack.len()
}

/// Stateful streaming filter that strips `<gm_secrets>...</gm_secrets>` from visible chat
/// chunks even when tags are split across 1-3 character deltas.
#[derive(Debug, Default)]
pub struct GmSecretsStreamFilter {
    in_secret: bool,
    visible_pending: String,
    secret_pending: String,
    secret_blocks: Vec<String>,
    current_secret: String,
}

impl GmSecretsStreamFilter {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push(&mut self, chunk: &str) -> FilterChunkOutput {
        if chunk.is_empty() {
            return FilterChunkOutput {
                visible_chunk: String::new(),
                entered_secret_mode: false,
            };
        }

        let mut visible_out = String::new();
        let mut entered_secret_mode = false;

        if self.in_secret {
            self.secret_pending.push_str(chunk);
        } else {
            self.visible_pending.push_str(chunk);
        }

        loop {
            if self.in_secret {
                if let Some(close_pos) = find_ascii_tag_ignore_case(&self.secret_pending, CLOSE_TAG)
                {
                    self.current_secret
                        .push_str(&self.secret_pending[..close_pos]);
                    let trimmed = self.current_secret.trim().to_string();
                    if !trimmed.is_empty() {
                        self.secret_blocks.push(trimmed);
                    }
                    self.current_secret.clear();

                    let remainder = self.secret_pending[close_pos + CLOSE_TAG.len()..].to_string();
                    self.secret_pending.clear();
                    self.in_secret = false;
                    self.visible_pending.push_str(&remainder);
                    continue;
                }

                let hold_pos = find_trailing_partial_tag(&self.secret_pending, CLOSE_TAG);
                if hold_pos > 0 {
                    self.current_secret
                        .push_str(&self.secret_pending[..hold_pos]);
                    self.secret_pending = self.secret_pending[hold_pos..].to_string();
                }
                break;
            } else {
                if let Some(open_pos) = find_ascii_tag_ignore_case(&self.visible_pending, OPEN_TAG)
                {
                    visible_out.push_str(&self.visible_pending[..open_pos]);
                    let remainder = self.visible_pending[open_pos + OPEN_TAG.len()..].to_string();
                    self.visible_pending.clear();
                    self.in_secret = true;
                    entered_secret_mode = true;
                    self.secret_pending.push_str(&remainder);
                    continue;
                }

                let hold_pos = find_trailing_partial_tag(&self.visible_pending, OPEN_TAG);
                if hold_pos > 0 {
                    visible_out.push_str(&self.visible_pending[..hold_pos]);
                    self.visible_pending = self.visible_pending[hold_pos..].to_string();
                }
                break;
            }
        }

        FilterChunkOutput {
            visible_chunk: visible_out,
            entered_secret_mode,
        }
    }

    pub fn finish(mut self) -> FilterFinishOutput {
        let visible_tail = if self.in_secret {
            // Never leak unclosed secret blocks into visible chat output
            self.current_secret.push_str(&self.secret_pending);
            let trimmed = self.current_secret.trim().to_string();
            if !trimmed.is_empty() {
                self.secret_blocks.push(trimmed);
            }
            String::new()
        } else {
            self.visible_pending
        };

        FilterFinishOutput {
            visible_tail,
            hidden_notes: self.secret_blocks.join("\n\n"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_gm_secrets_split_across_tiny_chunks_without_leaking() {
        let full = "Он захлопнул судовой журнал и указал на дверь.\n\n<gm_secrets>\n[NPC: Капитан Ворн] Ищет поддельный пропуск и готовит засаду у причала.\n[Мир] Ночной патруль выйдет на два часа раньше.\n</gm_secrets>\n";

        for chunk_chars in [1usize, 2, 3] {
            let mut filter = GmSecretsStreamFilter::new();
            let mut visible = String::new();
            let mut saw_secret_event = false;

            let chars: Vec<char> = full.chars().collect();
            for group in chars.chunks(chunk_chars) {
                let piece: String = group.iter().collect();
                let out = filter.push(&piece);
                if out.entered_secret_mode {
                    saw_secret_event = true;
                }
                visible.push_str(&out.visible_chunk);
            }
            let tail = filter.finish();
            visible.push_str(&tail.visible_tail);

            assert!(saw_secret_event, "must trigger gm_secret_active on chunk_size={chunk_chars}");
            assert!(
                !visible.contains("gm_secrets")
                    && !visible.contains("Капитан Ворн")
                    && !visible.contains("поддельный пропуск")
                    && !visible.contains("Ночной патруль")
                    && !visible.contains('<'),
                "secret leaked into visible output for chunk_size={chunk_chars}: {visible:?}"
            );
            assert_eq!(
                visible.trim_end(),
                "Он захлопнул судовой журнал и указал на дверь."
            );
            assert!(tail.hidden_notes.contains("[NPC: Капитан Ворн]"));
            assert!(tail.hidden_notes.contains("[Мир] Ночной патруль выйдет на два часа раньше."));
        }
    }
}
