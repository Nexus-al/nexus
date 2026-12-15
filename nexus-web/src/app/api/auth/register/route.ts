import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL as string,
  process.env.SUPABASE_SERVICE_ROLE_KEY as string
);

export async function POST(req: Request) {
  try {
    const { email, password, name } = await req.json();
    const mail = String(email || "").trim().toLowerCase();
    const pass = String(password || "");
    const nick = String(name || "").trim() || "Атлет";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      return NextResponse.json({ error: "Некорректный email" }, { status: 400 });
    }
    if (pass.length < 6) {
      return NextResponse.json({ error: "Пароль минимум 6 символов" }, { status: 400 });
    }

    // есть ли уже такой email
    const { data: existing } = await supabase
      .from("users")
      .select("email, password_hash")
      .eq("email", mail)
      .maybeSingle();

    if (existing) {
      const hasPassword = existing.password_hash && existing.password_hash !== "EMPTY";
      if (hasPassword) {
        return NextResponse.json({ error: "Такой аккаунт уже есть — войдите по паролю" }, { status: 409 });
      }
      // email занят Google-аккаунтом без пароля
      return NextResponse.json(
        { error: "Эта почта зарегистрирована через Google — войдите кнопкой Google" },
        { status: 409 }
      );
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const password_hash = bcrypt.hashSync(pass, 10);

    const { data, error } = await supabase
      .from("users")
      .insert({ email: mail, name: nick, salt, password_hash, height: 175, weight: 75 })
      .select("id, email, name, height, weight")
      .single();

    if (error) {
      return NextResponse.json({ error: "Не удалось создать аккаунт: " + error.message }, { status: 500 });
    }
    return NextResponse.json({ user: data });
  } catch {
    return NextResponse.json({ error: "Ошибка сервера регистрации" }, { status: 500 });
  }
}
