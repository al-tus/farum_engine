const THINK_OPEN_TAGS: [(&str, &str); 2] =
    [("<thinking>", "</thinking>"), ("<think>", "</think>")];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ThinkFilterChunkOutput {
    pub visible_chunk: String,
    pub reasoning_chunk: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ThinkFilterFinishOutput {
    pub visible_tail: String,
    pub reasoning_tail: Option<String>,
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

fn find_next_open_tag(haystack: &str) -> Option<(usize, &'static str, &'static str)> {
    let mut best: Option<(usize, &'static str, &'static str)> = None;
    for (open_tag, close_tag) in THINK_OPEN_TAGS {
        if let Some(pos) = find_ascii_tag_ignore_case(haystack, open_tag) {
            match best {
                Some((best_pos, best_open, _)) => {
                    if pos < best_pos || (pos == best_pos && open_tag.len() > best_open.len()) {
                        best = Some((pos, open_tag, close_tag));
                    }
                }
                None => best = Some((pos, open_tag, close_tag)),
            }
        }
    }
    best
}

fn find_trailing_partial_tags(haystack: &str, tags: &[&str]) -> usize {
    let hb = haystack.as_bytes();
    if hb.is_empty() {
        return 0;
    }

    let mut earliest = haystack.len();
    for tag in tags {
        let tb = tag.as_bytes();
        if tb.len() <= 1 {
            continue;
        }
        let max_prefix = (tb.len() - 1).min(hb.len());
        for len in (1..=max_prefix).rev() {
            let start = hb.len() - len;
            if hb[start] == tb[0] && hb[start..].eq_ignore_ascii_case(&tb[..len]) {
                if start < earliest {
                    earliest = start;
                }
                break;
            }
        }
    }
    earliest
}

/// Stateful streaming filter that strips `<think>...</think>` and `<thinking>...</thinking>`
/// blocks from visible model output even when tags are split across 1-3 char SSE chunks.
#[derive(Debug, Default)]
pub struct ThinkTagStreamFilter {
    in_think: bool,
    active_close_tag: &'static str,
    visible_pending: String,
    think_pending: String,
    trim_leading_after_close: bool,
}

impl ThinkTagStreamFilter {
    pub fn new() -> Self {
        Self::default()
    }

    fn emit_visible(&mut self, out: &mut String, segment: &str) {
        if segment.is_empty() {
            return;
        }
        if self.trim_leading_after_close {
            let trimmed = segment.trim_start_matches(['\r', '\n', ' ', '\t']);
            if trimmed.is_empty() {
                return;
            }
            self.trim_leading_after_close = false;
            out.push_str(trimmed);
        } else {
            out.push_str(segment);
        }
    }

    pub fn push(&mut self, chunk: &str) -> ThinkFilterChunkOutput {
        if chunk.is_empty() {
            return ThinkFilterChunkOutput {
                visible_chunk: String::new(),
                reasoning_chunk: None,
            };
        }

        let mut visible_out = String::new();
        let mut reasoning_out = String::new();

        if self.in_think {
            self.think_pending.push_str(chunk);
        } else {
            self.visible_pending.push_str(chunk);
        }

        loop {
            if self.in_think {
                let close_tag = if self.active_close_tag.is_empty() {
                    "</think>"
                } else {
                    self.active_close_tag
                };
                if let Some(close_pos) = find_ascii_tag_ignore_case(&self.think_pending, close_tag) {
                    reasoning_out.push_str(&self.think_pending[..close_pos]);
                    let remainder = self.think_pending[close_pos + close_tag.len()..].to_string();
                    self.think_pending.clear();
                    self.in_think = false;
                    self.active_close_tag = "";
                    self.trim_leading_after_close = true;
                    self.visible_pending.push_str(&remainder);
                    continue;
                }

                let hold_pos = find_trailing_partial_tags(&self.think_pending, &[close_tag]);
                if hold_pos > 0 {
                    reasoning_out.push_str(&self.think_pending[..hold_pos]);
                    self.think_pending = self.think_pending[hold_pos..].to_string();
                }
                break;
            } else {
                if let Some((open_pos, open_tag, close_tag)) =
                    find_next_open_tag(&self.visible_pending)
                {
                    let before = self.visible_pending[..open_pos].to_string();
                    self.emit_visible(&mut visible_out, &before);
                    let remainder = self.visible_pending[open_pos + open_tag.len()..].to_string();
                    self.visible_pending.clear();
                    self.in_think = true;
                    self.active_close_tag = close_tag;
                    self.think_pending.push_str(&remainder);
                    continue;
                }

                let hold_pos =
                    find_trailing_partial_tags(&self.visible_pending, &["<think>", "<thinking>"]);
                if hold_pos > 0 {
                    let safe_slice = self.visible_pending[..hold_pos].to_string();
                    self.emit_visible(&mut visible_out, &safe_slice);
                    self.visible_pending = self.visible_pending[hold_pos..].to_string();
                }
                break;
            }
        }

        ThinkFilterChunkOutput {
            visible_chunk: visible_out,
            reasoning_chunk: if reasoning_out.is_empty() {
                None
            } else {
                Some(reasoning_out)
            },
        }
    }

    pub fn finish(mut self) -> ThinkFilterFinishOutput {
        if self.in_think {
            let tail_reasoning = std::mem::take(&mut self.think_pending);
            ThinkFilterFinishOutput {
                visible_tail: String::new(),
                reasoning_tail: if tail_reasoning.is_empty() {
                    None
                } else {
                    Some(tail_reasoning)
                },
            }
        } else {
            let pending = std::mem::take(&mut self.visible_pending);
            let mut visible_tail = String::new();
            self.emit_visible(&mut visible_tail, &pending);
            ThinkFilterFinishOutput {
                visible_tail,
                reasoning_tail: None,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_think_tags_across_tiny_chunks_without_leaking() {
        let full = "<think>\nАнализирую сцену и характер персонажа.\n</think>\n\nОн открыл тяжёлую дверь.";

        for chunk_chars in [1usize, 2, 3, 7] {
            let mut filter = ThinkTagStreamFilter::new();
            let mut visible = String::new();
            let mut reasoning = String::new();

            let chars: Vec<char> = full.chars().collect();
            for group in chars.chunks(chunk_chars) {
                let piece: String = group.iter().collect();
                let out = filter.push(&piece);
                visible.push_str(&out.visible_chunk);
                if let Some(r) = out.reasoning_chunk {
                    reasoning.push_str(&r);
                }
            }
            let tail = filter.finish();
            visible.push_str(&tail.visible_tail);
            if let Some(r) = tail.reasoning_tail {
                reasoning.push_str(&r);
            }

            assert_eq!(visible, "Он открыл тяжёлую дверь.");
            assert!(reasoning.contains("Анализирую сцену"));
            assert!(!visible.contains("think"));
        }
    }

    #[test]
    fn unclosed_think_block_never_leaks_to_visible_output() {
        let mut filter = ThinkTagStreamFilter::new();
        let out = filter.push("<think>Черновик мыслей без закрывающего тега");
        assert!(out.visible_chunk.is_empty());
        assert!(out.reasoning_chunk.is_some());

        let tail = filter.finish();
        assert!(tail.visible_tail.is_empty());
    }
}
