import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { findAiSpanRanges, getAiSpanIdFromMarks } from "./AiSpanMark";

export interface ActiveSpanHighlightState {
  activeSpanId: string | null;
  showAllHints: boolean;
}

export const ACTIVE_SPAN_HIGHLIGHT_KEY = new PluginKey<ActiveSpanHighlightState>(
  "activeSpanHighlight"
);

export const ActiveSpanHighlightPlugin = Extension.create({
  name: "activeSpanHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin<ActiveSpanHighlightState>({
        key: ACTIVE_SPAN_HIGHLIGHT_KEY,
        state: {
          init: () => ({ activeSpanId: null, showAllHints: false }),
          apply(tr, prev) {
            const meta = tr.getMeta(ACTIVE_SPAN_HIGHLIGHT_KEY) as
              | Partial<ActiveSpanHighlightState>
              | undefined;
            if (!meta) return prev;
            return {
              activeSpanId:
                meta.activeSpanId !== undefined
                  ? meta.activeSpanId
                  : prev.activeSpanId,
              showAllHints:
                meta.showAllHints !== undefined
                  ? meta.showAllHints
                  : prev.showAllHints,
            };
          },
        },
        props: {
          decorations(state) {
            const pluginState = ACTIVE_SPAN_HIGHLIGHT_KEY.getState(state);
            if (!pluginState) return DecorationSet.empty;

            const { activeSpanId, showAllHints } = pluginState;
            if (!activeSpanId && !showAllHints) {
              return DecorationSet.empty;
            }

            const decorations: Decoration[] = [];

            if (activeSpanId) {
              const activeRanges = findAiSpanRanges(state.doc, activeSpanId);
              for (const r of activeRanges) {
                decorations.push(
                  Decoration.inline(r.from, r.to, {
                    class: "story-ai-span-active",
                  })
                );
              }
            }

            if (showAllHints) {
              state.doc.descendants((node, pos) => {
                if (!node.isText) return;
                const sid = getAiSpanIdFromMarks(node.marks);
                if (!sid || sid === activeSpanId) return;
                decorations.push(
                  Decoration.inline(pos, pos + node.nodeSize, {
                    class: "story-ai-span-hint",
                  })
                );
              });
            }

            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
