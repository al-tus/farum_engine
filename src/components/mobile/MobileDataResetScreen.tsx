import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  ArrowLeft,
  Database,
  Download,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { useSettings } from "../../context/SettingsContext";
import {
  ACCEPT_CHAT_BUNDLE,
  ACCEPT_JSON_SETTINGS,
} from "../../lib/fileAccept";
import { exportTextFile } from "../../lib/fileExport";
import { formatBytes } from "../../lib/format";
import { getDbStats, isTauriRuntime } from "../../lib/tauriApi";
import type { DbStats } from "../../types";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileHeader } from "./MobileHeader";

interface MobileDataResetScreenProps {
  onBack: () => void;
}

/**
 * Screen 17: Данные и сброс (Data, Backup & Reset)
 */
export function MobileDataResetScreen({ onBack }: MobileDataResetScreenProps) {
  const { exportSettings, importSettings, resetSettings } = useSettings();
  const { importChatFromFile } = useChat();

  const [status, setStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [stats, setStats] = useState<DbStats | null>(null);
  const [refreshingDb, setRefreshingDb] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const settingsInputRef = useRef<HTMLInputElement>(null);
  const chatBundleInputRef = useRef<HTMLInputElement>(null);

  const showStatus = useCallback((type: "success" | "error", text: string) => {
    setStatus({ type, text });
  }, []);

  useEffect(() => {
    if (!status) return;
    const t = window.setTimeout(() => setStatus(null), 3200);
    return () => window.clearTimeout(t);
  }, [status]);

  const loadDbStats = useCallback(
    async (notify = false) => {
      if (!isTauriRuntime()) {
        if (notify) {
          showStatus("success", "Статистика SQLite доступна в приложении");
        }
        return;
      }
      setRefreshingDb(true);
      try {
        const res = await getDbStats();
        setStats(res);
        if (notify) {
          showStatus("success", "Статистика хранилища обновлена");
        }
      } catch (err) {
        if (notify) {
          showStatus(
            "error",
            err instanceof Error ? err.message : "Не удалось прочитать БД"
          );
        }
      } finally {
        setRefreshingDb(false);
      }
    },
    [showStatus]
  );

  useEffect(() => {
    void loadDbStats(false);
  }, [loadDbStats]);

  const handleExportSettings = () => {
    try {
      const json = exportSettings();
      const outcome = exportTextFile(
        "fatum-settings.json",
        json,
        "application/json"
      );
      showStatus(
        "success",
        outcome === "shared"
          ? "Открыто меню «Поделиться» для fatum-settings.json"
          : "Конфигурация сохранена в fatum-settings.json"
      );
    } catch (err) {
      showStatus(
        "error",
        err instanceof Error ? err.message : "Не удалось экспортировать настройки"
      );
    }
  };

  const handleImportSettings = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      importSettings(text);
      showStatus("success", "Настройки восстановлены из JSON");
    } catch {
      showStatus("error", "Не удалось прочитать JSON-файл настроек");
    }
  };

  const handleImportChatBundle = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await importChatFromFile(file);
      showStatus("success", `Файл «${file.name}» импортирован и открыт`);
      void loadDbStats(false);
    } catch (err) {
      showStatus(
        "error",
        err instanceof Error ? err.message : "Не удалось импортировать файл"
      );
    }
  };

  const statTiles = [
    {
      label: "Размер базы",
      value: stats ? formatBytes(stats.fileSizeBytes) : "—",
    },
    { label: "Чатов", value: stats ? String(stats.chatsCount) : "—" },
    { label: "Сообщений", value: stats ? String(stats.messagesCount) : "—" },
    {
      label: "Персонажей",
      value: stats ? String(stats.charactersCount) : "—",
    },
  ];

  return (
    <div className="w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-x-hidden bg-[#0A0A0A] text-[#F2F2F2]">
      <MobileHeader
        left={
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="w-12 h-12 shrink-0 flex items-center justify-center text-[#F2F2F2] active:opacity-70 cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" strokeWidth={1.8} />
          </button>
        }
        center={
          <h1 className="text-[20px] leading-[26px] font-semibold truncate">
            Данные и сброс
          </h1>
        }
      />

      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pt-4 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-5">
        {status && (
          <div
            role={status.type === "error" ? "alert" : "status"}
            className={[
              "px-4 py-3 rounded-[16px] border text-[14px] leading-[20px] text-center shrink-0",
              status.type === "error"
                ? "border-[#5A2A22] bg-[#1A100E] text-[#F07A62]"
                : "border-[#284631] bg-[#111F16] text-[#8FD6A0]",
            ].join(" ")}
          >
            {status.text}
          </div>
        )}

        {/* Export & Import */}
        <section className="flex flex-col gap-2.5 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-[#9A9AA0]">
            Экспорт и импорт
          </h2>

          <div className="w-full min-w-0 rounded-[20px] bg-[#141414] p-4 flex flex-col gap-4">
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-col gap-1">
                <span className="text-[16px] font-semibold text-[#F2F2F2]">
                  Резервная копия настроек
                </span>
                <span className="text-[13px] leading-[18px] text-[#9A9AA0]">
                  Сохраните конфигурацию в JSON или восстановите из файла
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleExportSettings}
                  className="h-12 rounded-[24px] border border-[#2A2A2A] bg-[#1A1A1A] active:bg-[#242424] text-[#F2F2F2] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download
                    className="w-[18px] h-[18px] text-[#F07A62]"
                    strokeWidth={1.8}
                  />
                  <span>Экспорт</span>
                </button>
                <button
                  type="button"
                  onClick={() => settingsInputRef.current?.click()}
                  className="h-12 rounded-[24px] border border-[#2A2A2A] bg-[#1A1A1A] active:bg-[#242424] text-[#F2F2F2] text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload
                    className="w-[18px] h-[18px] text-[#F07A62]"
                    strokeWidth={1.8}
                  />
                  <span>Импорт</span>
                </button>
              </div>
              <input
                ref={settingsInputRef}
                type="file"
                accept={ACCEPT_JSON_SETTINGS}
                onChange={(e) => void handleImportSettings(e)}
                className="hidden"
              />
            </div>

            <div className="h-[1px] bg-[#242424]" />

            <div className="flex flex-col gap-2.5">
              <div className="flex flex-col gap-1">
                <span className="text-[16px] font-semibold text-[#F2F2F2]">
                  Чат или кампания (.fatum.json)
                </span>
                <span className="text-[13px] leading-[18px] text-[#9A9AA0]">
                  Восстанавливает диалог или GM-кампанию с Кодексом как новую
                  копию
                </span>
              </div>
              <button
                type="button"
                onClick={() => chatBundleInputRef.current?.click()}
                className="h-12 rounded-[24px] border border-[#2A2A2A] bg-[#1A1A1A] active:bg-[#242424] text-[#F2F2F2] text-[15px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload
                  className="w-[18px] h-[18px] text-[#F07A62]"
                  strokeWidth={1.8}
                />
                <span>Импортировать файл</span>
              </button>
              <input
                ref={chatBundleInputRef}
                type="file"
                accept={ACCEPT_CHAT_BUNDLE}
                onChange={(e) => void handleImportChatBundle(e)}
                className="hidden"
              />
            </div>
          </div>
        </section>

        {/* Local SQLite storage */}
        <section className="flex flex-col gap-2.5 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-[#9A9AA0]">
            Локальное хранилище
          </h2>

          <div className="w-full min-w-0 rounded-[20px] bg-[#141414] p-4 flex flex-col gap-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-[14px] bg-[#2A1512] text-[#F07A62] flex items-center justify-center shrink-0">
                <Database className="w-[22px] h-[22px]" strokeWidth={1.8} />
              </span>
              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="text-[16px] font-semibold text-[#F2F2F2]">
                  Хранилище
                </span>
                <span className="text-[13px] text-[#9A9AA0] truncate">
                  {refreshingDb ? "Обновляем…" : "fatum.db · SQLite"}
                </span>
              </div>
              <button
                type="button"
                disabled={refreshingDb}
                onClick={() => void loadDbStats(true)}
                aria-label="Обновить статистику базы"
                className="w-11 h-11 rounded-[14px] border border-[#2A2A2A] bg-[#1A1A1A] active:bg-[#242424] text-[#F07A62] flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-60"
              >
                <RefreshCw
                  className={[
                    "w-5 h-5",
                    refreshingDb ? "animate-spin" : "",
                  ].join(" ")}
                  strokeWidth={1.8}
                />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {statTiles.map((st) => (
                <div
                  key={st.label}
                  className="px-3.5 py-3 rounded-[14px] bg-[#0E0E0E] border border-[#222222] flex flex-col gap-1 min-w-0"
                >
                  <span className="text-[12px] text-[#9A9AA0] truncate">
                    {st.label}
                  </span>
                  <span className="text-[18px] leading-[22px] font-semibold tabular-nums text-[#F2F2F2] truncate">
                    {st.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Reset */}
        <section className="flex flex-col gap-2.5 shrink-0">
          <h2 className="px-1 text-[14px] leading-[20px] font-medium text-[#9A9AA0]">
            Сброс
          </h2>

          <div className="w-full min-w-0 rounded-[20px] border border-[#3A201B] bg-[#1A100E] p-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[16px] font-semibold text-[#F2F2F2]">
                Сбросить все настройки
              </span>
              <span className="text-[13px] leading-[18px] text-[#B8B8BE]">
                Вернёт все разделы, профили и параметры генерации к значениям по
                умолчанию. Чаты останутся.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-12 rounded-[24px] border border-[#5A2A22] bg-[#2A1512] active:opacity-85 text-[#F07A62] text-[15px] font-semibold cursor-pointer"
            >
              Сбросить настройки
            </button>
          </div>
        </section>
      </main>

      {/* Confirm reset Bottom Sheet */}
      <MobileBottomSheet
        isOpen={confirmReset}
        onClose={() => setConfirmReset(false)}
        ariaLabel="Подтвердить сброс настроек"
        backPriority={92}
        zIndexClass="z-[60]"
      >
        <div className="px-5 pt-2 pb-3 flex flex-col gap-3">
          <h2 className="text-[20px] leading-[26px] font-semibold text-[#F2F2F2]">
            Сбросить все настройки?
          </h2>
          <p className="text-[15px] leading-[22px] text-[#B8B8BE]">
            Все разделы, профили подключений и параметры сэмплирования вернутся
            к стандартным. История чатов и персонажи сохранятся.
          </p>
          <button
            type="button"
            onClick={() => {
              resetSettings();
              setConfirmReset(false);
              showStatus("success", "Настройки сброшены к значениям по умолчанию");
            }}
            className="h-[52px] rounded-[26px] bg-[#DB5A42] active:opacity-90 text-white text-[16px] font-semibold cursor-pointer"
          >
            Сбросить настройки
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(false)}
            className="h-[52px] text-[#F2F2F2] text-[16px] cursor-pointer"
          >
            Отмена
          </button>
        </div>
      </MobileBottomSheet>
    </div>
  );
}
