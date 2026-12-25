import { useEffect, useRef } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import type { Scene } from "../../../types";
import { AiSpanMark, getAiSpanAtPos } from "./AiSpanMark";
import {
  ACTIVE_SPAN_HIGHLIGHT_KEY,
  ActiveSpanHighlightPlugin,
} from "./ActiveSpanHighlightPlugin";
import { StreamingOverlayPlugin } from "./StreamingOverlayPlugin";
import {
  extractDocPlainText,
  parseDocumentJson,
} from "./markdownToProseMirror";

export interface ChapterSelectionState {
  sceneId: string;
  from: number;
  to: number;
  isEmpty: boolean;
  selectedText: string;
  paragraphFrom: number;
  paragraphTo: number;
  paragraphText: string;
  activeSpanId: string | null;
}

interface StoryChapterEditorProps {
  scene: Scene;
  isFirstChapter: boolean;
  synopsisHint?: string;
  activeSpanId: string | null;
  showAllHints: boolean;
  isGenerating: boolean;
  isLocked?: boolean;
  isTouchUi: boolean;
  allowEditSpanIdRef?: React.MutableRefObject<string | null>;
  onRegisterEditor: (sceneId: string, editor: Editor | null) => void;
  onSelectionChange: (sel: ChapterSelectionState) => void;
  onTouchTapAiSpan?: (sceneId: string, spanId: string) => void;
  onSaveDoc: (
    sceneId: string,
    documentJson: string,
    documentText: string
  ) => void;
  onQuickTransformShortcut: (sel: ChapterSelectionState) => void;
}

function buildSelectionState(
  sceneId: string,
  editor: Editor
): ChapterSelectionState {
  const { state } = editor;
  const { from, to, empty } = state.selection;
  const selectedText = empty
    ? ""
    : state.doc.textBetween(from, to, "\n\n", "\n").trim();

  const $from = state.doc.resolve(from);
  const paragraphFrom = $from.depth >= 1 ? $from.start(1) : 0;
  const paragraphTo =
    $from.depth >= 1 ? $from.end(1) : state.doc.content.size;
  const paragraphText = state.doc
    .textBetween(paragraphFrom, paragraphTo, "\n\n", "\n")
    .trim();

  // Only treat as clicking into an AI span when cursor is collapsed (or wholly inside one span)
  const spanAtFrom = getAiSpanAtPos(state, from);
  const spanAtTo = empty ? spanAtFrom : getAiSpanAtPos(state, Math.max(from, to - 1));
  const activeSpanId =
    empty
      ? spanAtFrom
      : spanAtFrom && spanAtFrom === spanAtTo
        ? spanAtFrom
        : null;

  return {
    sceneId,
    from,
    to,
    isEmpty: empty,
    selectedText,
    paragraphFrom,
    paragraphTo,
    paragraphText,
    activeSpanId,
  };
}

