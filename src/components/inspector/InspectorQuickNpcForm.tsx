import { useState } from "react";
import { TextInput } from "../ui";

interface InspectorQuickNpcFormProps {
  /** Resolves to `true` once saved; the draft is kept on failure. */
  onCreate: (name: string, role: string) => Promise<boolean>;
  onCancel: () => void;
  onOpenCodex: () => void;
}

/** Name and role are enough to put a new character into the scene. */
export function InspectorQuickNpcForm({
  onCreate,
  onCancel,
  onOpenCodex,
}: InspectorQuickNpcFormProps) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");

  const submit = async () => {
    if (!name.trim()) return;
    if (await onCreate(name.trim(), role.trim())) onCancel();
  };

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--inspector-border)] bg-[var(--inspector-card-bg)] p-2.5 space-y-2">
      <TextInput
        aria-label="Имя персонажа"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Имя персонажа"
        autoFocus
        size="sm"
      />
      <TextInput
        aria-label="Роль персонажа"
        value={role}
        onChange={(e) => setRole(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder="Роль (опционально)"
        size="sm"
      />
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={onOpenCodex}
          className="h-7 text-[11px] text-[var(--inspector-ink-muted)] hover:text-accent cursor-pointer"
        >
          Открыть Кодекс
        </button>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-7 px-2 rounded-[var(--radius-sm)] bg-[var(--inspector-chip-bg)] border border-[var(--inspector-border)] text-[11px] text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)] cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={!name.trim()}
            onClick={() => void submit()}
            className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold text-on-accent cursor-pointer"
          >
            Добавить
          </button>
        </div>
      </div>
    </div>
  );
}
