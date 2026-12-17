import { ArrowLeft } from "lucide-react";
import { useSettings } from "../../context/SettingsContext";
import { MobileHeader } from "./MobileHeader";
import { MobileSlider } from "./MobileSlider";
import { MobileSwitch } from "./MobileSwitch";

interface MobileAppearanceScreenProps {
  onBack: () => void;
}

/**
 * Screen 9: Внешний вид и чтение
 */
export function MobileAppearanceScreen({ onBack }: MobileAppearanceScreenProps) {
  const { settings, updateSettings } = useSettings();
  const { readingFontSize, readingLineHeight, showTimestamps, showTokenCount } =
    settings.appearance;

  const lineText = Number(readingLineHeight).toFixed(2).replace(".", ",");

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-[#0A0A0A] text-[#F2F2F2]">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            Внешний вид и чтение
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-4">
        {/* Live message preview card */}
        <section
          aria-label="Пример сообщения"
          className="h-[232px] shrink-0 overflow-hidden px-5 py-4 rounded-[20px] border border-[#222222] bg-[#0A0A0A] flex flex-col gap-2"
        >
          <p
            style={{
              fontSize: `${readingFontSize}px`,
              lineHeight: readingLineHeight,
            }}
            className="italic text-[#ABABB2]"
          >
            Нора снимает очки и смотрит на тебя поверх бумаг.
          </p>
          <p
            style={{
              fontSize: `${readingFontSize}px`,
              lineHeight: readingLineHeight,
            }}
            className="text-[#F2F2F2]"
          >
            — Вы опоздали на последний паром с материка.
          </p>
          <div className="mt-auto flex items-center gap-3 text-[12px] text-[#8E8E93]">
            {showTimestamps && <span>13:24</span>}
            {showTokenCount && <span>~164 токена</span>}
          </div>
        </section>

        {/* Font size & line-height sliders */}
        <section className="px-4 py-3 rounded-[20px] bg-[#141414] flex flex-col gap-3 shrink-0">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[16px]">
              <label htmlFor="mobile-font-size">Размер текста</label>
              <span className="px-2.5 py-0.5 rounded-[10px] bg-[#2A1512] text-[#F07A62] text-[14px] font-medium tabular-nums">
                {readingFontSize} px
              </span>
            </div>
            <MobileSlider
              id="mobile-font-size"
              min={13}
              max={19}
              step={1}
              ticks={7}
              value={readingFontSize}
              onChange={(next) => {
                updateSettings((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, readingFontSize: next },
                }));
              }}
            />
          </div>

          <div className="h-[1px] bg-[#242424]" />

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[16px]">
              <label htmlFor="mobile-line-height">Межстрочный интервал</label>
              <span className="px-2.5 py-0.5 rounded-[10px] bg-[#2A1512] text-[#F07A62] text-[14px] font-medium tabular-nums">
                {lineText}
              </span>
            </div>
            <MobileSlider
              id="mobile-line-height"
              min={1.4}
              max={1.9}
              step={0.05}
              value={readingLineHeight}
              onChange={(raw) => {
                const next = Number(raw.toFixed(2));
                updateSettings((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, readingLineHeight: next },
                }));
              }}
            />
          </div>
        </section>

        {/* Switches */}
        <section className="px-4 rounded-[20px] bg-[#141414] flex flex-col shrink-0">
          <div className="h-[60px] border-b border-[#242424] flex items-center justify-between gap-3">
            <span className="text-[16px] text-[#F2F2F2]">Время сообщений</span>
            <MobileSwitch
              ariaLabel="Время сообщений"
              checked={showTimestamps}
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, showTimestamps: checked },
                }))
              }
            />
          </div>

          <div className="h-[60px] flex items-center justify-between gap-3">
            <span className="text-[16px] text-[#F2F2F2]">Счётчик токенов</span>
            <MobileSwitch
              ariaLabel="Счётчик токенов"
              checked={showTokenCount}
              onChange={(checked) =>
                updateSettings((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, showTokenCount: checked },
                }))
              }
            />
          </div>
        </section>
      </main>
    </div>
  );
}
