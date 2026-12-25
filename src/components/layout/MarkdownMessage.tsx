import { useState, type ReactNode } from "react";
import { CheckIcon, CopyIcon } from "../ui/Icons";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { copyTextToClipboard } from "../../lib/clipboard";
import { useAutoDismiss } from "../../hooks/useAutoDismiss";

interface MarkdownMessageProps {
  content: string;
  isStreaming?: boolean;
}

function CodeBlock({
  language,
  code,
}: {
  language?: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  useAutoDismiss(copied, setCopied, false, 1500);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopied(true);
    }
  };

  return (
    <div className="my-3 rounded-[var(--radius-sm)] bg-recessed border border-hairline overflow-hidden">
      <div className="h-8 px-3 border-b border-hairline flex items-center justify-between text-[11px] font-mono text-secondary">
        <span>{language || "code"}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-secondary hover:text-primary transition-colors duration-150 hit-area cursor-pointer"
        >
          {copied ? (
            <>
              <CheckIcon className="w-3 h-3 text-accent" strokeWidth={1.6} />
              <span>Скопировано</span>
            </>
          ) : (
            <>
              <CopyIcon className="w-3 h-3" strokeWidth={1.6} />
              <span>Копировать</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-[13px] leading-[1.55] text-primary m-0">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownMessage({
  content,
  isStreaming = false,
}: MarkdownMessageProps) {
  return (
    <div className="min-w-0 text-[length:var(--text-body-size)] leading-[var(--text-body-leading)] text-primary [overflow-wrap:anywhere]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p({ children }) {
            return <p className="my-3 first:mt-0 last:mb-0">{children}</p>;
          },
          em({ children }) {
            return <em className="italic text-soft">{children}</em>;
          },
          strong({ children }) {
            return (
              <strong className="font-semibold text-primary">{children}</strong>
            );
          },
          blockquote({ children }) {
            return (
              <blockquote className="my-3 border-l-2 border-hairline pl-3.5 text-secondary">
                {children}
              </blockquote>
            );
          },
          ul({ children }) {
            return (
              <ul className="my-2.5 pl-5 list-disc space-y-1">{children}</ul>
            );
          },
          ol({ children }) {
            return (
              <ol className="my-2.5 pl-5 list-decimal space-y-1">
                {children}
              </ol>
            );
          },
          li({ children }) {
            return <li className="leading-[var(--text-body-leading)]">{children}</li>;
          },
          hr() {
            return <hr className="my-4 border-hairline" />;
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline [overflow-wrap:anywhere]"
              >
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="my-3 overflow-x-auto rounded-[var(--radius-sm)] border border-hairline">
                <table className="w-full border-collapse text-[13px]">
                  {children}
                </table>
              </div>
            );
          },
          thead({ children }) {
            return (
              <thead className="bg-recessed border-b border-hairline text-left text-secondary">
                {children}
              </thead>
            );
          },
          th({ children }) {
            return <th className="px-3 py-2 font-medium">{children}</th>;
          },
          td({ children }) {
            return (
              <td className="px-3 py-2 border-t border-hairline">{children}</td>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children }) {
            const match = /language-([\w-]+)/.exec(className || "");
            const rawText = extractText(children).replace(/\n$/, "");
            const isBlock = Boolean(match) || rawText.includes("\n");

            if (isBlock) {
              return <CodeBlock language={match?.[1]} code={rawText} />;
            }

            return (
              <code className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-recessed border border-hairline font-mono text-[0.88em] text-primary">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>

      {isStreaming && (
        <span
          aria-hidden="true"
          className="inline-block w-[6px] h-[15px] ml-1 align-middle bg-accent animate-pulse rounded-[1px]"
        />
      )}
    </div>
  );
}

function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join("");
  }
  if (node && typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return extractText(props?.children);
  }
  return "";
}
