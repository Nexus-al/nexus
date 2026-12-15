"use client";

import { useEffect, useState } from "react";

type ChatInfo = { id: string; title: string; updatedAt: number };
type VoiceOption = { id: string; label: string };
type Mode = "chat" | "fit";
type SidebarUser = { email: string; name?: string } | null;

type Props = {
  open: boolean;
  setOpen: (v: boolean) => void;
  mode: Mode;
  onModeChange: (m: Mode) => void;
  chats: ChatInfo[];
  activeId: string | null;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  ttsOn: boolean;
  onToggleTts: () => void;
  speechRate: number;
  onRateChange: (v: number) => void;
  voices: VoiceOption[];
  voice: string;
  onVoiceChange: (v: string) => void;
  user: SidebarUser;
  onLogout: () => void;
};

// анимации настроек: плавные открытие/закрытие окна и вкладок
const settingsStyles = (
  <style>{`
    @keyframes nx-overlay-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes nx-overlay-out {
      from { opacity: 1; }
      to { opacity: 0; }
    }
    @keyframes nx-modal-in {
      from { opacity: 0; transform: translate(-50%, -46%) scale(0.95); }
      to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    }
    @keyframes nx-modal-out {
      from { opacity: 1; transform: translate(-50%, -50%) scale(1); }
      to { opacity: 0; transform: translate(-50%, -46%) scale(0.95); }
    }
  `}</style>
);

// иконка «три полоски»
function MenuIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  );
}

// иконка «новый чат» (плюс в квадрате)
function NewChatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <line x1="12" y1="8" x2="12" y2="16" />
      <line x1="8" y1="12" x2="16" y2="12" />
    </svg>
  );
}

// иконка чата
function ChatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z" />
    </svg>
  );
}

// иконка гантели для фитнеса
function FitIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6.5 6.5v11M17.5 6.5v11" />
      <rect x="3" y="9" width="3.5" height="6" rx="1" />
      <rect x="17.5" y="9" width="3.5" height="6" rx="1" />
      <line x1="6.5" y1="12" x2="17.5" y2="12" />
    </svg>
  );
}

// иконка настроек (шестерёнка)
function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1" />
    </svg>
  );
}

// иконка корзины
function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 7h16" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      <path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}

// иконка закрытия (крестик)
function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  );
}

// иконка «выбрано» (галочка)
function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 12.5 9.5 18 20 6.5" />
    </svg>
  );
}

// иконка выхода из аккаунта
function ExitIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