export function StoryChapterEditor({
  scene,
  isFirstChapter,
  synopsisHint,
  activeSpanId,
  showAllHints,
  isGenerating,
  isLocked,
  isTouchUi,
  allowEditSpanIdRef,
  onRegisterEditor,
  onSelectionChange,
  onTouchTapAiSpan,
  onSaveDoc,
  onQuickTransformShortcut,
}: StoryChapterEditorProps) {
  const sceneIdRef = useRef(scene.id);
  sceneIdRef.current = scene.id;

  const onSaveDocRef = useRef(onSaveDoc);
  onSaveDocRef.current = onSaveDoc;

  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;

  const onTouchTapAiSpanRef = useRef(onTouchTapAiSpan);
  onTouchTapAiSpanRef.current = onTouchTapAiSpan;

  const onQuickShortcutRef = useRef(onQuickTransformShortcut);
  onQuickShortcutRef.current = onQuickTransformShortcut;

  const effectiveLocked = isLocked ?? isGenerating;
  const isGeneratingRef = useRef(isGenerating);
  isGeneratingRef.current = isGenerating;

  const isTouchUiRef = useRef(isTouchUi);
  isTouchUiRef.current = isTouchUi;

  const pendingHighlightRef = useRef<{
    activeSpanId: string | null;
    showAllHints: boolean;
  } | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ json: string; text: string } | null>(null);
  const lastSavedJsonRef = useRef<string>(scene.documentJson ?? "");

  const flushSave = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (pending && pending.json !== lastSavedJsonRef.current) {
      pendingSaveRef.current = null;
      lastSavedJsonRef.current = pending.json;
      onSaveDocRef.current(sceneIdRef.current, pending.json, pending.text);
    }
  };

  const scheduleSave = (editor: Editor) => {
    const json = JSON.stringify(editor.getJSON());
    const text = extractDocPlainText(editor.state.doc);
    pendingSaveRef.current = { json, text };
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      const pending = pendingSaveRef.current;
      if (pending && pending.json !== lastSavedJsonRef.current) {
        pendingSaveRef.current = null;
        lastSavedJsonRef.current = pending.json;
        onSaveDocRef.current(sceneIdRef.current, pending.json, pending.text);
      }
    }, 450);
  };

  const placeholderText = isTouchUi
    ? "Начните писать текст главы или короткий бит сцены…"
    : isFirstChapter && synopsisHint?.trim()
      ? "Начните писать текст главы или бит сцены (Ctrl+Enter — преобразовать)…"
      : "Начните писать текст главы или короткий бит сцены…";

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: false,
          codeBlock: false,
          code: false,
          bulletList: false,
          orderedList: false,
          listItem: false,
        }),
        Placeholder.configure({
          placeholder: placeholderText,
        }),
        AiSpanMark,
        ActiveSpanHighlightPlugin,
        StreamingOverlayPlugin,
      ],
      content: parseDocumentJson(scene.documentJson),
      editable: !effectiveLocked,
      editorProps: {
        attributes: {
          class: "story-editor-prose",
          spellcheck: "true",
          role: "textbox",
          "aria-multiline": "true",
          "aria-label": scene.title?.trim()
            ? `Текст главы «${scene.title.trim()}»`
            : "Текст главы",
        },
        handleClick(view, pos, event) {
          if (!isTouchUiRef.current) return false;
          // On Android / touch: check whether the tap landed directly on an AI-generated span DOM node.
          // Using the exact tap target/pos avoids stale focus selection jumping to the bottom span!
          const targetEl = event.target as HTMLElement | null;
          const spanEl = targetEl?.closest?.("[data-span-id]") as HTMLElement | null;
          const domSpanId = spanEl?.getAttribute("data-span-id")?.trim() || null;
          const resolvedSpanId = domSpanId ?? getAiSpanAtPos(view.state, pos);

          if (!resolvedSpanId) {
            // Tapped manual text or empty trailing paragraph -> allow normal focus & keyboard!
            if (allowEditSpanIdRef?.current) {
              allowEditSpanIdRef.current = null;
            }
            return false;
          }

          // If user explicitly chose "Править текст на листе" for this span, let them edit freely
          if (allowEditSpanIdRef?.current === resolvedSpanId) {
            return false;
          }

          // Ignore if the user actually dragged a multi-character text selection
          const { from, to } = view.state.selection;
          if (from !== to) {
            return false;
          }

          // Open the Beat Dock for THIS exact tapped span without popping up the soft keyboard
          event.preventDefault();
          (view.dom as HTMLElement).blur();
          onTouchTapAiSpanRef.current?.(sceneIdRef.current, resolvedSpanId);
          return true;
        },
        handleKeyDown(view, event) {
          if (
            (event.ctrlKey || event.metaKey) &&
            event.key === "Enter" &&
            !isGeneratingRef.current
          ) {
            event.preventDefault();
            if (editorRef.current) {
              const sel = buildSelectionState(
                sceneIdRef.current,
                editorRef.current
              );
              onQuickShortcutRef.current(sel);
            }
            return true;
          }
          // Let ProseMirror handle everything else cleanly
          void view;
          return false;
        },
      },
      onUpdate({ editor: ed }) {
        scheduleSave(ed);
        onSelectionChangeRef.current(buildSelectionState(sceneIdRef.current, ed));
      },
      onSelectionUpdate({ editor: ed }) {
        const sel = buildSelectionState(sceneIdRef.current, ed);
        // On touch, tapping an AI span is handled accurately by `handleClick` so stale focus never jumps
        if (isTouchUiRef.current && sel.isEmpty && sel.activeSpanId) {
          if (allowEditSpanIdRef?.current === sel.activeSpanId) {
            onSelectionChangeRef.current({ ...sel, activeSpanId: null });
          }
          return;
        }
        if (
          allowEditSpanIdRef?.current &&
          sel.activeSpanId !== allowEditSpanIdRef.current
        ) {
          allowEditSpanIdRef.current = null;
        }
        onSelectionChangeRef.current(sel);
      },
      onFocus({ editor: ed }) {
        const sel = buildSelectionState(sceneIdRef.current, ed);
        // Do NOT open Beat Dock or blur inside `onFocus` on touch — Android fires focus with the
        // stale previous cursor position before applying the new tap coordinates.
        if (isTouchUiRef.current) {
          onSelectionChangeRef.current({ ...sel, activeSpanId: null });
          return;
        }
        onSelectionChangeRef.current(sel);
      },
      onBlur() {
        flushSave();
      },
    },
    [scene.id]
  );

  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  // Register editor instance with parent canvas
  useEffect(() => {
    onRegisterEditor(scene.id, editor ?? null);
    return () => {
      flushSave();
      onRegisterEditor(scene.id, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id, editor, onRegisterEditor]);

  // Keep editable flag synced with per-chapter generation lock
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!effectiveLocked, false);
  }, [editor, effectiveLocked]);

  // Sync ActiveSpanHighlightPlugin decorations whenever activeSpanId or showAllHints changes.
  // Skip dispatching while Android IME (Gboard / SwiftKey) is mid-composition to avoid breaking words.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (editor.view.composing) {
      pendingHighlightRef.current = { activeSpanId, showAllHints };
      return;
    }
    pendingHighlightRef.current = null;
    const tr = editor.state.tr.setMeta(ACTIVE_SPAN_HIGHLIGHT_KEY, {
      activeSpanId,
      showAllHints,
    });
    editor.view.dispatch(tr);
  }, [editor, activeSpanId, showAllHints]);

  // Flush deferred highlight decorations as soon as Android IME finishes composing
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    const handleCompositionEnd = () => {
      const pending = pendingHighlightRef.current;
      if (!pending || editor.isDestroyed) return;
      pendingHighlightRef.current = null;
      const tr = editor.state.tr.setMeta(ACTIVE_SPAN_HIGHLIGHT_KEY, pending);
      editor.view.dispatch(tr);
    };
    dom.addEventListener("compositionend", handleCompositionEnd);
    return () => dom.removeEventListener("compositionend", handleCompositionEnd);
  }, [editor]);

  // Flush any unsaved edits on Desktop close AND Android backgrounding (`visibilitychange` / `pagehide`)
  useEffect(() => {
    const handleBeforeUnload = () => flushSave();
    const handlePageHide = () => flushSave();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushSave();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="min-w-0"
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      <EditorContent editor={editor} />
    </div>
  );
}
