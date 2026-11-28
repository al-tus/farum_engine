import { Fragment, useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil, RotateCw, X } from "lucide-react";
import type { Character, Message } from "../../types";

interface ChatFeedProps {
  character: Character;
  messages: Message[];
  onEditMessage: (messageId: string, newContent: string) => void;
  onRegenerateMessage: (messageId: string) => void;
}

function renderFormattedParagraph(paragraph: string) {
  const parts = paragraph.split(/(\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-muted">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function MessageContent({ content }: { content: string }) {
  const paragraphs = content.split(/\n\s*\n/);
  return (
    <div className="space-y-3.5 text-[15px] leading-[1.65] text-primary">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="whitespace-pre-wrap">
          {renderFormattedParagraph(paragraph)}
        </p>
      ))}
    </div>
  );
}

export function ChatFeed({
  character,
  messages,
  onEditMessage,
  onRegenerateMessage,
}: ChatFeedProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftContent, setDraftContent] = useState("");

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages.length, character.id]);

  const handleCopy = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === message.id ? null : prev));
      }, 1500);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const startEditing = (message: Message) => {
    setEditingId(message.id);
    setDraftContent(message.content);
  };

  const commitEdit = (messageId: string) => {
    const trimmed = draftContent.trim();
    if (trimmed) {
      onEditMessage(messageId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-[720px] mx-auto">
        {messages.length === 0 ? (
          <div className="py-16 border-b border-hairline">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-7 h-7 rounded-md bg-recessed border border-hairline flex items-center justify-center text-[11px] font-medium text-muted">
                {character.initials}
              </div>
              <span className="text-[14px] font-medium text-primary">
                {character.name}
              </span>
              <span className="text-[12px] text-muted">
                · {character.shortRole}
              </span>
            </div>
            <p className="text-[15px] leading-[1.65] text-muted">
              {character.description}
            </p>
          </div>
        ) : (
          <div>
            {messages.map((message) => {
              const isUser = message.role === "user";
              const isEditing = editingId === message.id;

              return (
                <article
                  key={message.id}
                  className="group py-5 border-b border-hairline last:border-b-0"
                >
                  {/* Editorial message header */}
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isUser ? (
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-3.5 rounded-[2px] bg-accent shrink-0"
                        />
                      ) : (
                        <span className="w-5 h-5 rounded-md bg-recessed border border-hairline flex items-center justify-center text-[10px] font-medium text-muted shrink-0">
                          {character.initials}
                        </span>
                      )}

                      <span className="text-[13px] font-medium text-primary truncate">
                        {message.authorName}
                      </span>

                      <span className="text-[11.5px] text-muted">
                        {message.timestamp}
                      </span>
                    </div>

                    {/* Quiet hover actions */}
                    {!isEditing && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                        <button
                          type="button"
                          onClick={() => handleCopy(message)}
                          aria-label="Копировать сообщение"
                          title="Копировать"
                          className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                        >
                          {copiedId === message.id ? (
                            <Check
                              className="w-3.5 h-3.5 text-accent"
                              strokeWidth={1.6}
                            />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => startEditing(message)}
                          aria-label="Редактировать сообщение"
                          title="Редактировать"
                          className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={1.6} />
                        </button>

                        {!isUser && (
                          <button
                            type="button"
                            onClick={() => onRegenerateMessage(message.id)}
                            aria-label="Регенерировать ответ"
                            title="Регенерировать"
                            className="w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                          >
                            <RotateCw
                              className="w-3.5 h-3.5"
                              strokeWidth={1.6}
                            />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Editorial content or inline editor */}
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={draftContent}
                        onChange={(e) => setDraftContent(e.target.value)}
                        rows={5}
                        className="w-full rounded-md bg-elevated border border-hairline focus:border-accent p-3 text-[15px] leading-[1.65] text-primary focus:outline-none resize-y"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="h-7 px-2.5 rounded-md border border-hairline text-[12px] text-muted hover:text-primary hover:bg-elevated flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.6} />
                          <span>Отмена</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => commitEdit(message.id)}
                          className="h-7 px-3 rounded-md bg-accent hover:bg-accent-hover text-[12px] font-medium text-primary transition-colors duration-150 cursor-pointer"
                        >
                          Сохранить
                        </button>
                      </div>
                    </div>
                  ) : (
                    <MessageContent content={message.content} />
                  )}
                </article>
              );
            })}
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
