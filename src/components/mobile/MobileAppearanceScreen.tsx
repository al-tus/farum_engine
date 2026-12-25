import { CheckIcon, ArrowLeftIcon } from "../ui/Icons";
import { ColorPickerPill } from "../ui";
import { useSettings } from "../../context/SettingsContext";
import { THEME_PRESETS, getThemePreset } from "../../lib/themes";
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
  const {
    themePreset,
    customTheme,
    readingFontSize,
    readingLineHeight,
    showTimestamps,
    showTokenCount,
  } = settings.appearance;

  const displayedColors =
    themePreset === "custom"
      ? customTheme
      : getThemePreset(themePreset).colors;

  const activePresetName =
    themePreset === "custom" ? "Своя" : getThemePreset(themePreset).name;

  const updateCustomColor = (
    key: "background" | "foreground" | "accent",
    hex: string
  ) => {
    updateSettings((prev) => {
      const base =
        prev.appearance.themePreset === "custom"
          ? prev.appearance.customTheme
          : getThemePreset(prev.appearance.themePreset).colors;
      return {
        ...prev,
        appearance: {
          ...prev.appearance,
          themePreset: "custom",
          customTheme: { ...base, [key]: hex },
        },
      };
    });
  };

  const lineText = Number(readingLineHeight).toFixed(2).replace(".", ",");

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
            Внешний вид и чтение
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-4">
        {/* Live message preview card */}
        <section
          aria-label="Пример сообщения"
          className="min-h-[200px] shrink-0 px-5 py-4 rounded-[var(--radius-card)] border border-hairline bg-canvas flex flex-col gap-2"
        >
          <p
            style={{
              fontSize: `${readingFontSize}px`,
              lineHeight: readingLineHeight,
            }}
            className="italic text-secondary"
          >
            Нора снимает очки и смотрит на тебя поверх бумаг.
          </p>
          <p
            style={{
              fontSize: `${readingFontSize}px`,
              lineHeight: readingLineHeight,
            }}
            className="text-primary"
          >
            — Вы опоздали на последний паром с материка.
          </p>
          <div className="mt-auto pt-2 flex items-center gap-3 text-[12px] text-secondary">
            {showTimestamps && <span>13:24</span>}
            {showTokenCount && <span>~164 токена</span>}
          </div>
        </section>

        {/* Theme preset & custom palette */}
        <section
          aria-label="Тема оформления"
          className="px-4 py-3.5 rounded-[var(--radius-card)] bg-surface flex flex-col gap-3 shrink-0"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-medium text-primary">
              Тема оформления
            </h2>
            <span className="text-[13px] text-secondary truncate">
              {activePresetName}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {THEME_PRESETS.map((preset) => {
              const isActive = themePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-press="card"
                  aria-pressed={isActive}
                  onClick={() =>
                    updateSettings((prev) => ({
                      ...prev,
                      appearance: {
                        ...prev.appearance,
                        themePreset: preset.id,
                        customTheme: { ...preset.colors },
                      },
                    }))
                  }
                  className={[
                    "min-h-[48px] px-2.5 py-2.5 rounded-[var(--radius-touch)] border flex items-center gap-2 text-left transition-colors cursor-pointer min-w-0",
                    isActive
                      ? "border-accent bg-accent-subtle text-primary"
                      : "border-hairline bg-canvas text-primary active:bg-hover",
                  ].join(" ")}
                >
                  <span
                    aria-hidden="true"
                    className="w-5 h-5 rounded-full border border-hairline shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: preset.colors.background }}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: preset.colors.accent }}
                    />
                  </span>
                  <span className="text-[13px] font-medium truncate flex-1 min-w-0">
                    {preset.name}
                  </span>
                  {isActive && (
                    <CheckIcon
                      className="w-3.5 h-3.5 text-accent shrink-0"
                      strokeWidth={2}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="h-[1px] bg-divider" />

          <div className="flex flex-col">
            <div className="min-h-[48px] flex items-center justify-between gap-3">
              <span className="text-[15px] text-primary">Фон</span>
              <ColorPickerPill
                ariaLabel="Фон"
                value={displayedColors.background}
                onChange={(hex) => updateCustomColor("background", hex)}
              />
            </div>
            <div className="min-h-[48px] flex items-center justify-between gap-3">
              <span className="text-[15px] text-primary">Текст</span>
              <ColorPickerPill
                ariaLabel="Текст"
                value={displayedColors.foreground}
                onChange={(hex) => updateCustomColor("foreground", hex)}
              />
            </div>
            <div className="min-h-[48px] flex items-center justify-between gap-3">
              <span className="text-[15px] text-primary">Акцент</span>
              <ColorPickerPill
                ariaLabel="Акцент"
                value={displayedColors.accent}
                onChange={(hex) => updateCustomColor("accent", hex)}
              />
            </div>
          </div>
        </section>

        {/* Font size & line-height sliders */}
        <section className="px-4 py-3 rounded-[var(--radius-card)] bg-surface flex flex-col gap-3 shrink-0">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[16px]">
              <label htmlFor="mobile-font-size">Размер текста</label>
              <span className="px-2.5 py-0.5 rounded-[var(--radius-lg)] bg-accent-subtle text-accent text-[14px] font-medium tabular-nums">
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

          <div className="h-[1px] bg-divider" />

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[16px]">
              <label htmlFor="mobile-line-height">Межстрочный интервал</label>
              <span className="px-2.5 py-0.5 rounded-[var(--radius-lg)] bg-accent-subtle text-accent text-[14px] font-medium tabular-nums">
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
        <section className="px-4 rounded-[var(--radius-card)] bg-surface flex flex-col shrink-0">
          <div className="h-[60px] border-b border-hairline flex items-center justify-between gap-3">
            <span className="text-[16px] text-primary">Время сообщений</span>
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
            <span className="text-[16px] text-primary">Счётчик токенов</span>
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
