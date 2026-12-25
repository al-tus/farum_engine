import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useDialogFocusTrap } from "../../hooks/useDialogFocusTrap";
import { ModalCloseButton, ModalShell } from "../ui";
import { CloseIcon, SearchIcon } from "../ui/Icons";
import { useCompactLayout } from "../../hooks/useCompactLayout";
import { FADE_CRISP, SPRING_TAB } from "../../lib/motion";
import { MobileSettingsFlow } from "../mobile";
import {
  SETTINGS_SECTIONS,
  SettingsSectionView,
  useSearchableSettingsItems,
  type SettingsSectionId,
} from "./SettingsSections";
import { SettingsSectionIcon } from "./SettingsSectionIcons";

interface SettingsModalProps {
  isOpen: boolean;
  initialSection?: SettingsSectionId;
  mobileInitialRoute?: "persona" | null;
  onClose: () => void;
}

const DESKTOP_NAV_GROUPS: { label: string; ids: SettingsSectionId[] }[] = [
  {
    label: "Приложение",
    ids: ["general", "appearance", "personas", "keybindings"],
  },
  {
    label: "ИИ и модели",
    ids: ["connections", "generation", "prompts", "assistants", "voice"],
  },
  {
    label: "Система",
    ids: ["data"],
  },
];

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
  const [sectionSubTab, setSectionSubTab] = useState<{
    section: SettingsSectionId;
    tab?: string;
    nonce: number;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const compactRef = useRef<HTMLDivElement>(null);

  // Desktop focus and dismissal live in <ModalShell>; MobileSettingsFlow owns
  // Escape and Back, since they step through its screens.
  useDialogFocusTrap(isOpen && isCompact, compactRef);

  const handleNavigateFromSearch = useCallback(
    (section: SettingsSectionId, subTab?: string) => {
      setSearchQuery("");
      setActiveSection(section);
      setSectionSubTab(
        subTab ? { section, tab: subTab, nonce: Date.now() } : null
      );
    },
    []
  );

  const items = useSearchableSettingsItems({
    onNavigate: handleNavigateFromSearch,
  });

  useEffect(() => {
    if (isOpen) {
      if (initialSection) {
        setActiveSection(initialSection);
        setSectionSubTab(null);
        setSearchQuery("");
      }
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen) setSearchQuery("");
  }, [isOpen]);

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

  if (isCompact) {
    return (
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={compactRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Настройки"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={FADE_CRISP}
            className="fixed inset-0 z-layer-modal bg-canvas overflow-hidden flex flex-col"
          >
            <MobileSettingsFlow
              isOpen={isOpen}
              initialSection={initialSection}
              initialMobileRoute={mobileInitialRoute}
              onClose={onClose}
            />
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Настройки"
      className="w-[75vw] min-w-[min(820px,100%)] max-w-[1160px] h-[75vh] min-h-[min(580px,100%)] max-h-[820px]"
    >
      {isOpen && (
        <div className="flex flex-1 min-h-0">
          {/* Left grouped navigation sidebar (240px) */}
          <aside className="w-[240px] shrink-0 bg-recessed border-r border-hairline flex flex-col">
            <div className="p-3.5 pb-2">
              <label className="relative flex items-center h-8 px-2.5 rounded-[var(--radius-sm)] bg-surface border border-hairline focus-within:border-accent/50 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)] transition-colors duration-150">
                <SearchIcon
                  className="w-[14px] h-[14px] text-secondary shrink-0"
                  strokeWidth={1.6}
                />
                <input
                  ref={searchRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск настроек…"
                  aria-label="Поиск настроек"
                  className="flex-1 min-w-0 bg-transparent pl-2 pr-1 text-[12.5px] text-primary placeholder:text-secondary focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Очистить поиск"
                    className="text-secondary hover:text-primary transition-colors duration-150 hit-area cursor-pointer"
                  >
                    <CloseIcon className="w-3 h-3" strokeWidth={1.6} />
                  </button>
                )}
              </label>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
              {DESKTOP_NAV_GROUPS.map((group) => (
                <div key={group.label} className="space-y-0.5">
                  <div className="px-2.5 pb-1.5 text-[11px] font-medium text-secondary">
                    {group.label}
                  </div>
                  {group.ids.map((id) => {
                    const meta = SETTINGS_SECTIONS.find((s) => s.id === id);
                    if (!meta) return null;
                    const isActive =
                      !normalizedQuery && activeSection === id;

                    return (
                      <button
                        key={id}
                        type="button"
                        data-press="card"
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          setSearchQuery("");
                          setSectionSubTab(null);
                          setActiveSection(id);
                        }}
                        className={[
                          "relative w-full h-[32px] px-2.5 rounded-[var(--radius-sm)] flex items-center gap-2.5 text-left text-[13px] transition-colors duration-150 cursor-pointer",
                          isActive
                            ? "text-primary font-medium"
                            : "text-secondary hover:text-primary hover:bg-hover",
                        ].join(" ")}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="settings-nav-pill"
                            transition={SPRING_TAB}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-[var(--radius-sm)] bg-elevated border border-hairline pointer-events-none"
                          />
                        )}
                        <SettingsSectionIcon
                          sectionId={id}
                          className="relative z-10 w-[15px] h-[15px] shrink-0"
                        />
                        <span className="relative z-10 truncate">
                          {meta.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="px-4 py-2.5 border-t border-hairline flex items-center justify-between text-[11px] text-secondary">
              <span>Закрыть</span>
              <kbd className="px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-input border border-hairline font-mono text-[11px] text-primary/80">
                Esc
              </kbd>
            </div>
          </aside>

          {/* Right scrollable content studio */}
          <main className="flex-1 min-w-0 bg-canvas flex flex-col">
            {/* Own row, so the close button never covers scrolled controls. */}
            <div className="flex justify-end px-3 pt-3 shrink-0">
              <ModalCloseButton onClick={onClose} label="Закрыть настройки" />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="max-w-[680px] mx-auto px-6 pt-1 pb-8 space-y-6">
              {normalizedQuery ? (
                <>
                  <div>
                <h2
                  className="text-[22px] font-semibold tracking-[-0.01em] text-primary"
                >
                  Результаты поиска
                </h2>
                    <p className="text-[13px] text-secondary mt-1">
                      Найдено пунктов: {matchedItems.length} по запросу «
                      {searchQuery.trim()}»
                    </p>
                  </div>

                  {matchedItems.length === 0 ? (
                    <div className="py-16 text-center space-y-1 rounded-[var(--radius-lg)] bg-card border border-hairline">
                      <p className="text-[13px] text-primary">
                        Совпадений не найдено
                      </p>
                      <p className="text-[12.5px] text-secondary">
                        Попробуйте изменить запрос или выбрать раздел слева.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-[var(--radius-lg)] bg-card border border-hairline divide-y divide-divider overflow-hidden">
                      {matchedItems.map((item) => (
                        <div key={item.id}>
                          {item.render(item.sectionLabel)}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {activeSection !== "personas" && (
                    <div>
                      <h2
                        className="text-[22px] font-semibold tracking-[-0.01em] text-primary"
                      >
                        {activeMeta.subtitle}
                      </h2>
                      <p className="text-[13px] text-secondary mt-1">
                        {activeMeta.description}
                      </p>
                    </div>
                  )}

                  <SettingsSectionView
                    sectionId={activeSection}
                    items={items}
                    subTab={
                      sectionSubTab?.section === activeSection
                        ? sectionSubTab.tab
                        : undefined
                    }
                    subTabNonce={
                      sectionSubTab?.section === activeSection
                        ? sectionSubTab.nonce
                        : undefined
                    }
                  />
                </>
              )}
            </div>
            </div>
          </main>
        </div>
      )}
    </ModalShell>
  );
}
