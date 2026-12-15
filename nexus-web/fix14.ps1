$ErrorActionPreference = 'Stop'

# --- 1) route.ts: полный перевод на поток ---
$route = @'
import { NextResponse } from "next/server";

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // нужно для песочницы GigaChat

const AUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth";
const CHAT_URL = "https://gigachat.devices.sberbank.ru/api/v1/chat/completions";
const FILES_URL = "https://gigachat.devices.sberbank.ru/api/v1/files";

const SYSTEM_PROMPT =
  "Ты — Nexus, дружелюбный личный ассистент. Отвечай кратко, тепло и на русском. Пользователь может прислать фото — тогда опиши его и ответь на вопрос.";

type OutMessage = { role: string; content: unknown; attachments?: string[] };

let cachedToken: { value: string; exp: number } | null = null;

async function getToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.exp) return cachedToken.value;
  const res = await fetch(AUTH_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${process.env.GIGACHAT_KEY}`,
      RqUID: crypto.randomUUID(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "scope=GIGACHAT_API_PERS",
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Не удалось получить токен GigaChat");
  const data = await res.json();
  cachedToken = { value: data.access_token, exp: Date.now() + 25 * 60 * 1000 };
  return cachedToken.value;
}

// загружаем фото в GigaChat и получаем file_id
async function uploadImage(token: string, base64: string): Promise<string> {
  const bytes = Buffer.from(base64, "base64");
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "image/jpeg" }), "photo.jpg");
  form.append("purpose", "general");
  const res = await fetch(FILES_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Не удалось загрузить фото: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  const fileId = data?.id || data?.file?.id;
  if (!fileId) throw new Error("GigaChat не вернул file_id");
  return fileId;
}

async function askGiga(token: string, model: string, messages: OutMessage[], maxTokens: number, stream: boolean) {
  const res = await fetch(CHAT_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      temperature: 0.7,
      max_tokens: maxTokens,
      stream,
    }),
    cache: "no-store",
  });
  return res;
}

// разбираем SSE от GigaChat и отдаём наружу чистый текст кусочками
function sseToChunks(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      const reader = body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          const s = line.trim();
          if (!s.startsWith("data:")) continue;
          const payload = s.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const j = JSON.parse(payload);
            const piece = j?.choices?.[0]?.delta?.content;
            if (typeof piece === "string" && piece) controller.enqueue(enc.encode(piece));
          } catch {}
        }
      }
      controller.close();
    },
  });
}

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    const token = await getToken();

    // превращаем сообщения в формат GigaChat; фото грузим как файл
    let hasImage = false;
    const out: OutMessage[] = [];
    for (const m of messages) {
      if (m.image) {
        hasImage = true;
        const fileId = await uploadImage(token, m.image);
        out.push({ role: m.role, content: m.content || "", attachments: [fileId] });
      } else {
        out.push({ role: m.role, content: m.content });
      }
    }

    const res = await askGiga(
      token,
      hasImage ? "GigaChat-Max" : "GigaChat",
      out,
      hasImage ? 500 : 200,
      true
    );

    if (res.ok && res.body) {
      return new Response(sseToChunks(res.body), {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    console.error("[CHAT] error:", res.status, await res.text().catch(() => ""));

    // страховка: если vision-модель недоступна — отвечаем без фото (обычным JSON)
    if (hasImage) {
      const fallbackMsgs: OutMessage[] = out.map((m) =>
        Array.isArray(m.content)
          ? { role: m.role, content: "(пользователь прислал фото, но я не смог его рассмотреть)" }
          : m
      );
      const retry = await askGiga(token, "GigaChat", fallbackMsgs, 200, false);
      if (!retry.ok) throw new Error("GigaChat ответил ошибкой");
      const data = await retry.json();
      return NextResponse.json({ text: data.choices[0].message.content });
    }

    throw new Error("GigaChat ответил ошибкой");
  } catch (e) {
    return NextResponse.json(
      { text: "Хм, что-то отвалилось у меня внутри. Попробуй ещё раз 🙂" },
      { status: 500 }
    );
  }
}
'@
[IO.File]::WriteAllText('src\app\api\chat\route.ts', $route)
Write-Host 'ROUTE OK'

# --- 2) page.tsx: клиент читает поток ---
$p = 'src\app\page.tsx'
$t = [IO.File]::ReadAllText($p)

$pattern = '\r?\n\s*const data = await res\.json\(\);\r?\n\s*setMessages\(\(m\) => \[\.\.\.m, \{ role: "nexus", text: data\.text \}\]\);\r?\n\s*speak\(data\.text\);'
$client = @'
      if (!res.ok || !res.body) throw new Error("no stream");
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const data = await res.json();
        typeOut(data.text);
        speak(data.text);
      } else {
        setThinking(false);
        setMessages((m) => [...m, { role: "nexus", text: "" }]);
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let full = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          full += dec.decode(value, { stream: true });
          const shown = full;
          setMessages((m) => {
            const copy = [...m];
            copy[copy.length - 1] = { ...copy[copy.length - 1], text: shown };
            return copy;
          });
        }
        speak(full);
      }
'@

if ($t -match $pattern) {
  $t = [regex]::Replace($t, $pattern, $client)
  [IO.File]::WriteAllText($p, $t)
  Write-Host 'CLIENT OK'
} elseif ($t -match 'getReader') {
  Write-Host 'CLIENT ALREADY DONE'
} else {
  Write-Host 'CLIENT ANCHOR NOT FOUND'
  exit 1
}
Write-Host 'DONE'
