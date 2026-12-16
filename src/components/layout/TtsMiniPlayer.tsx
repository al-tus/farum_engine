import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Loader2,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { useSettings } from "../../context/SettingsContext";
import { useTts } from "../../context/TtsContext";
import { SPRING_COLLAPSE } from "../../lib/motion";

interface TtsMiniPlayerProps {
  onOpenVoiceSettings: () => void;
}

export function TtsMiniPlayer({ onOpenVoiceSettings }: TtsMiniPlayerProps) {
  const { settings } = useSettings();
  const {
    status,
    speakerName,
    chunkIndex,
    totalChunks,
    error,
    pause,
    resume,
    stop,
    clearError,
  } = useTts();

  const isActive = status !== "idle";
  const showBar = isActive || Boolean(error);
  const canPauseResume = settings.tts.provider !== "system";

  return (
    <AnimatePresence initial={false}>
      {showBar && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={SPRING_COLLAPSE}
          className="overflow-hidden shrink-0"
        >
          <div className="max-w-[740px] mx-auto px-3 md:px-6 pb-2">
            {isActive ? (
              <div className="h-9 px-3 rounded-[var(--radius-md)] bg-recessed border border-hairline flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  {status === "loading" ? (
                    <Loader2
                      className="w-3.5 h-3.5 text-accent animate-spin shrink-0"
                      strokeWidth={1.7}
                    />
                  ) : (
                    <Volume2
                      className={[
                        "w-3.5 h-3.5 shrink-0",
                        status === "paused" ? "text-muted" : "text-accent",
                      ].join(" ")}
                      strokeWidth={1.7}
                    />
                  )}

                  <span className="text-[12.5px] font-medium text-primary truncate">
                    {speakerName || "Озвучка"}
                  </span>

                  <span className="text-[11px] font-mono text-muted shrink-0">
                    {status === "loading"
                      ? totalChunks > 1
                        ? `синтез ${chunkIndex + 1}/${totalChunks}`
                        : "синтез…"
                      : status === "paused"
                        ? "пауза"
                        : totalChunks > 1
                          ? `${chunkIndex + 1} / ${totalChunks}`
                          : "воспроизведение"}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canPauseResume &&
                    (status === "playing" || status === "paused") && (
                      <button
                        type="button"
                        onClick={status === "paused" ? resume : pause}
                        aria-label={
                          status === "paused" ? "Продолжить озвучку" : "Пауза"
                        }
                        title={status === "paused" ? "Продолжить" : "Пауза"}
                        className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                      >
                        {status === "paused" ? (
                          <Play
                            className="w-3.5 h-3.5 fill-current"
                            strokeWidth={1.6}
                          />
                        ) : (
                          <Pause className="w-3.5 h-3.5" strokeWidth={1.6} />
                        )}
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={stop}
                    aria-label="Остановить озвучку"
                    title="Остановить"
                    className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-accent hover:bg-accent-subtle transition-colors duration-150 cursor-pointer"
                  >
                    <Square
                      className="w-3 h-3 fill-current"
                      strokeWidth={1.7}
                    />
                  </button>
                </div>
              </div>
            ) : error ? (
              <div className="px-3 py-2 rounded-[var(--radius-md)] bg-recessed border border-accent/40 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle
                    className="w-3.5 h-3.5 text-accent shrink-0"
                    strokeWidth={1.7}
                  />
                  <span className="text-[12px] text-primary/90 truncate">
                    {error}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      clearError();
                      onOpenVoiceSettings();
                    }}
                    title="Открыть настройки озвучки"
                    className="h-6 px-2 rounded-[4px] bg-elevated hover:bg-elevated/80 border border-hairline text-[11px] text-primary inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3 text-muted" />
                    <span className="hidden sm:inline">Настройки</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearError}
                    aria-label="Скрыть ошибку озвучки"
                    className="w-6 h-6 rounded-[4px] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
