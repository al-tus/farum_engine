import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ChevronRight,
  Database,
  FileText,
  Keyboard,
  Plug,
  Search,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Type,
  Volume2,
  X,
} from "lucide-react";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { useBackHandler } from "../../lib/backHandler";
import { FADE_CRISP, SPRING_POP, SPRING_TAB } from "../../lib/motion";
import { MobileSettingsFlow } from "../mobile";
import {
  SETTINGS_SECTIONS,
  SettingsSectionView,
  useSearchableSettingsItems,
  type SettingsSectionId,
} from "./SettingsSections";

interface SettingsModalProps {
  isOpen: boolean;
  initialSection?: SettingsSectionId;
  mobileInitialRoute?: "persona" | null;
  onClose: () => void;
}

const SECTION_ICONS: Record<
  SettingsSectionId,
  ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  general: Sliders,
  appearance: Type,
  connections: Plug,
  generation: SlidersHorizontal,
  prompts: FileText,
  assistants: Sparkles,
  voice: Volume2,
  keybindings: Keyboard,
  data: Database,
};

export function SettingsModal({
  isOpen,
  initialSection,
  mobileInitialRoute,
  onClose,
}: SettingsModalProps) {
  const isCompact = useCompactLayout();
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(
    initialSection ?? "general"
  );
  const [mobileShowContent, setMobileShowContent] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const items = useSearchableSettingsItems();

  useEffect(() => {
    if (isOpen) {
      if (initialSection) {
        setActiveSection(initialSection);
        setSearchQuery("");
      }
      // If opened straight into a specific section (e.g. from Inspector -> Generation), go right into content on mobile
      setMobileShowContent(Boolean(initialSection && initialSection !== "general"));
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen || isCompact) {
      if (!isOpen) setSearchQuery("");
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isCompact, onClose]);

  useBackHandler(
    isOpen && !isCompact,
    () => {
      onClose();
      return true;
    },
    60
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchedItems = useMemo(() => {
    if (!normalizedQuery) return [];
    return items.filter((item) => {
      const haystack = [
        item.title,
        item.description ?? "",
        item.sectionLabel,
        item.groupTitle,
        item.keywords,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [items, normalizedQuery]);

  const activeMeta =
    SETTINGS_SECTIONS.find((s) => s.id === activeSection) ??
    SETTINGS_SECTIONS[0];

  const showNavPane = !isCompact || (!mobileShowContent && !normalizedQuery);
  const showContentPane = !isCompact || mobileShowContent || Boolean(normalizedQuery);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_CRISP}
          className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.72)] flex items-center justify-center p-0 md:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={isCompact ? { opacity: 0, y: 12 } : { opacity: 0, scale: 0.965, y: 8 }}
            animate={isCompact ? { opacity: 1, y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isCompact ? { opacity: 0, y: 8 } : { opacity: 0, scale: 0.975, y: 4 }}
            transition={SPRING_POP}
            className={
              isCompact
                ? "w-full h-full min-w-0 max-w-full max-h-none rounded-none border-0 bg-[#0A0A0A] overflow-hidden flex flex-col"
                : "w-full h-full max-w-none max-h-none rounded-none border-0 md:w-[920px] md:max-w-[94vw] md:h-[630px] md:max-h-[86vh] md:rounded-[var(--radius-lg)] md:border md:border-hairline bg-canvas overflow-hidden flex"
            }
          >
            {isCompact ? (
              <MobileSettingsFlow
                isOpen={isOpen}
                initialSection={initialSection}
                initialMobileRoute={mobileInitialRoute}
                onClose={onClose}
              />
            ) : (
            <>
            {/* Left IDE navigation column (full-width menu on compact mobile) */}
            {showNavPane && (
              <aside className="w-full md:w-[220px] shrink-0 bg-recessed md:border-r border-hairline flex flex-col">
                {isCompact && (
                  <div className="h-12 px-4 border-b border-hairline flex items-center justify-between shrink-0">
                    <h2
                      id="settings-modal-title"
                      className="text-[15px] font-medium text-primary"
                    >
                      Настройки
                    </h2>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Закрыть настройки"
                      className="w-9 h-9 -mr-1.5 rounded-[var(--radius-sm)] flex items-center justify-center text-muted active:text-primary active:bg-elevated transition-colors duration-150 cursor-pointer"
                    >
                      <X className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                  </div>
                )}

                <div className="p-3 border-b border-hairline">
                  <label className="relative flex items-center h-9 md:h-8 px-2.5 rounded-[var(--radius-sm)] bg-elevated border border-hairline focus-within:border-accent transition-colors duration-150">
                    <Search
                      className="w-3.5 h-3.5 text-muted shrink-0"
                      strokeWidth={1.6}
                    />
                    <input
                      ref={searchRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Поиск настроек..."
                      aria-label="Поиск настроек"
                      className="flex-1 min-w-0 bg-transparent pl-2 pr-1 text-[14px] md:text-[12.5px] text-primary placeholder:text-muted focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Очистить поиск"
                        className="text-muted hover:text-primary transition-colors duration-150 cursor-pointer"
                      >
                        <X className="w-3 h-3" strokeWidth={1.6} />
                      </button>
                    )}
                  </label>
                </div>

                <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
                  {SETTINGS_SECTIONS.map((section) => {
                    const Icon = SECTION_ICONS[section.id];
                    const isActive =
                      !isCompact && !normalizedQuery && activeSection === section.id;

                    return (
                      <button
                        key={section.id}
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setActiveSection(section.id);
                          if (isCompact) {
                            setMobileShowContent(true);
                          }
                        }}
                        className={[
                          "relative w-full px-3 md:px-2.5 py-2.5 md:py-2 rounded-[var(--radius-sm)] flex items-center gap-2.5 text-left transition-colors duration-150 cursor-pointer",
                          isActive
                            ? "text-primary"
                            : "text-muted hover:text-primary hover:bg-elevated/50",
                        ].join(" ")}
                      >
                        {isActive && (
                          <>
                            <motion.span
                              layoutId="settings-nav-pill"
                              transition={SPRING_TAB}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-[var(--radius-sm)] bg-elevated pointer-events-none"
                            />
                            <motion.span
                              layoutId="settings-nav-stripe"
                              transition={SPRING_TAB}
                              aria-hidden="true"
                              className="absolute left-0 top-1.5 bottom-1.5 w-[2px] bg-accent rounded-r-sm pointer-events-none"
                            />
                          </>
                        )}
                        <Icon
                          className={[
                            "relative z-10 w-4 h-4 shrink-0 transition-colors duration-150",
                            isActive || isCompact ? "text-accent" : "text-muted",
                          ].join(" ")}
                          strokeWidth={1.6}
                        />
                        <div className="relative z-10 min-w-0 flex-1">
                          <div className="text-[14px] md:text-[13px] font-medium leading-tight truncate text-primary md:text-inherit">
                            {section.label}
                          </div>
                          {isCompact && (
                            <div className="text-[11.5px] text-muted truncate mt-0.5">
                              {section.subtitle}
                            </div>
                          )}
                        </div>
                        {isCompact && (
                          <ChevronRight
                            className="w-4 h-4 text-muted shrink-0"
                            strokeWidth={1.6}
                          />
                        )}
                      </button>
                    );
                  })}
                </nav>

                <div className="hidden md:flex px-3 py-2.5 border-t border-hairline items-center justify-between text-[11px] text-muted">
                  <span>Закрыть</span>
                  <kbd className="px-1.5 py-0.5 rounded-[4px] bg-elevated border border-hairline font-mono text-[10.5px] text-primary">
                    Esc
                  </kbd>
                </div>
              </aside>
            )}

            {/* Right scrollable content area */}
            {showContentPane && (
              <div className="flex-1 min-w-0 flex flex-col bg-canvas">
                <header className="px-4 md:px-6 py-3.5 md:py-4 border-b border-hairline flex items-start justify-between gap-3 shrink-0">
                  <div className="flex items-start gap-2 min-w-0">
                    {isCompact && (
                      <button
                        type="button"
                        onClick={() => {
                          if (normalizedQuery) {
                            setSearchQuery("");
                          } else {
                            setMobileShowContent(false);
                          }
                        }}
                        aria-label="Назад к разделам"
                        className="w-8 h-8 -ml-1.5 -mt-0.5 rounded-[var(--radius-sm)] flex items-center justify-center text-muted active:text-primary active:bg-elevated transition-colors cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
                      </button>
                    )}

                    <div className="min-w-0">
                      {normalizedQuery ? (
                        <>
                          <h2
                            id="settings-modal-title"
                            className="text-[15px] font-medium text-primary"
                          >
                            Результаты поиска
                          </h2>
                          <p className="text-[12px] text-muted mt-0.5">
                            Найдено пунктов: {matchedItems.length} по запросу «
                            {searchQuery.trim()}»
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2
                              id="settings-modal-title"
                              className="text-[15px] font-medium text-primary"
                            >
                              {activeMeta.label}
                            </h2>
                            <span className="text-[12px] text-muted">
                              · {activeMeta.subtitle}
                            </span>
                          </div>
                          <p className="text-[12px] text-muted mt-0.5">
                            {activeMeta.description}
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть настройки"
                    className="w-8 h-8 md:w-7 md:h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" strokeWidth={1.6} />
                  </button>
                </header>

                <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 md:py-5">
                  {normalizedQuery ? (
                    matchedItems.length === 0 ? (
                      <div className="py-16 text-center space-y-1">
                        <p className="text-[13.5px] text-primary">
                          Совпадений не найдено
                        </p>
                        <p className="text-[12px] text-muted">
                          Попробуйте изменить запрос или выбрать раздел.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-hairline">
                        {matchedItems.map((item) => (
                          <div key={item.id}>{item.render(item.sectionLabel)}</div>
                        ))}
                      </div>
                    )
                  ) : (
                    <SettingsSectionView sectionId={activeSection} items={items} />
                  )}
                </div>
              </div>
            )}
            </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
