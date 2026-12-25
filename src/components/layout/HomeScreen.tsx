import { motion } from "motion/react";
import chatWithCharMobImg from "../../assets/chat-with-char-mob-img.jpg";
import dgCoverImg from "../../assets/dg-cover-img.jpg";
import gmCoverImg from "../../assets/gm-cover-img.jpg";
import storyCoverImg from "../../assets/story-cover-img.jpg";
import { useChat } from "../../context/ChatContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { useCanHover } from "../../hooks/useCanHover";
import { getInitials, stripMarkdown } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_POP } from "../../lib/motion";
import type { ChatSummary } from "../../types";
import { MobileHeader } from "../mobile";
import {
  AdventureIcon,
  ArrowRightIcon,
  CharacterAvatar,
  FatumLogo,
  MenuIcon,
  SearchIcon,
  SettingsIcon,
  StoryIcon,
} from "../ui";

interface HomeScreenProps {
  isCompact?: boolean;
  onOpenSidebar?: () => void;
  onOpenSettings?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenLibrary: () => void;
  onOpenCreateCampaign: () => void;
  onOpenCreateStory: () => void;
}

function formatSessionTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) {
    return date.toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) {
    return "Вчера";
  }
  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
  });
}

function getSessionModeLabel(mode: ChatSummary["mode"]): string {
  if (mode === "gm") return "GM";
  if (mode === "story") return "История";
  return "Персонаж";
}

interface ModeCardProps {
  title: string;
  subtitle: string;
  cover: string;
  coverClassName?: string;
  onClick: () => void;
}

function MobileModeCard({
  title,
  subtitle,
  cover,
  coverClassName = "",
  onClick,
}: ModeCardProps) {
  return (
    <button
      type="button"
      data-press="card"
      onClick={onClick}
      className="relative h-[200px] rounded-[var(--radius-card)] bg-poster text-white text-left overflow-hidden cursor-pointer"
    >
      <img
        src={cover}
        alt=""
        draggable={false}
        className={`absolute inset-0 w-full h-full object-cover select-none ${coverClassName}`}
      />
      <span className="home-cover-mobile-scrim absolute inset-x-0 bottom-0 pt-10 px-3.5 pb-3.5 flex flex-col gap-1">
        <span className="text-[17px] leading-[22px] font-semibold text-white">
          {title}
        </span>
        <span className="text-[13px] leading-[18px] text-white/80">
          {subtitle}
        </span>
      </span>
    </button>
  );
}

