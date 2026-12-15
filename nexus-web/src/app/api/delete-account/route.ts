import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Нет токена" }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // 1. Проверяем, что токен настоящий, и узнаём, чей это аккаунт
  const token = authHeader.replace("Bearer ", "");
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Неавторизован" }, { status: 401 });
  }

  const userId = userData.user.id;

  // 2. Чистим данные из своих таблиц (если нет FK с ON DELETE CASCADE)
  //    Подставь свои реальные имена таблиц!
  await supabase.from("workouts").delete().eq("user_id", userId);
  await supabase.from("users").delete().eq("id", userId);

  // 3. Удаляем самого пользователя из auth
  const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
