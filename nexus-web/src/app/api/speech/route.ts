export async function POST(req: Request) {
  const key = process.env.YANDEX_SPEECH_KEY || "";
  console.log("[STT] key length:", key.length, "| starts with:", key.slice(0, 4));

  try {
    const bytes = Buffer.from(await req.arrayBuffer());

    if (bytes.length === 0) {
      console.warn("[STT] empty audio, nothing to send");
      return Response.json({ text: "" });
    }

    const res = await fetch(
      "https://stt.api.cloud.yandex.net/speech/v1/stt:recognize?format=lpcm&sampleRateHertz=16000&lang=ru-RU",
      {
        method: "POST",
        headers: {
          Authorization: `Api-Key ${key}`,
          "Content-Type": "application/octet-stream",
        },
        body: bytes,
      }
    );

    const text = await res.text();

    if (!res.ok) {
      console.error("[STT] error:", res.status, text);
      return Response.json({ text: "" });
    }

    const data = JSON.parse(text);
    const recognized = data.result || "";
    console.log("[STT] recognized:", recognized);
    return Response.json({ text: recognized });
  } catch (e) {
    console.error("[STT] exception:", e);
    return Response.json({ text: "" });
  }
}