function DesktopModeCard({
  title,
  subtitle,
  cover,
  coverClassName = "",
  canHover,
  onClick,
}: ModeCardProps & { canHover: boolean }) {
  return (
    <motion.button
      type="button"
      data-press="card"
      onClick={onClick}
      whileHover={canHover ? { y: -2 } : undefined}
      transition={SPRING_POP}
      className="group relative h-[216px] sm:h-[236px] w-full rounded-[var(--radius-lg)] border border-hairline hover:border-accent/55 bg-poster overflow-hidden text-left cursor-pointer focus-visible:border-accent"
    >
      <img
        src={cover}
        alt=""
        draggable={false}
        className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] select-none ${coverClassName}`}
      />
      <div
        aria-hidden="true"
        className="home-cover-vignette absolute inset-0 pointer-events-none"
      />
      <div className="relative z-10 h-full flex flex-col justify-end p-4">
        <h3 className="text-[15px] font-semibold text-white leading-snug">
          {title}
        </h3>
        <p className="text-[12.5px] leading-[1.4] min-h-[2.8em] text-white/75 mt-1">
          {subtitle}
        </p>
      </div>
    </motion.button>
  );
}

export function HomeScreen({
  isCompact = false,
  onOpenSidebar,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenLibrary,
  onOpenCreateCampaign,
  onOpenCreateStory,
}: HomeScreenProps) {
  const canHover = useCanHover();
  const { chats, selectChat, resolveChatPersonaName } = useChat();
  const lastChat = chats[0] ?? null;
  const lastChatAvatarUrl = useAvatarUrl(lastChat?.characterAvatarPath);

  if (isCompact) {
    const lastChatTitle =
      lastChat?.mode === "standard"
        ? lastChat.characterName || lastChat.title
        : lastChat?.title || "";
    const lastChatPreview =
      lastChat?.lastMessagePreview?.trim() ||
      (lastChat?.mode === "gm"
        ? "Приключение"
        : lastChat?.mode === "story"
          ? "История"
          : "Открыть диалог…");

    return (
      <div className="flex-1 min-h-0 flex flex-col bg-canvas text-primary overflow-hidden">
        <MobileHeader
          left={
            onOpenSidebar ? (
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label="Список чатов"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
              >
                <MenuIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : (
              <div className="w-3 shrink-0" />
            )
          }
          center={
            <FatumLogo
              variant="regular"
              className="h-[18px] w-auto text-primary select-none"
            />
          }
          right={
            onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Настройки"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-primary active:opacity-70 transition-opacity cursor-pointer"
              >
                <SettingsIcon className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : null
          }
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-6">
          {lastChat && (
            <section className="flex flex-col gap-2 shrink-0">
              <h2 className="text-[14px] leading-[20px] font-medium text-secondary">
                Продолжить
              </h2>
              <motion.button
                type="button"
                data-press="card"
                transition={SPRING_POP}
                onClick={() => void selectChat(lastChat.id)}
                className="h-[80px] px-4 rounded-[var(--radius-card)] border border-accent/35 bg-accent-surface text-primary text-left flex items-center gap-3 cursor-pointer"
              >
                {lastChatAvatarUrl ? (
                  <img
                    src={lastChatAvatarUrl}
                    alt={lastChatTitle}
                    draggable={false}
                    className="w-12 h-12 rounded-[var(--radius-touch)] object-cover shrink-0 bg-accent-subtle select-none"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-[var(--radius-touch)] bg-accent-subtle text-accent text-[16px] font-semibold flex items-center justify-center shrink-0">
                    {lastChat.mode === "gm" ? (
                      <AdventureIcon className="w-5 h-5" strokeWidth={1.8} />
                    ) : lastChat.mode === "story" ? (
                      <StoryIcon className="w-5 h-5" strokeWidth={1.8} />
                    ) : (
                      getInitials(lastChatTitle)
                    )}
                  </span>
                )}

                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="text-[16px] leading-[20px] font-semibold text-primary truncate">
                    {lastChatTitle}
                  </span>
                  <span className="text-[14px] leading-[20px] text-secondary truncate">
                    {lastChatPreview}
                  </span>
                </span>

                <ArrowRightIcon
                  className="w-5 h-5 text-accent shrink-0"
                  strokeWidth={1.8}
                />
              </motion.button>
            </section>
          )}

          <section className="flex flex-col gap-3 shrink-0">
            <h2 className="text-[14px] leading-[20px] font-medium text-secondary">
              Начать новое
            </h2>

            <motion.button
              type="button"
              data-press="card"
              transition={SPRING_POP}
              onClick={onOpenLibrary}
              className="relative h-[240px] w-full rounded-[var(--radius-card)] bg-poster text-white text-left overflow-hidden cursor-pointer"
            >
              <img
                src={chatWithCharMobImg}
                alt=""
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover object-center select-none"
              />
              <span
                className="home-cover-mobile-scrim absolute inset-x-0 bottom-0 pt-12 px-4 pb-4 flex flex-col gap-1"
              >
                <span className="text-[20px] leading-[26px] font-semibold text-white">
                  Общение с персонажами
                </span>
                <span className="text-[14px] leading-[20px] text-white/80">
                  Живые диалоги один на один
                </span>
              </span>
            </motion.button>

            <div className="grid grid-cols-2 gap-3">
              <MobileModeCard
                title="Приключение"
                subtitle="Мир отвечает на ваши решения"
                cover={gmCoverImg}
                coverClassName="object-[42%_50%]"
                onClick={onOpenCreateCampaign}
              />

              <MobileModeCard
                title="История"
                subtitle="Пишите прозу вместе с ИИ"
                cover={storyCoverImg}
                coverClassName="object-[50%_55%]"
                onClick={onOpenCreateStory}
              />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const recentSessions = chats.slice(0, 4);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-canvas overflow-hidden">
      <div className="flex-1 min-h-0 flex items-start sm:items-center justify-center p-5 sm:p-8 overflow-y-auto bg-canvas">
        <div className="w-full max-w-[820px] my-auto flex flex-col gap-7">
          {/* Command Bar (Ctrl+K) */}
          <button
            type="button"
            data-press="card"
            onClick={onOpenCommandPalette}
            className="w-full h-11 px-4 rounded-[var(--radius-lg)] bg-surface border border-hairline hover:border-accent/40 text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer group"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <SearchIcon
                className="w-[15px] h-[15px] text-secondary group-hover:text-accent transition-colors shrink-0"
                strokeWidth={1.6}
              />
              <span className="text-[13px] text-secondary group-hover:text-primary/80 transition-colors truncate">
                Найти персонажа, кампанию, запись Кодекса или начать сессию…
              </span>
            </span>
            <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-chip border border-hairline text-[11px] font-mono text-secondary shrink-0">
              Ctrl K
            </span>
          </button>

          {/* Modes Row */}
          <section className="flex flex-col gap-2.5">
            <h2 className="text-[12px] font-medium text-secondary">
              Режимы работы
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
              <DesktopModeCard
                title="Персонажи"
                subtitle="Диалоги 1-на-1 из библиотеки"
                cover={dgCoverImg}
                coverClassName="object-top"
                canHover={canHover}
                onClick={onOpenLibrary}
              />
              <DesktopModeCard
                title="Приключение"
                subtitle="GM-кампания и Кодекс мира"
                cover={gmCoverImg}
                canHover={canHover}
                onClick={onOpenCreateCampaign}
              />
              <DesktopModeCard
                title="История"
                subtitle="Соавторство прозы с паспортом"
                cover={storyCoverImg}
                coverClassName="object-[50%_55%]"
                canHover={canHover}
                onClick={onOpenCreateStory}
              />
            </div>
          </section>

          {/* Recent Sessions Table */}
          {recentSessions.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <h2 className="text-[12px] font-medium text-secondary">
                Недавние сессии
              </h2>
              <div className="rounded-[var(--radius-lg)] bg-surface border border-hairline overflow-hidden divide-y divide-hairline">
                {recentSessions.map((chat, index) => {
                  const isFirst = index === 0;
                  const isGm = chat.mode === "gm";
                  const isStory = chat.mode === "story";
                  const displayName =
                    isGm || isStory
                      ? chat.title
                      : chat.characterName || chat.title;
                  const rawPreview = stripMarkdown(chat.lastMessagePreview ?? "");
                  const preview = rawPreview
                    ? isStory
                      ? rawPreview
                      : applyMessageMacros(
                          rawPreview,
                          displayName,
                          resolveChatPersonaName(chat)
                        )
                    : isGm
                      ? "GM-кампания"
                      : isStory
                        ? "Чистая глава"
                        : "Открыть диалог…";
                  const modeLabel = getSessionModeLabel(chat.mode);
                  const timestamp = formatSessionTimestamp(chat.updatedAt);

                  return (
                    <button
                      key={chat.id}
                      type="button"
                      data-press="none"
                      onClick={() => void selectChat(chat.id)}
                      className={[
                        "w-full h-[62px] px-3.5 flex items-center gap-3 text-left transition-colors duration-150 cursor-pointer",
                        isFirst
                          ? "bg-accent-surface/80 hover:bg-accent-surface"
                          : "hover:bg-hover",
                      ].join(" ")}
                    >
                      {isGm ? (
                        <span
                          className={[
                            "w-8 h-8 rounded-[var(--radius-md)] border flex items-center justify-center shrink-0",
                            isFirst
                              ? "bg-accent-subtle border-accent/30 text-accent"
                              : "bg-chip border-hairline text-secondary",
                          ].join(" ")}
                        >
                          <AdventureIcon className="w-4 h-4" strokeWidth={1.6} />
                        </span>
                      ) : isStory ? (
                        <span
                          className={[
                            "w-8 h-8 rounded-[var(--radius-md)] border flex items-center justify-center shrink-0",
                            isFirst
                              ? "bg-accent-subtle border-accent/30 text-accent"
                              : "bg-chip border-hairline text-secondary",
                          ].join(" ")}
                        >
                          <StoryIcon className="w-4 h-4" strokeWidth={1.6} />
                        </span>
                      ) : (
                        <CharacterAvatar
                          name={displayName}
                          avatarPath={chat.characterAvatarPath}
                          size="sm"
                          active={isFirst}
                        />
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-medium text-primary truncate leading-snug">
                          {displayName}
                        </div>
                        <div className="text-[12px] text-secondary truncate mt-0.5 leading-snug">
                          {preview}
                        </div>
                      </div>

                      <span
                        className={[
                          "px-2 py-0.5 rounded-[var(--radius-xs)] text-[11px] font-medium shrink-0",
                          isFirst
                            ? "bg-accent-subtle text-accent"
                            : "bg-chip text-secondary",
                        ].join(" ")}
                      >
                        {modeLabel}
                      </span>

                      {timestamp && (
                        <span className="text-[12px] font-mono text-secondary tabular-nums shrink-0 min-w-[44px] text-right">
                          {timestamp}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
