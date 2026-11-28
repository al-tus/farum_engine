import { SlidersHorizontal, Sparkles, UserRound } from "lucide-react";
import type { Character, GenerationParams } from "../../types";

interface InspectorDrawerProps {
  isOpen: boolean;
  character: Character;
  params: GenerationParams;
  onUpdateParams: (next: GenerationParams) => void;
}

export function InspectorDrawer({
  isOpen,
  character,
  params,
  onUpdateParams,
}: InspectorDrawerProps) {
  return (
    <aside
      aria-label="Инспектор персонажа и параметров"
      className={[
        "shrink-0 bg-recessed flex flex-col overflow-hidden transition-[width] duration-150",
        isOpen ? "w-[280px] border-l border-hairline" : "w-0 border-l-0",
      ].join(" ")}
    >
      <div className="w-[280px] h-full overflow-y-auto flex flex-col">
        {/* Character summary */}
        <section className="p-4 border-b border-hairline space-y-3">
          <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
            <UserRound className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Персонаж</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-elevated border border-hairline flex items-center justify-center text-[13px] font-medium text-primary shrink-0">
              {character.initials}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-primary truncate">
                {character.name}
              </div>
              <div className="text-[12px] text-muted truncate">
                {character.shortRole}
              </div>
            </div>
          </div>

          <p className="text-[12.5px] leading-[1.55] text-muted">
            {character.description}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {character.tags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-md bg-accent-subtle text-accent text-[11px] font-medium"
              >
                {tag}
              </span>
            ))}
          </div>
        </section>

        {/* System prompt */}
        <section className="p-4 border-b border-hairline space-y-2.5">
          <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Системный промпт</span>
          </div>

          <div className="rounded-md bg-canvas border border-hairline p-2.5 text-[12.5px] leading-[1.55] text-muted">
            {character.systemPrompt}
          </div>
        </section>

        {/* Generation parameters stub */}
        <section className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider text-muted">
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Параметры генерации</span>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-muted">Temperature</span>
                <span className="font-mono text-primary">
                  {params.temperature.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={params.temperature}
                onChange={(e) =>
                  onUpdateParams({
                    ...params,
                    temperature: Number(e.target.value),
                  })
                }
                className="w-full accent-[#DB5A42] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-muted">Top P</span>
                <span className="font-mono text-primary">
                  {params.topP.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={params.topP}
                onChange={(e) =>
                  onUpdateParams({
                    ...params,
                    topP: Number(e.target.value),
                  })
                }
                className="w-full accent-[#DB5A42] cursor-pointer"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
                <div className="text-[11px] text-muted">Контекст</div>
                <div className="text-[13px] font-mono text-primary mt-0.5">
                  {params.contextLength}
                </div>
              </div>
              <div className="rounded-md bg-canvas border border-hairline px-2.5 py-2">
                <div className="text-[11px] text-muted">Макс. токенов</div>
                <div className="text-[13px] font-mono text-primary mt-0.5">
                  {params.maxTokens}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}
