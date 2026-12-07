import { Feather } from "lucide-react";
import { motion } from "motion/react";
import dgCoverImg from "../../assets/dg-cover-img.jpg";
import gmCoverImg from "../../assets/gm-cover-img.jpg";
import { SPRING_POP } from "../../lib/motion";

interface HomeScreenProps {
  onOpenLibrary: () => void;
  onOpenCreateCampaign: () => void;
  onOpenCreateStory: () => void;
}

const VIGNETTE_OVERLAY_STYLE = {
  background:
    "linear-gradient(to top, rgba(5, 5, 5, 0.94) 0%, rgba(5, 5, 5, 0.62) 38%, rgba(5, 5, 5, 0.08) 72%, rgba(5, 5, 5, 0.35) 100%)",
};

const STORY_CARD_BACKDROP_STYLE = {
  background:
    "radial-gradient(circle at 70% 24%, rgba(219, 90, 66, 0.22) 0%, rgba(24, 24, 27, 0.96) 52%, rgba(9, 9, 11, 1) 100%)",
};

export function HomeScreen({
  onOpenLibrary,
  onOpenCreateCampaign,
  onOpenCreateStory,
}: HomeScreenProps) {
  return (
    <div className="flex-1 min-h-0 flex items-center justify-center p-6 overflow-y-auto bg-canvas">
      <div className="w-full max-w-[820px] grid grid-cols-3 gap-5">
        <motion.button
          type="button"
          data-press="none"
          onClick={onOpenLibrary}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.985 }}
          transition={SPRING_POP}
          className="group relative aspect-[12/19] w-full rounded-[var(--radius-lg)] border border-hairline hover:border-accent/60 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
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
          <div className="relative z-10 h-full flex flex-col justify-end p-5">
            <h2 className="text-[16px] font-medium text-primary leading-snug">
              Общение с персонажами
            </h2>
            <p className="text-[12.5px] leading-[1.45] text-muted mt-1.5">
              Диалоги 1-на-1 и карточки из библиотеки
            </p>
          </div>
        </motion.button>

        <motion.button
          type="button"
          data-press="none"
          onClick={onOpenCreateCampaign}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.985 }}
          transition={SPRING_POP}
          className="group relative aspect-[12/19] w-full rounded-[var(--radius-lg)] border border-hairline hover:border-accent/60 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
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
          <div className="relative z-10 h-full flex flex-col justify-end p-5">
            <h2 className="text-[16px] font-medium text-primary leading-snug">
              Приключение
            </h2>
            <p className="text-[12.5px] leading-[1.45] text-muted mt-1.5">
              GM-кампания с Кодексом и Архивариусом
            </p>
          </div>
        </motion.button>

        <motion.button
          type="button"
          data-press="none"
          onClick={onOpenCreateStory}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.985 }}
          transition={SPRING_POP}
          className="group relative aspect-[12/19] w-full rounded-[var(--radius-lg)] border border-hairline hover:border-accent/60 bg-recessed overflow-hidden text-left transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:border-accent"
        >
          <div
            aria-hidden="true"
            style={STORY_CARD_BACKDROP_STYLE}
            className="absolute inset-0 transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center pb-14 pointer-events-none"
          >
            <Feather
              className="w-20 h-20 text-white/[0.08] group-hover:text-accent/25 transition-colors duration-300"
              strokeWidth={1.1}
            />
          </div>
          <div
            aria-hidden="true"
            style={VIGNETTE_OVERLAY_STYLE}
            className="absolute inset-0 pointer-events-none"
          />
          <div className="relative z-10 h-full flex flex-col justify-end p-5">
            <h2 className="text-[16px] font-medium text-primary leading-snug">
              История
            </h2>
            <p className="text-[12.5px] leading-[1.45] text-muted mt-1.5">
              Соавторство прозы со Стилевым паспортом и Кодексом
            </p>
          </div>
        </motion.button>
      </div>
    </div>
  );
}
