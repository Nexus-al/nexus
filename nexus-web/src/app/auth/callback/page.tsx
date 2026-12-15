"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function AuthCallback() {
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        // Supabase сам подхватил код из URL при инициализации клиента —
        // остаётся прочитать готовую сессию
        const { data, error: sessionError } = await supabase.auth.getSession();
        const gu = data?.session?.user;
        if (sessionError || !gu?.email) {
          setError("Вход через Google не удался — попробуй ещё раз");
          return;
        }
        const user = {
          email: gu.email,
          name:
            (gu.user_metadata?.full_name as string) ||
            (gu.user_metadata?.name as string) ||
            undefined,
        };
        // фиксируем пользователя в таблице users (идемпотентно)
        await fetch("/api/auth/google-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(user),
        });
        localStorage.setItem("nexus_user", JSON.stringify(user));
        window.location.replace("/");
      } catch {
        setError("Вход через Google не удался — попробуй ещё раз");
      }
    })();
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#08080c] px-4 text-white">
      {error ? (
        <div style={{ textAlign: "center" }}>
          <div style={{ marginBottom: 12 }}>{error}</div>
          <a href="/" style={{ color: "#10b981" }}>Вернуться к входу</a>
        </div>
      ) : (
        "Завершаем вход через Google…"
      )}
    </div>
  );
}
