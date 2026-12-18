import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";

function getAdmin(): SupabaseClient {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();
    const mail = String(email || "").trim().toLowerCase();
    const pass = String(password || "");

    if (!mail || !pass) {
      return NextResponse.json({ error: "Заполни email и пароль" }, { status: 400 });
    }

    const admin = getAdmin();
    const { data, error } = await admin
      .from("users")
      .select("id, email, name, salt, password_hash")
      .eq("email", mail)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Пользователь с такой почтой не найден" }, { status: 404 });
    }

    // аккаунт создан через Google — пароля у него нет
    if (!data.password_hash || data.password_hash === "EMPTY") {
      return NextResponse.json(
        { error: "Эта почта зарегистрирована через Google — войди кнопкой Google" },
        { status: 401 }
      );
    }

    const ok = bcrypt.compareSync(pass, data.password_hash);
    if (!ok) {
      return NextResponse.json({ error: "Неверный email или пароль" }, { status: 401 });
    }

    return NextResponse.json({
      ok: true,
      user: { id: data.id, email: data.email, name: data.name || "Атлет" },
    });
  } catch {
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 });
  }
}
