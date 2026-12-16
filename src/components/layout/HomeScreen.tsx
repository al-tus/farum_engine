import {
  ArrowRight,
  Compass,
  Feather,
  Menu,
  Settings,
} from "lucide-react";
import { motion } from "motion/react";
import chatWithCharMobImg from "../../assets/chat-with-char-mob-img.jpg";
import dgCoverImg from "../../assets/dg-cover-img.jpg";
import logoRegular from "../../assets/fatum-logo-regular.svg";
import gmCoverImg from "../../assets/gm-cover-img.jpg";
import { useChat } from "../../context/ChatContext";
import { useAvatarUrl } from "../../hooks/useAvatarUrl";
import { useCanHover } from "../../hooks/useCanHover";
import { getInitials } from "../../lib/format";
import { SPRING_POP } from "../../lib/motion";
import { MobileHeader } from "../mobile";

interface HomeScreenProps {
  isCompact?: boolean;
  onOpenSidebar?: () => void;
  onOpenSettings?: () => void;
  onOpenLibrary: () => void;
  onOpenCreateCampaign: () => void;
  onOpenCreateStory: () => void;
}

const VIGNETTE_OVERLAY_STYLE = {
  background:
    "linear-gradient(to top, rgba(5, 5, 5, 0.94) 0%, rgba(5, 5, 5, 0.62) 38%, rgba(5, 5, 5, 0.08) 72%, rgba(5, 5, 5, 0.35) 100%)",
};

const MOBILE_CARD_GRADIENT = {
  background:
    "linear-gradient(to top, rgba(0, 0, 0, 0.92) 55%, rgba(0, 0, 0, 0) 100%)",
};

const STORY_CARD_BACKDROP_STYLE = {
  background:
    "radial-gradient(circle at 70% 24%, rgba(219, 90, 66, 0.22) 0%, rgba(24, 24, 27, 0.96) 52%, rgba(9, 9, 11, 1) 100%)",
};

export function HomeScreen({
  isCompact = false,
  onOpenSidebar,
  onOpenSettings,
  onOpenLibrary,
  onOpenCreateCampaign,
  onOpenCreateStory,
}: HomeScreenProps) {
  const canHover = useCanHover();
  const { chats, selectChat } = useChat();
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
                className="h-[200px] p-3.5 rounded-[20px] border border-[#2A2A2A] bg-[#19100E] text-[#F2F2F2] text-left flex flex-col justify-between items-start cursor-pointer"
              >
                <Feather
                  className="w-10 h-10 text-[#F07A62]"
                  strokeWidth={1.5}
                />
                <span className="flex flex-col gap-1">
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

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-canvas overflow-hidden">
      <div className="flex-1 min-h-0 flex items-start sm:items-center justify-center p-4 sm:p-6 overflow-y-auto bg-canvas">
        <div className="w-full max-w-[820px] grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-5 my-auto">
          <motion.button
            type="button"
            data-press="none"
            onClick={onOpenLibrary}
            whileHover={canHover ? { y: -3 } : undefined}
            whileTap={{ scale: 0.985 }}
            transition={SPRING_POP}
            className="group relative aspect-[16/9] sm:aspect-[12/19] w-full rounded-[var(--radius-lg)] border border-hairline hover:border-accent/60 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
          >
            <img
              src={dgCoverImg}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] select-none"
            />
            <div
              aria-hidden="true"
              style={VIGNETTE_OVERLAY_STYLE}
              className="absolute inset-0 pointer-events-none"
            />
            <div className="relative z-10 h-full flex flex-col justify-end p-4 sm:p-5">
              <h2 className="text-[16px] font-medium text-primary leading-snug">
                Общение с персонажами
              </h2>
              <p className="text-[12.5px] leading-[1.45] text-muted mt-1 sm:mt-1.5">
                Диалоги 1-на-1 и карточки из библиотеки
              </p>
            </div>
          </motion.button>

          <motion.button
            type="button"
            data-press="none"
            onClick={onOpenCreateCampaign}
            whileHover={canHover ? { y: -3 } : undefined}
            whileTap={{ scale: 0.985 }}
            transition={SPRING_POP}
            className="group relative aspect-[16/9] sm:aspect-[12/19] w-full rounded-[var(--radius-lg)] border border-hairline hover:border-accent/60 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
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
            <div className="relative z-10 h-full flex flex-col justify-end p-4 sm:p-5">
              <h2 className="text-[16px] font-medium text-primary leading-snug">
                Приключение
              </h2>
              <p className="text-[12.5px] leading-[1.45] text-muted mt-1 sm:mt-1.5">
                GM-кампания с Кодексом и Архивариусом
              </p>
            </div>
          </motion.button>

          <motion.button
            type="button"
            data-press="none"
            onClick={onOpenCreateStory}
            whileHover={canHover ? { y: -3 } : undefined}
            whileTap={{ scale: 0.985 }}
            transition={SPRING_POP}
            className="group relative aspect-[16/9] sm:aspect-[12/19] w-full rounded-[var(--radius-lg)] border border-hairline hover:border-accent/60 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
          >
            <div
              aria-hidden="true"
              style={STORY_CARD_BACKDROP_STYLE}
              className="absolute inset-0 transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center pb-10 sm:pb-14 pointer-events-none"
            >
              <Feather
                className="w-16 h-16 sm:w-20 sm:h-20 text-white/[0.08] group-hover:text-accent/25 transition-colors duration-300"
                strokeWidth={1.1}
              />
            </div>
            <div
              aria-hidden="true"
              style={VIGNETTE_OVERLAY_STYLE}
              className="absolute inset-0 pointer-events-none"
            />
            <div className="relative z-10 h-full flex flex-col justify-end p-4 sm:p-5">
              <h2 className="text-[16px] font-medium text-primary leading-snug">
                История
              </h2>
              <p className="text-[12.5px] leading-[1.45] text-muted mt-1 sm:mt-1.5">
                Соавторство прозы со Стилевым паспортом и Кодексом
              </p>
            </div>
          </motion.button>
        </div>
      </div>
    </div>
  );
}
