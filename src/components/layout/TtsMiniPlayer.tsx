import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircleIcon,
  CloseIcon,
  LoaderIcon,
  ParametersIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
  VoiceIcon,
} from "../ui/Icons";
import { useSettings } from "../../context/SettingsContext";
import { useTts } from "../../context/TtsContext";
import { SPRING_COLLAPSE, SPRING_POP } from "../../lib/motion";

interface TtsMiniPlayerProps {
  /** `header` — pill in the desktop top bar, `inline` — bar above the mobile composer. */
  variant?: "header" | "inline";
  onOpenVoiceSettings: () => void;
}

export function TtsMiniPlayer({
  variant = "inline",
  onOpenVoiceSettings,
}: TtsMiniPlayerProps) {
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

  const statusLabel =
    status === "loading"
      ? totalChunks > 1
        ? `${chunkIndex + 1} / ${totalChunks}`
        : "…"
      : status === "paused"
        ? "пауза"
        : totalChunks > 1
          ? `${chunkIndex + 1} / ${totalChunks}`
          : "1 / 1";

  // Desktop: docked in the chat header of every mode
  if (variant === "header") {
    return (
      <AnimatePresence>
        {showBar && (
          <motion.div
            key="tts-header-pill"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={SPRING_POP}
            className="shrink-0"
          >
            {isActive ? (
              <div
                role="region"
                aria-label="Управление озвучкой"
                className="h-8 pl-2.5 pr-1 rounded-[var(--radius-sm)] bg-surface border border-accent/40 flex items-center gap-1.5"
              >
                {status === "loading" ? (
                  <LoaderIcon
                    className="w-3.5 h-3.5 text-accent animate-spin shrink-0"
                    strokeWidth={1.6}
                  />
                ) : (
                  <VoiceIcon
                    className={[
                      "w-3.5 h-3.5 shrink-0",
                      status === "paused"
                        ? "text-secondary"
                        : "text-accent",
                    ].join(" ")}
                    strokeWidth={1.6}
                  />
                )}

                <span className="text-[11px] font-mono text-primary tabular-nums shrink-0">
                  {statusLabel}
                </span>

                <span
                  aria-hidden="true"
                  className="w-px h-3.5 bg-hairline mx-0.5 shrink-0"
                />

                <div className="flex items-center gap-0.5 shrink-0">
                  {canPauseResume &&
                    (status === "playing" || status === "paused") && (
                      <button
                        type="button"
                        onClick={status === "paused" ? resume : pause}
                        aria-label={
                          status === "paused" ? "Продолжить озвучку" : "Пауза"
                        }
                        title={status === "paused" ? "Продолжить" : "Пауза"}
                        className="w-7 h-7 rounded-[var(--radius-xs)] flex items-center justify-center text-secondary hover:text-primary hover:bg-hover transition-colors cursor-pointer"
                      >
                        {status === "paused" ? (
                          <PlayIcon
                            className="w-3 h-3 fill-current"
                            strokeWidth={1.6}
                          />
                        ) : (
                          <PauseIcon className="w-3 h-3" strokeWidth={1.6} />
                        )}
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={stop}
                    aria-label="Остановить озвучку"
                    title="Остановить озвучку"
                    className="w-7 h-7 rounded-[var(--radius-xs)] bg-accent-subtle hover:bg-accent text-accent hover:text-on-accent flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <StopIcon
                      className="w-2.5 h-2.5 fill-current"
                      strokeWidth={1.6}
                    />
                  </button>
                </div>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="h-8 max-w-[280px] pl-2.5 pr-1 rounded-[var(--radius-sm)] bg-surface border border-danger/45 flex items-center gap-1.5"
              >
                <AlertCircleIcon
                  className="w-3.5 h-3.5 text-danger shrink-0"
                  strokeWidth={1.6}
                />
                <span className="text-[12px] text-primary truncate">
                  {error}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearError();
                    onOpenVoiceSettings();
                  }}
                  title="Открыть настройки озвучки"
                  className="h-7 px-2 rounded-[var(--radius-xs)] bg-card hover:bg-hover border border-hairline text-[11px] text-primary inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <ParametersIcon className="w-3 h-3 text-secondary" />
                  <span className="hidden lg:inline">Настройки</span>
                </button>
                <button
                  type="button"
                  onClick={clearError}
                  aria-label="Скрыть ошибку озвучки"
                  className="w-7 h-7 rounded-[var(--radius-xs)] flex items-center justify-center text-secondary hover:text-primary hover:bg-hover transition-colors cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-3 h-3" strokeWidth={1.6} />
                </button>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  // Mobile / Compact: inline bar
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
          <div className="max-w-[var(--reading-max-width)] mx-auto px-3 md:px-6 pb-2">
            {isActive ? (
              <div
                role="region"
                aria-label="Управление озвучкой"
                className="h-9 px-3 rounded-[var(--radius-md)] bg-recessed border border-hairline flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {status === "loading" ? (
                    <LoaderIcon
                      className="w-3.5 h-3.5 text-accent animate-spin shrink-0"
                      strokeWidth={1.6}
                    />
                  ) : (
                    <VoiceIcon
                      className={[
                        "w-3.5 h-3.5 shrink-0",
                        status === "paused" ? "text-secondary" : "text-accent",
                      ].join(" ")}
                      strokeWidth={1.6}
                    />
                  )}

                  <span className="text-[12.5px] font-medium text-primary truncate">
                    {speakerName || "Озвучка"}
                  </span>

                  <span className="text-[11px] font-mono text-secondary shrink-0">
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
                        className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-secondary hover:text-primary hover:bg-elevated transition-colors duration-150 cursor-pointer"
                      >
                        {status === "paused" ? (
                          <PlayIcon
                            className="w-3.5 h-3.5 fill-current"
                            strokeWidth={1.6}
                          />
                        ) : (
                          <PauseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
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
                    <StopIcon
                      className="w-3 h-3 fill-current"
                      strokeWidth={1.6}
                    />
                  </button>
                </div>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="px-3 py-2 rounded-[var(--radius-md)] bg-recessed border border-danger/40 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircleIcon
                    className="w-3.5 h-3.5 text-danger shrink-0"
                    strokeWidth={1.6}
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
                    className="h-7 px-2 rounded-[var(--radius-xs)] bg-elevated hover:bg-elevated/80 border border-hairline text-[11px] text-primary inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ParametersIcon className="w-3 h-3 text-secondary" />
                    <span className="hidden sm:inline">Настройки</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearError}
                    aria-label="Скрыть ошибку озвучки"
                    className="w-7 h-7 rounded-[var(--radius-xs)] flex items-center justify-center text-secondary hover:text-primary hover:bg-elevated transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.6} />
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
