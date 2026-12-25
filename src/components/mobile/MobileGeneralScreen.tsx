import { ArrowLeftIcon } from "../ui/Icons";
import { useSettings } from "../../context/SettingsContext";
import { MobileHeader } from "./MobileHeader";
import { MobileSwitch } from "./MobileSwitch";

interface MobileGeneralScreenProps {
  onBack: () => void;
}

/**
 * Screen 16: Основные (General settings)
 */
export function MobileGeneralScreen({ onBack }: MobileGeneralScreenProps) {
  const { settings, updateSettings } = useSettings();
  const { sendShortcut, autoScroll, streaming, confirmDeleteChat } =
    settings.general;

  const enterToSend = sendShortcut === "enter";

  const items = [
    {
      id: "enter",
      title: "Отправка клавишей Enter",
      desc: enterToSend
        ? "Enter отправляет сообщение сразу"
        : "Enter делает перенос строки (удобно для ролевых постов)",
      checked: enterToSend,
      onChange: (checked: boolean) =>
        updateSettings((prev) => ({
          ...prev,
          general: {
            ...prev.general,
            sendShortcut: checked ? "enter" : "ctrl_enter",
          },
        })),
    },
    {
      id: "scroll",
      title: "Автопрокрутка к новым сообщениям",
      desc: "Прокручивать ленту вниз при появлении новой реплики",
      checked: autoScroll,
      onChange: (checked: boolean) =>
        updateSettings((prev) => ({
          ...prev,
          general: { ...prev.general, autoScroll: checked },
        })),
    },
    {
      id: "stream",
      title: "Стриминг ответов",
      desc: "Показывать текст постепенно, по мере печати ИИ",
      checked: streaming,
      onChange: (checked: boolean) =>
        updateSettings((prev) => ({
          ...prev,
          general: { ...prev.general, streaming: checked },
        })),
    },
    {
      id: "delete",
      title: "Подтверждение удаления чата",
      desc: "Запрашивать подтверждение перед удалением диалога",
      checked: confirmDeleteChat,
      onChange: (checked: boolean) =>
        updateSettings((prev) => ({
          ...prev,
          general: { ...prev.general, confirmDeleteChat: checked },
        })),
    },
  ];

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-canvas text-primary">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 cursor-pointer"
          >
            <ArrowLeftIcon className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            Основные
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-4">
        <section className="w-full min-w-0 px-4 rounded-[var(--radius-card)] bg-surface flex flex-col shrink-0">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className={[
                "min-h-[76px] py-3.5 flex items-center gap-3",
                idx < items.length - 1 ? "border-b border-hairline" : "",
              ].join(" ")}
            >
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <span className="text-[16px] leading-[22px] font-medium text-primary">
                  {item.title}
                </span>
                <span className="text-[13px] leading-[18px] text-secondary">
                  {item.desc}
                </span>
              </div>
              <MobileSwitch
                ariaLabel={item.title}
                checked={item.checked}
                onChange={item.onChange}
              />
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
