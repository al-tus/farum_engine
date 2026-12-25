import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface StreamingOverlayState {
  from: number;
  to: number;
  text: string;
  isThinking: boolean;
}

export const STREAMING_OVERLAY_KEY = new PluginKey<StreamingOverlayState | null>(
  "storyStreamingOverlay"
);

function createStreamingWidgetDom(
  text: string,
  isThinking: boolean
): HTMLElement {
  const wrapper = document.createElement("span");
  wrapper.className = "story-streaming-ghost";
  wrapper.setAttribute("contenteditable", "false");

  const clean = text.trimStart();
  if (!clean && isThinking) {
    const badge = document.createElement("span");
    badge.className = "story-streaming-thinking";
    badge.textContent = "Соавтор подбирает слова…";
    wrapper.appendChild(badge);
    return wrapper;
  }

  if (!clean) {
    const dot = document.createElement("span");
    dot.className = "story-streaming-thinking";
    dot.textContent = "Генерация…";
    wrapper.appendChild(dot);
    return wrapper;
  }

  // Render live streamed text cleanly with paragraph spacing and blinking caret
  const paragraphs = clean.replace(/\r\n/g, "\n").split(/\n{2,}/);
  paragraphs.forEach((para, idx) => {
    const span = document.createElement("span");
    span.className = idx > 0 ? "block mt-[1.05em]" : "inline";
    span.textContent = para;
    wrapper.appendChild(span);
  });

  const caret = document.createElement("span");
  caret.className = "story-streaming-caret";
  caret.setAttribute("aria-hidden", "true");
  wrapper.appendChild(caret);

  return wrapper;
}

export const StreamingOverlayPlugin = Extension.create({
  name: "storyStreamingOverlay",

  addProseMirrorPlugins() {
    return [
      new Plugin<StreamingOverlayState | null>({
        key: STREAMING_OVERLAY_KEY,
        state: {
          init: () => null,
          apply(tr, prev) {
            const meta = tr.getMeta(STREAMING_OVERLAY_KEY) as
              | StreamingOverlayState
              | null
              | undefined;
            if (meta === null) return null;
            if (meta !== undefined) return meta;
            if (!prev) return null;
            if (!tr.docChanged) return prev;
            return {
              ...prev,
              from: tr.mapping.map(prev.from),
              to: tr.mapping.map(prev.to),
            };
          },
        },
        props: {
          decorations(state) {
            const overlay = STREAMING_OVERLAY_KEY.getState(state);
            if (!overlay) return DecorationSet.empty;

            const maxPos = state.doc.content.size;
            const from = Math.max(0, Math.min(overlay.from, maxPos));
            const to = Math.max(from, Math.min(overlay.to, maxPos));

            const decos: Decoration[] = [];
            if (from < to) {
              decos.push(
                Decoration.inline(from, to, {
                  class: "story-streaming-replaced",
                })
              );
            }

            decos.push(
              Decoration.widget(
                to,
                () => createStreamingWidgetDom(overlay.text, overlay.isThinking),
                {
                  side: 1,
                  key: `story-stream-${overlay.text.length}-${overlay.isThinking ? 1 : 0}`,
                }
              )
            );

            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});
