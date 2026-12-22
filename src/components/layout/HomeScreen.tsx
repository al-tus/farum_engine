import {
  ArrowRight,
  Compass,
  Feather,
  Menu,
  Search,
  Settings,
} from "lucide-react";
import { motion } from "motion/react";
import chatWithCharMobImg from "../../assets/chat-with-char-mob-img.jpg";
import dgCoverImg from "../../assets/dg-cover-img.jpg";
import logoRegular from "../../assets/fatum-logo-regular.svg";
import gmCoverImg from "../../assets/gm-cover-img.jpg";
import storyCoverImg from "../../assets/story-cover-img.jpg";
import { useChat } from "../../context/ChatContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { useCanHover } from "../../hooks/useCanHover";
import { getInitials } from "../../lib/format";
import { applyMessageMacros } from "../../lib/macros";
import { SPRING_POP } from "../../lib/motion";
import type { ChatSummary } from "../../types";
import { MobileHeader } from "../mobile";
import { CharacterAvatar } from "../ui";

interface HomeScreenProps {
  isCompact?: boolean;
  onOpenSidebar?: () => void;
  onOpenSettings?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenLibrary: () => void;
  onOpenCreateCampaign: () => void;
  onOpenCreateStory: () => void;
}

const VIGNETTE_OVERLAY_STYLE = {
  background:
    "linear-gradient(to top, rgba(8, 8, 9, 0.94) 0%, rgba(8, 8, 9, 0.58) 38%, rgba(8, 8, 9, 0.08) 72%, rgba(8, 8, 9, 0.25) 100%)",
};

