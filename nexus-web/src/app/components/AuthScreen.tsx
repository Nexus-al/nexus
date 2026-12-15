"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

type AuthUser = { id?: string; email: string; name?: string };

export default function AuthScreen({ onAuthed }: { onAuthed: (u: AuthUser) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (busy) return;
    setError("");
    if (!email.trim() || !password) {
      setError("Заполни email и пароль");
      return;
    }
    setBusy(true);
    try {
      const url = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, name }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        onAuthed(data.user);
      } else {
        setError(data.error || "Что-то пошло не так");
      }
    } catch {
      setError("Нет связи с сервером — попробуй ещё раз");
    }
    setBusy(false);
  }

  // вход через Google: редирект на страницу согласия Google,
  // после подтверждения Supabase вернёт нас на /auth/callback
  async function googleLogin() {
    setError("");
    setBusy(true);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (oauthError) {
      setError("Не удалось начать вход через Google — проверь настройки провайдера в Supabase");
      setBusy(false);
    }
    // если ошибки нет — браузер уходит на Google, здесь больше ничего не делаем
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 10,
    padding: "12px 14px",
    color: "#fff",
    fontSize: 15,
    outline: "none",
  };

  // логотип Google для кнопки
  function GoogleIcon() {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5h-4v3.1C3.3 21.3 7.3 24 12 24z" />
        <path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6h-4C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
      </svg>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#08080c] px-4">
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div className="text-[26px] font-bold text-white">Nexus</div>
        <div className="mb-6 text-sm text-white/45">
          {mode === "login" ? "Вход в аккаунт" : "Создание аккаунта"}
        </div>

        <div style={{ marginBottom: 14 }}>
          <button
            onClick={() => { setMode("login"); setError(""); }}
            style={{
              background: mode === "login" ? "#2c2d33" : "transparent",
              border: "1px solid " + (mode === "login" ? "#10b981" : "#3a3b42"),
              color: mode === "login" ? "#fff" : "#c9cad0",
              borderRadius: 10,
              padding: "9px 0",
              width: "50%",
              fontSize: 14,
              cursor: "pointer",
              transition: "all 0.25s ease",
            }}
          >
            Вход
          </button>
          <button
            onClick={() => { setMode("register"); setError(""); }}
            style={{
              background: mode === "register" ? "#2c2d33" : "transparent",
              border: "1px solid " + (mode === "register" ? "#10b981" : "#3a3b42"),
              color: mode === "register" ? "#fff" : "#c9cad0",
              borderRadius: 10,
              padding: "9px 0",
              width: "50%",
              fontSize: 14,
              cursor: "pointer",
              transition: "all 0.25s ease",
            }}
          >
            Регистрация
          </button>
        </div>

        {mode === "register" && (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Имя"
            style={{ ...inputStyle, marginBottom: 10 }}
          />
        )}
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Email"
          type="email"
          autoComplete="email"
          style={{ ...inputStyle, marginBottom: 10 }}
        />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Пароль"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          style={{ ...inputStyle, marginBottom: 12 }}
        />

        {error && (
          <div style={{ color: "#f87171", fontSize: 13, marginBottom: 10, lineHeight: 1.5 }}>{error}</div>
        )}

        <button
          onClick={submit}
          disabled={busy}
          style={{
            width: "100%",
            background: "#10b981",
            border: "none",
            borderRadius: 10,
            padding: "12px 0",
            color: "#fff",
            fontSize: 15,
            fontWeight: 600,
            cursor: busy ? "wait" : "pointer",
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? "Секунду…" : mode === "login" ? "Войти" : "Создать аккаунт"}
        </button>

        {/* разделитель «или» */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 0" }}>
          <div style={{ flex: 1, height: 1, background: "#3a3b42" }} />
          <span style={{ fontSize: 12, color: "#6d6e75" }}>или</span>
          <div style={{ flex: 1, height: 1, background: "#3a3b42" }} />
        </div>

        <button
          onClick={googleLogin}
          disabled={busy}
          style={{
            width: "100%",
            background: "transparent",
            border: "1px solid #3a3b42",
            borderRadius: 10,
            padding: "12px 0",
            color: "#fff",
            fontSize: 15,
            fontWeight: 600,
            cursor: busy ? "wait" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
          }}
        >
          <GoogleIcon />
          Продолжить с Google
        </button>
      </div>
    </div>
  );
}
