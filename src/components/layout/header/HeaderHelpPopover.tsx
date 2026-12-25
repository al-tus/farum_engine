import { type ReactNode } from "react";
import { HelpIcon } from "../../ui/Icons";
import { HEADER_TONE, HeaderPopover, type HeaderTone } from "./HeaderPopover";

interface HeaderHelpPopoverProps {
  tone?: HeaderTone;
  label: string;
  heading: string;
  steps: { title: ReactNode; body: ReactNode }[];
}

/** `?` in the desktop header: three numbered steps about the current mode. */
export function HeaderHelpPopover({
  tone = "shell",
  label,
  heading,
  steps,
}: HeaderHelpPopoverProps) {
  const t = HEADER_TONE[tone];
  return (
    <HeaderPopover
      tone={tone}
      label={label}
      icon={<HelpIcon className="w-4 h-4" strokeWidth={1.7} />}
      panelClassName="w-[312px] p-3.5 space-y-3"
    >
      {() => (
        <>
          <div className={`text-[12.5px] font-semibold ${t.ink}`}>{heading}</div>
          <ol className={`space-y-2.5 text-[12px] leading-[1.5] ${t.inkMuted}`}>
            {steps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-subtle text-accent text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {idx + 1}
                </span>
                <span>
                  <strong className={`${t.ink} font-medium`}>{step.title}</strong>{" "}
                  {step.body}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </HeaderPopover>
  );
}

export function HeaderKbd({
  tone = "shell",
  children,
}: {
  tone?: HeaderTone;
  children: ReactNode;
}) {
  const t = HEADER_TONE[tone];
  return (
    <kbd
      className={`px-1 py-0.5 rounded ${t.well} border ${t.border} text-[10.5px] font-mono ${t.ink}`}
    >
      {children}
    </kbd>
  );
}
