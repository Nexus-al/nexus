"use client";

import { useState } from "react";

function DeleteAccountButton() {
  const [confirming, setConfirming] = useState(false);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setLoading(true);
    setError(null);

    const res = await fetch("/api/delete-account", { method: "POST" });

    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setError(body?.error ?? "Не удалось удалить аккаунт");
      setLoading(false);
      return;
    }

    try {
      localStorage.removeItem("nexus_profile");
      localStorage.removeItem("nexus_plan");
      localStorage.removeItem("nexus_fit_done");
    } catch {}

    window.location.href = "/";
  }

  return (
    <div>
      {!confirming ? (
        <button
          onClick={() => setConfirming(true)}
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
            marginTop: 12,
          }}
        >
          Удалить аккаунт
        </button>
      ) : (
        <div
          style={{
            marginTop: 12,
            border: "1px solid rgba(248,113,113,0.4)",
            borderRadius: 12,
            padding: 16,
            background: "rgba(248,113,113,0.06)",
          }}
        >
          <div style={{ fontSize: 14, color: "#e8e8ea", lineHeight: 1.55, marginBottom: 10 }}>
            Аккаунт и данные будут удалены <b>безвозвратно</b>.
            Введите <b style={{ color: "#f87171" }}>УДАЛИТЬ</b> для подтверждения:
          </div>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="УДАЛИТЬ"
            style={{
              width: "100%",
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: 10,
              padding: "10px 12px",
              color: "#fff",
              fontSize: 15,
              outline: "none",
              marginBottom: 10,
            }}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={handleDelete}
              disabled={text !== "УДАЛИТЬ" || loading}
              style={{
                flex: 1,
                background: text === "УДАЛИТЬ" && !loading ? "#ef4444" : "rgba(239,68,68,0.3)",
                border: "none",
                borderRadius: 10,
                padding: "11px 0",
                color: "#fff",
                fontSize: 14,
                fontWeight: 600,
                cursor: text === "УДАЛИТЬ" && !loading ? "pointer" : "not-allowed",
              }}
            >
              {loading ? "Удаляем..." : "Удалить навсегда"}
            </button>
            <button
              onClick={() => {
                setConfirming(false);
                setText("");
              }}
              style={{
                flex: 1,
                background: "transparent",
                border: "1px solid #3a3b42",
                borderRadius: 10,
                padding: "11px 0",
                color: "#c9cad0",
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              Отмена
            </button>
          </div>
          {error && <div style={{ fontSize: 13, color: "#f87171", marginTop: 10 }}>{error}</div>}
        </div>
      )}
    </div>
  );
}

export default DeleteAccountButton;
