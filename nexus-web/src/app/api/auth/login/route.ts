import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import crypto from "crypto";

function getAdmin(): SupabaseClient {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// проверка пароля: поддерживаем bcrypt (новая регистрация)
// и старый sha256(salt+password) из ранней версии приложения
function verifyPassword(
  pass: string,
  hash: string,
  salt: string | null
): boolean {
  if (hash.startsWith("$2")) {
    return bcrypt.compareSync(pass, hash);
  }
  if (salt && salt !== "EMPTY") {
    const a = crypto.createHash("sha256").update(salt + pass).digest("hex");
    const b = crypto.createHash("sha256").update(pass + salt).digest("hex");
    return a === hash || b === hash;
  }
  return false;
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

    if (!data.password_hash || data.password_hash === "EMPTY") {
      return NextResponse.json(
        { error: "Эта почта зарегистрирована через Google — войди кнопкой Google" },
        { status: 401 }
      );
    }

    if (!verifyPassword(pass, data.password_hash, data.salt)) {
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
