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
  isCompact?: boolean;
  bottomOffset?: number;
  variant?: "floating" | "story-header";
  onOpenVoiceSettings: () => void;
}

export function TtsMiniPlayer({
  isCompact = false,
  bottomOffset = 96,
  variant = "floating",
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

  // Desktop Story Mode: Quietly docked in the Manuscript Studio top bar
  if (variant === "story-header") {
    return (
      <AnimatePresence>
        {showBar && (
          <motion.div
            key="tts-story-header-pill"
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
                className="h-8 pl-2.5 pr-1 rounded-[7px] bg-[var(--inspector-surface)] border border-accent/40 flex items-center gap-1.5"
              >
                {status === "loading" ? (
                  <LoaderIcon
                    className="w-3.5 h-3.5 text-accent animate-spin shrink-0"
                    strokeWidth={1.8}
                  />
                ) : (
                  <VoiceIcon
                    className={[
                      "w-3.5 h-3.5 shrink-0",
                      status === "paused"
                        ? "text-[var(--inspector-ink-muted)]"
                        : "text-accent",
                    ].join(" ")}
                    strokeWidth={1.8}
                  />
                )}

                <span className="text-[11.5px] font-mono text-[var(--inspector-ink)] tabular-nums shrink-0">
                  {statusLabel}
                </span>

                <span
                  aria-hidden="true"
                  className="w-px h-3.5 bg-[var(--inspector-border)] mx-0.5 shrink-0"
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
                        className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)] hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer"
                      >
                        {status === "paused" ? (
                          <PlayIcon
                            className="w-3 h-3 fill-current"
                            strokeWidth={1.7}
                          />
                        ) : (
                          <PauseIcon className="w-3 h-3" strokeWidth={1.8} />
                        )}
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={stop}
                    aria-label="Остановить озвучку"
                    title="Остановить озвучку"
                    className="w-6 h-6 rounded-[5px] bg-accent-subtle hover:bg-accent text-accent hover:text-on-accent flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <StopIcon
                      className="w-2.5 h-2.5 fill-current"
                      strokeWidth={1.8}
                    />
                  </button>
                </div>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="h-8 max-w-[280px] pl-2.5 pr-1 rounded-[7px] bg-[var(--inspector-surface)] border border-danger/45 flex items-center gap-1.5"
              >
                <AlertCircleIcon
                  className="w-3.5 h-3.5 text-danger shrink-0"
                  strokeWidth={1.8}
                />
                <span className="text-[11.5px] text-[var(--inspector-ink)] truncate">
                  {error}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearError();
                    onOpenVoiceSettings();
                  }}
                  title="Открыть настройки озвучки"
                  className="h-6 px-2 rounded-[5px] bg-[var(--inspector-card-bg)] hover:bg-[var(--inspector-surface-hover)] border border-[var(--inspector-border)] text-[11px] text-[var(--inspector-ink)] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <ParametersIcon className="w-3 h-3 text-[var(--inspector-ink-muted)]" />
                  <span className="hidden lg:inline">Настройки</span>
                </button>
                <button
                  type="button"
                  onClick={clearError}
                  aria-label="Скрыть ошибку озвучки"
                  className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[var(--inspector-ink-muted)] hover:text-[var(--inspector-ink)] hover:bg-[var(--inspector-surface-hover)] transition-colors cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-3 h-3" strokeWidth={1.8} />
                </button>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  // Desktop: Floating Brass Matte Pill aligned to right edge just above Composer
  if (!isCompact) {
    return (
      <AnimatePresence>
        {showBar && (
          <motion.div
            key="tts-floating-pill"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={SPRING_POP}
            style={{ bottom: `${Math.max(16, bottomOffset + 4)}px` }}
            className="absolute inset-x-0 z-20 px-3 sm:px-6 pointer-events-none"
          >
            <div className="max-w-[var(--reading-max-width)] mx-auto flex justify-end">
              <div className="pointer-events-auto">
                {isActive ? (
                  <div
                    role="region"
                    aria-label="Управление озвучкой"
                    className="group h-9 pl-3 pr-1.5 rounded-full bg-surface border border-accent/40 shadow-[var(--shadow-popover)] flex items-center gap-2"
                  >
                    {status === "loading" ? (
                      <LoaderIcon
                        className="w-3.5 h-3.5 text-accent animate-spin shrink-0"
                        strokeWidth={1.8}
                      />
                    ) : (
                      <VoiceIcon
                        className={[
                          "w-3.5 h-3.5 shrink-0",
                          status === "paused" ? "text-muted" : "text-accent",
                        ].join(" ")}
                        strokeWidth={1.8}
                      />
                    )}

                    {speakerName && (
                      <span className="max-w-0 group-hover:max-w-[140px] opacity-0 group-hover:opacity-100 overflow-hidden whitespace-nowrap text-[12px] font-medium text-primary transition-all duration-200 ease-out">
                        {speakerName}
                      </span>
                    )}

                    <span className="text-[11.5px] font-mono text-primary/85 tabular-nums shrink-0">
                      {statusLabel}
                    </span>

                    <span
                      aria-hidden="true"
                      className="w-px h-3.5 bg-[var(--inspector-divider)] shrink-0"
                    />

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
                            className="w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors cursor-pointer"
                          >
                            {status === "paused" ? (
                              <PlayIcon
                                className="w-3 h-3 fill-current"
                                strokeWidth={1.7}
                              />
                            ) : (
                              <PauseIcon className="w-3 h-3" strokeWidth={1.8} />
                            )}
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={stop}
                        aria-label="Остановить озвучку"
                        title="Остановить"
                        className="w-6 h-6 rounded-full bg-accent-surface border border-accent/30 hover:border-accent/60 flex items-center justify-center text-accent transition-colors cursor-pointer"
                      >
                        <StopIcon
                          className="w-2.5 h-2.5 fill-current"
                          strokeWidth={1.8}
                        />
                      </button>
                    </div>
                  </div>
                ) : error ? (
                  <div
                    role="alert"
                    className="max-w-[360px] px-3.5 py-1.5 rounded-full bg-surface border border-danger/45 shadow-[var(--shadow-popover)] flex items-center gap-2.5"
                  >
                    <AlertCircleIcon
                      className="w-3.5 h-3.5 text-danger shrink-0"
                      strokeWidth={1.8}
                    />
                    <span className="text-[12px] text-primary/90 truncate">
                      {error}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearError();
                        onOpenVoiceSettings();
                      }}
                      title="Открыть настройки озвучки"
                      className="h-6 px-2 rounded-full bg-elevated hover:bg-primary/[0.08] border border-hairline text-[11px] text-primary inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                    >
                      <ParametersIcon className="w-3 h-3 text-muted" />
                      <span>Настройки</span>
                    </button>
                    <button
                      type="button"
                      onClick={clearError}
                      aria-label="Скрыть ошибку озвучки"
                      className="w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors cursor-pointer shrink-0"
                    >
                      <CloseIcon className="w-3 h-3" strokeWidth={1.8} />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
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
          <div className="max-w-[740px] mx-auto px-3 md:px-6 pb-2">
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
                      strokeWidth={1.7}
                    />
                  ) : (
                    <VoiceIcon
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
                      strokeWidth={1.7}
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
                    <ParametersIcon className="w-3 h-3 text-muted" />
                    <span className="hidden sm:inline">Настройки</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearError}
                    aria-label="Скрыть ошибку озвучки"
                    className="w-6 h-6 rounded-[4px] flex items-center justify-center text-muted hover:text-primary hover:bg-elevated transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-3.5 h-3.5" strokeWidth={1.7} />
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