// иконка раскрытия вкладки (шеврон)
function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        transform: open ? "rotate(180deg)" : "rotate(0deg)",
        transition: "transform 0.25s ease",
        flexShrink: 0,
      }}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export default function Sidebar({
  open,
  setOpen,
  mode,
  onModeChange,
  chats,
  activeId,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  ttsOn,
  onToggleTts,
  speechRate,
  onRateChange,
  voices,
  voice,
  onVoiceChange,
  user,
  onLogout,
}: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  // окно в процессе закрытия: пока идёт анимация выхода
  const [settingsClosing, setSettingsClosing] = useState(false);
  // какая вкладка настроек раскрыта: null — обе закрыты
  const [openSection, setOpenSection] = useState<"voice" | "profile" | null>(null);
  // подтверждение удаления аккаунта: первый клик — вопрос, второй — само удаление
  const [deleteArmed, setDeleteArmed] = useState(false);
  // идёт запрос на удаление: блокируем кнопку, чтобы не задвоить
  const [deletePending, setDeletePending] = useState(false);

  function closeSettings() {
    setSettingsClosing(true);
    window.setTimeout(() => {
      setSettingsOpen(false);
      setSettingsClosing(false);
      setOpenSection(null);
      setDeleteArmed(false);
    }, 200);
  }

  // ВАЖНО: путь к API удаления аккаунта. Проверь в Fitness.tsx,
  // какой fetch использует твоя рабочая кнопка «Удалить аккаунт»,
  // и при необходимости замени путь здесь.
  async function handleDeleteAccount() {
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeletePending(true);
    try {
      await fetch("/api/account/delete", { method: "POST" });
    } catch {
      // даже если запрос не дошёл — выходим из аккаунта,
      // чтобы пользователь не остался в «полусостоянии»
    }
    setDeletePending(false);
    setDeleteArmed(false);
    closeSettings();
    onLogout();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        if (settingsOpen) closeSettings();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setOpen, settingsOpen]);

  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);

  const modeBtnStyle = (active: boolean): React.CSSProperties => ({
    background: active ? "#2c2d33" : "transparent",
    color: active ? "#fff" : "#c9cad0",
    border: "1px solid " + (active ? "#10b981" : "#3a3b42"),
    borderRadius: 10,
    padding: "10px 12px",
    fontSize: 14,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 10,
    flex: 1,
  });

  // стиль заголовка сворачиваемой вкладки
  const sectionHeaderStyle: React.CSSProperties = {
    width: "100%",
    textAlign: "left",
    background: "transparent",
    border: "none",
    color: "#fff",
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 0",
  };

  // общий контейнер содержимого вкладки: плавные высота и прозрачность
  const sectionBodyStyle = (open: boolean): React.CSSProperties => ({
    maxHeight: open ? 620 : 0,
    opacity: open ? 1 : 0,
    overflow: "hidden",
    transition: "max-height 0.3s ease, opacity 0.25s ease",
  });

  function toggleSection(section: "voice" | "profile") {
    setOpenSection((prev) => (prev === section ? null : section));
  }

  return (
    <>
      {settingsStyles}

      {/* затемнение поверх страницы */}
      <div
        onClick={() => setOpen(false)}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.45)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 0.25s ease",
          zIndex: 40,
        }}
      />

      {/* выезжающая панель */}
      <aside
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          bottom: 0,
          width: 280,
          maxWidth: "82vw",
          background: "#1e1f24",
          color: "#e8e8ea",
          transform: open ? "translateX(0)" : "translateX(-100%)",
          transition: "transform 0.25s ease",
          zIndex: 45,
          display: "flex",
          flexDirection: "column",
          padding: "72px 12px 16px",
          boxShadow: "2px 0 16px rgba(0,0,0,0.3)",
        }}
      >
        {/* логотип + название */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "4px 8px 16px",
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: "linear-gradient(to bottom, #0e2a22, #08080c)",
              boxShadow: "0 4px 12px rgba(16,185,129,0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 18,
              fontWeight: 700,
              color: "#fff",
            }}
          >
            N
          </div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>Nexus</div>
        </div>

        {/* режимы */}
        <div
          style={{
            fontSize: 12,
            color: "#8a8b92",
            padding: "0 8px 8px",
            textTransform: "uppercase",
            letterSpacing: 0.5,
          }}
        >
          Режимы
        </div>
        <div style={{ display: "flex", gap: 8, padding: "0 0 4px" }}>
          <button
            onClick={() => {
              onModeChange("chat");
              setOpen(false);
            }}
            style={modeBtnStyle(mode === "chat")}
          >
            <ChatIcon />
            N чат
          </button>
          <button
            onClick={() => {
              onModeChange("fit");
              setOpen(false);
            }}
            style={modeBtnStyle(mode === "fit")}
          >
            <FitIcon />
            N фит
          </button>
        </div>

        {/* новый чат / новый диалог — в обоих режимах */}
        <button
          onClick={() => {
            onNewChat();
            setOpen(false);
          }}
          style={{
            background: "#2c2d33",
            color: "#e8e8ea",
            border: "none",
            borderRadius: 10,
            padding: "12px 14px",
            fontSize: 15,
            textAlign: "left",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 12,
          }}
        >
          <NewChatIcon />
          {mode === "fit" ? "Новый диалог" : "Новый чат"}
        </button>

        {/* история — своя для каждого режима */}
        <div
          style={{
            marginTop: 20,
            fontSize: 12,
            color: "#8a8b92",
            padding: "0 8px 8px",
            textTransform: "uppercase",
            letterSpacing: 0.5,
          }}
        >
          {mode === "fit" ? "Диалоги с тренером" : "История чатов"}
        </div>

        <div style={{ flex: 1, overflowY: "auto" }}>
          {sorted.length === 0 ? (
            <div style={{ color: "#6d6e75", fontSize: 14, padding: "0 8px" }}>
              {mode === "fit"
                ? "Пока пусто — напиши тренеру"
                : "Пока пусто — появится позже"}
            </div>
          ) : (
            sorted.map((chat) => (
              <div
                key={chat.id}
                onClick={() => {
                  onSelectChat(chat.id);
                  setOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  borderRadius: 10,
                  padding: "10px 8px 10px 12px",
                  marginBottom: 2,
                  cursor: "pointer",
                  background:
                    chat.id === activeId ? "#2c2d33" : "transparent",
                }}
              >
                <div
                  style={{
                    flex: 1,
                    fontSize: 14,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    color: chat.id === activeId ? "#fff" : "#c9cad0",
                  }}
                >
                  {chat.title}
                </div>
                <button
                  aria-label="Удалить чат"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteChat(chat.id);
                  }}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#6d6e75",
                    cursor: "pointer",
                    padding: 4,
                    display: "flex",
                    flexShrink: 0,
                  }}
                >
                  <TrashIcon />
                </button>
              </div>
            ))
          )}
        </div>

        <div style={{ borderTop: "1px solid #2c2d33", paddingTop: 12 }}>
          <button
            onClick={() => setSettingsOpen(true)}
            style={{
              background: "transparent",
              color: "#e8e8ea",
              border: "none",
              padding: "10px 8px",
              fontSize: 15,
              textAlign: "left",
              width: "100%",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <GearIcon />
            Настройки
          </button>
        </div>
      </aside>

      {/* окно настроек: остаётся в DOM, пока идёт анимация закрытия */}
      {settingsOpen && (
        <>
          <div
            onClick={closeSettings}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.55)",
              zIndex: 55,
              animation: (settingsClosing ? "nx-overlay-out" : "nx-overlay-in") + " 0.2s ease both",
            }}
          />
          <div
            style={{
              position: "fixed",
              top: "50%",
              left: "50%",
              width: 320,
              maxWidth: "88vw",
              maxHeight: "80vh",
              overflowY: "auto",
              background: "#24252b",
              color: "#e8e8ea",
              borderRadius: 16,
              padding: 20,
              zIndex: 60,
              boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
              animation:
                (settingsClosing ? "nx-modal-out" : "nx-modal-in") + " 0.2s ease both",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <div style={{ fontSize: 17, fontWeight: 700 }}>Настройки</div>
              <button
                aria-label="Закрыть настройки"
                onClick={closeSettings}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#8a8b92",
                  cursor: "pointer",
                  display: "flex",
                  padding: 4,
                }}
              >
                <CloseIcon />
              </button>
            </div>

            {/* ----- вкладка «Озвучка» ----- */}
            <div style={{ borderBottom: "1px solid #3a3b42" }}>
              <button
                onClick={() => toggleSection("voice")}
                aria-expanded={openSection === "voice"}
                style={sectionHeaderStyle}
              >
                <span>Озвучка</span>
                <ChevronIcon open={openSection === "voice"} />
              </button>

              <div style={sectionBodyStyle(openSection === "voice")}>
                <div style={{ paddingBottom: 16 }}>
                  {/* озвучка ответов */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 20,
                    }}
                  >
                    <div style={{ fontSize: 15 }}>Озвучка ответов</div>
                    <button
                      onClick={onToggleTts}
                      aria-label={ttsOn ? "Выключить озвучку" : "Включить озвучку"}
                      style={{
                        width: 46,
                        height: 26,
                        borderRadius: 13,
                        border: "none",
                        cursor: "pointer",
                        position: "relative",
                        background: ttsOn ? "#10b981" : "#3a3b42",
                        transition: "background 0.2s ease",
                        flexShrink: 0,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          top: 3,
                          left: ttsOn ? 23 : 3,
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                          background: "#fff",
                          transition: "left 0.2s ease",
                        }}
                      />
                    </button>
                  </div>

                  {/* выбор голоса */}
                  <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 15, marginBottom: 10 }}>Голос</div>
                    {voices.map((v) => {
                      const selected = v.id === voice;
                      return (
                        <button
                          key={v.id}
                          onClick={() => onVoiceChange(v.id)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            width: "100%",
                            textAlign: "left",
                            background: selected ? "#2c2d33" : "transparent",
                            border: "1px solid " + (selected ? "#10b981" : "#3a3b42"),
                            borderRadius: 10,
                            padding: "10px 12px",
                            marginBottom: 6,
                            fontSize: 14,
                            color: selected ? "#fff" : "#c9cad0",
                            cursor: "pointer",
                          }}
                        >
                          <span>{v.label}</span>
                          {selected && (
                            <span style={{ color: "#10b981", display: "flex" }}>
                              <CheckIcon />
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <div style={{ fontSize: 12, color: "#6d6e75", marginTop: 4 }}>
                      Новый голос начнёт звучать со следующего ответа
                    </div>
                  </div>

                  {/* скорость речи */}
                  <div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 15,
                        marginBottom: 8,
                      }}
                    >
                      <span>Скорость речи</span>
                      <span style={{ color: "#8a8b92" }}>{speechRate.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.75"
                      max="1.5"
                      step="0.05"
                      value={speechRate}
                      onChange={(e) => onRateChange(parseFloat(e.target.value))}
                      style={{ width: "100%", accentColor: "#10b981" }}
                    />
                    <div
                      style={{
                        fontSize: 12,
                        color: "#6d6e75",
                        marginTop: 6,
                      }}
                    >
                      Влияет на воспроизведение голоса Nexus
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ----- вкладка «Профиль» ----- */}
            <div>
              <button
                onClick={() => toggleSection("profile")}
                aria-expanded={openSection === "profile"}
                style={sectionHeaderStyle}
              >
                <span>Профиль</span>
                <ChevronIcon open={openSection === "profile"} />
              </button>

              <div style={sectionBodyStyle(openSection === "profile")}>
                <div style={{ paddingBottom: 4 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#fff" }}>
                    {user?.name || "Без имени"}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "#8a8b92",
                      wordBreak: "break-all",
                      marginTop: 2,
                      marginBottom: 12,
                    }}
                  >
                    {user?.email}
                  </div>
                  <button
                    onClick={onLogout}
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: "1px solid #3a3b42",
                      borderRadius: 10,
                      padding: "12px 0",
                      color: "#f87171",
                      fontSize: 15,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <ExitIcon />
                    Выйти из аккаунта
                  </button>

                  {/* удаление аккаунта: первый клик — подтверждение, второй — удаление */}
                  <button
                    onClick={handleDeleteAccount}
                    disabled={deletePending}
                    style={{
                      width: "100%",
                      background: deleteArmed ? "#7f1d1d" : "transparent",
                      border: "1px solid " + (deleteArmed ? "#ef4444" : "#3a3b42"),
                      borderRadius: 10,
                      padding: "12px 10px",
                      color: "#f87171",
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: deletePending ? "wait" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      opacity: deletePending ? 0.7 : 1,
                    }}
                  >
                    <TrashIcon />
                    {deletePending
                      ? "Удаляем…"
                      : deleteArmed
                        ? "Точно удалить?"
                        : "Удалить аккаунт"}
                  </button>
                  {deleteArmed && !deletePending && (
                    <div
                      style={{
                        fontSize: 12,
                        color: "#8a8b92",
                        marginTop: 6,
                        textAlign: "center",
                      }}
                    >
                      Аккаунт и все данные будут стёрты
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* кнопка с тремя полосками — ниже зоны размытия, ездит вместе с панелью */}
      <button
        aria-label={open ? "Закрыть меню" : "Открыть меню"}
        onClick={() => setOpen(!open)}
        style={{
          position: "fixed",
          top: 72,
          left: 14,
          zIndex: 50,
          width: 42,
          height: 42,
          borderRadius: 10,
          border: "1px solid rgba(255,255,255,0.25)",
          background: open ? "transparent" : "#2f3138",
          color: "#fff",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: open ? "translateX(280px)" : "translateX(0)",
          transition: "transform 0.25s ease, background 0.25s ease",
        }}
      >
        <MenuIcon />
      </button>
    </>
  );
}