const MOBILE_CARD_GRADIENT = {
  background:
    "linear-gradient(to top, rgba(0, 0, 0, 0.92) 55%, rgba(0, 0, 0, 0) 100%)",
};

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
      <div className="flex-1 min-h-0 flex flex-col bg-[#0A0A0A] text-[#F2F2F2] overflow-hidden">
        <MobileHeader
          left={
            onOpenSidebar ? (
              <button
                type="button"
                onClick={onOpenSidebar}
                aria-label="Список чатов"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
              >
                <Menu className="w-6 h-6" strokeWidth={1.8} />
              </button>
            ) : (
              <div className="w-3 shrink-0" />
            )
          }
          center={
            <img
              src={logoRegular}
              alt="Fatum"
              className="h-[18px] w-auto select-none"
              draggable={false}
            />
          }
          right={
            onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Настройки"
                className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 transition-opacity cursor-pointer"
              >
                <Settings className="w-6 h-6" strokeWidth={1.7} />
              </button>
            ) : null
          }
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-6">
          {lastChat && (
            <section className="flex flex-col gap-2 shrink-0">
              <h2 className="text-[14px] leading-[20px] font-medium text-[#9A9AA0]">
                Продолжить
              </h2>
              <motion.button
                type="button"
                data-press="none"
                whileTap={{ scale: 0.985 }}
                transition={SPRING_POP}
                onClick={() => void selectChat(lastChat.id)}
                className="h-[80px] px-4 rounded-[20px] border border-[#5A2A22] bg-[#1A100E] text-[#F2F2F2] text-left flex items-center gap-3 cursor-pointer"
              >
                {lastChatAvatarUrl ? (
                  <img
                    src={lastChatAvatarUrl}
                    alt={lastChatTitle}
                    draggable={false}
                    className="w-12 h-12 rounded-[14px] object-cover shrink-0 bg-[#2A1512] select-none"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-[14px] bg-[#2A1512] text-[#F07A62] text-[16px] font-semibold flex items-center justify-center shrink-0">
                    {lastChat.mode === "gm" ? (
                      <Compass className="w-5 h-5" strokeWidth={1.7} />
                    ) : lastChat.mode === "story" ? (
                      <Feather className="w-5 h-5" strokeWidth={1.7} />
                    ) : (
                      getInitials(lastChatTitle)
                    )}
                  </span>
                )}

                <span className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="text-[16px] leading-[20px] font-semibold text-[#F2F2F2] truncate">
                    {lastChatTitle}
                  </span>
                  <span className="text-[14px] leading-[20px] text-[#B8B8BE] truncate">
                    {lastChatPreview}
                  </span>
                </span>

                <ArrowRight
                  className="w-5 h-5 text-[#F07A62] shrink-0"
                  strokeWidth={2}
                />
              </motion.button>
            </section>
          )}

          <section className="flex flex-col gap-3 shrink-0">
            <h2 className="text-[14px] leading-[20px] font-medium text-[#9A9AA0]">
              Начать новое
            </h2>

            <motion.button
              type="button"
              data-press="none"
              whileTap={{ scale: 0.985 }}
              transition={SPRING_POP}
              onClick={onOpenLibrary}
              className="relative h-[240px] w-full rounded-[20px] bg-[#161616] text-[#F2F2F2] text-left overflow-hidden cursor-pointer"
            >
              <img
                src={chatWithCharMobImg}
                alt=""
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover object-center select-none"
              />
              <span
                style={MOBILE_CARD_GRADIENT}
                className="absolute inset-x-0 bottom-0 pt-12 px-4 pb-4 flex flex-col gap-1"
              >
                <span className="text-[20px] leading-[26px] font-semibold text-[#F2F2F2]">
                  Общение с персонажами
                </span>
                <span className="text-[14px] leading-[20px] text-[#C8C8CE]">
                  Живые диалоги один на один
                </span>
              </span>
            </motion.button>

            <div className="grid grid-cols-2 gap-3">
              <motion.button
                type="button"
                data-press="none"
                whileTap={{ scale: 0.98 }}
                transition={SPRING_POP}
                onClick={onOpenCreateCampaign}
                className="relative h-[200px] rounded-[20px] bg-[#161616] text-[#F2F2F2] text-left overflow-hidden cursor-pointer"
              >
                <img
                  src={gmCoverImg}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover object-[42%_50%] select-none"
                />
                <span
                  style={MOBILE_CARD_GRADIENT}
                  className="absolute inset-x-0 bottom-0 pt-10 px-3.5 pb-3.5 flex flex-col gap-1"
                >
                  <span className="text-[17px] leading-[22px] font-semibold text-[#F2F2F2]">
                    Приключение
                  </span>
                  <span className="text-[13px] leading-[18px] text-[#C8C8CE]">
                    Мир отвечает на ваши решения
                  </span>
                </span>
              </motion.button>

              <motion.button
                type="button"
                data-press="none"
                whileTap={{ scale: 0.98 }}
                transition={SPRING_POP}
                onClick={onOpenCreateStory}
                className="relative h-[200px] rounded-[20px] bg-[#161616] text-[#F2F2F2] text-left overflow-hidden cursor-pointer"
              >
                <img
                  src={storyCoverImg}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover object-[50%_55%] select-none"
                />
                <span
                  style={MOBILE_CARD_GRADIENT}
                  className="absolute inset-x-0 bottom-0 pt-10 px-3.5 pb-3.5 flex flex-col gap-1"
                >
                  <span className="text-[17px] leading-[22px] font-semibold text-[#F2F2F2]">
                    История
                  </span>
                  <span className="text-[13px] leading-[18px] text-[#C8C8CE]">
                    Пишите прозу вместе с ИИ
                  </span>
                </span>
              </motion.button>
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
            className="w-full h-11 px-4 rounded-[10px] bg-surface border border-hairline hover:border-accent/40 text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer group"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Search
                className="w-[15px] h-[15px] text-muted group-hover:text-accent transition-colors shrink-0"
                strokeWidth={1.7}
              />
              <span className="text-[13.5px] text-muted group-hover:text-primary/80 transition-colors truncate">
                Найти персонажа, кампанию, запись Кодекса или начать сессию…
              </span>
            </span>
            <span className="px-2 py-0.5 rounded-[5px] bg-[#1B1B1F] border border-hairline text-[11px] font-mono text-muted shrink-0">
              Ctrl K
            </span>
          </button>

          {/* Modes Row */}
          <section className="flex flex-col gap-2.5">
            <h2 className="text-[12px] font-medium text-muted">
              Режимы работы
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
              <motion.button
                type="button"
                data-press="none"
                onClick={onOpenLibrary}
                whileHover={canHover ? { y: -2 } : undefined}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_POP}
                className="group relative h-[216px] sm:h-[236px] w-full rounded-[12px] border border-hairline hover:border-accent/55 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
              >
                <img
                  src={dgCoverImg}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.03] select-none"
                />
                <div
                  aria-hidden="true"
                  style={VIGNETTE_OVERLAY_STYLE}
                  className="absolute inset-0 pointer-events-none"
                />
                <div className="relative z-10 h-full flex flex-col justify-end p-4">
                  <h3 className="text-[15.5px] font-semibold text-primary leading-snug">
                    Персонажи
                  </h3>
                  <p className="text-[12.5px] leading-[1.4] text-primary/70 mt-1">
                    Диалоги 1-на-1 из библиотеки
                  </p>
                </div>
              </motion.button>

              <motion.button
                type="button"
                data-press="none"
                onClick={onOpenCreateCampaign}
                whileHover={canHover ? { y: -2 } : undefined}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_POP}
                className="group relative h-[216px] sm:h-[236px] w-full rounded-[12px] border border-hairline hover:border-accent/55 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
              >
                <img
                  src={gmCoverImg}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] select-none"
                />
                <div
                  aria-hidden="true"
                  style={VIGNETTE_OVERLAY_STYLE}
                  className="absolute inset-0 pointer-events-none"
                />
                <div className="relative z-10 h-full flex flex-col justify-end p-4">
                  <h3 className="text-[15.5px] font-semibold text-primary leading-snug">
                    Приключение
                  </h3>
                  <p className="text-[12.5px] leading-[1.4] text-primary/70 mt-1">
                    GM-кампания и Кодекс мира
                  </p>
                </div>
              </motion.button>

              <motion.button
                type="button"
                data-press="none"
                onClick={onOpenCreateStory}
                whileHover={canHover ? { y: -2 } : undefined}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_POP}
                className="group relative h-[216px] sm:h-[236px] w-full rounded-[12px] border border-hairline hover:border-accent/55 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
              >
                <img
                  src={storyCoverImg}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover object-[50%_55%] transition-transform duration-300 ease-out group-hover:scale-[1.03] select-none"
                />
                <div
                  aria-hidden="true"
                  style={VIGNETTE_OVERLAY_STYLE}
                  className="absolute inset-0 pointer-events-none"
                />
                <div className="relative z-10 h-full flex flex-col justify-end p-4">
                  <h3 className="text-[15.5px] font-semibold text-primary leading-snug">
                    История
                  </h3>
                  <p className="text-[12.5px] leading-[1.4] text-primary/70 mt-1">
                    Соавторство прозы с паспортом
                  </p>
                </div>
              </motion.button>
            </div>
          </section>

          {/* Recent Sessions Table */}
          {recentSessions.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <h2 className="text-[12px] font-medium text-muted">
                Недавние сессии
              </h2>
              <div className="rounded-[12px] bg-surface border border-hairline overflow-hidden divide-y divide-hairline">
                {recentSessions.map((chat, index) => {
                  const isFirst = index === 0;
                  const isGm = chat.mode === "gm";
                  const isStory = chat.mode === "story";
                  const displayName =
                    isGm || isStory
                      ? chat.title
                      : chat.characterName || chat.title;
                  const rawPreview = chat.lastMessagePreview?.trim();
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
                          : "hover:bg-[#1B1B1F]",
                      ].join(" ")}
                    >
                      {isGm ? (
                        <span
                          className={[
                            "w-8 h-8 rounded-[8px] border flex items-center justify-center shrink-0",
                            isFirst
                              ? "bg-accent/15 border-accent/30 text-accent"
                              : "bg-[#1B1B1F] border-hairline text-muted",
                          ].join(" ")}
                        >
                          <Compass className="w-4 h-4" strokeWidth={1.6} />
                        </span>
                      ) : isStory ? (
                        <span
                          className={[
                            "w-8 h-8 rounded-[8px] border flex items-center justify-center shrink-0",
                            isFirst
                              ? "bg-accent/15 border-accent/30 text-accent"
                              : "bg-[#1B1B1F] border-hairline text-muted",
                          ].join(" ")}
                        >
                          <Feather className="w-4 h-4" strokeWidth={1.6} />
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
                        <div className="text-[13.5px] font-medium text-primary truncate leading-snug">
                          {displayName}
                        </div>
                        <div className="text-[12px] text-muted truncate mt-0.5 leading-snug">
                          {preview}
                        </div>
                      </div>

                      <span
                        className={[
                          "px-2 py-0.5 rounded-[5px] text-[11px] font-medium shrink-0",
                          isFirst
                            ? "bg-accent/18 text-accent"
                            : "bg-[#1B1B1F] text-muted",
                        ].join(" ")}
                      >
                        {modeLabel}
                      </span>

                      {timestamp && (
                        <span className="text-[12px] font-mono text-muted tabular-nums shrink-0 min-w-[44px] text-right">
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
