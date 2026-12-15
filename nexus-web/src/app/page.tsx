"use client";
import NexusThinking from "./components/NexusThinking";
import VoiceWaves from "./components/VoiceWaves";
import AuthScreen from "./components/AuthScreen";

import { useState, useRef, useEffect } from "react";
import Sidebar from "./components/Sidebar";
import Fitness, { AI_GREETING, type AiMsg } from "./components/Fitness";

type Message = { role: "user" | "nexus"; text: string; image?: string };
type Chat = { id: string; title: string; messages: Message[]; updatedAt: number };
type VoiceOption = { id: string; label: string };
type Mode = "chat" | "fit";
type User = { id?: string; email: string; name?: string };

const GREETING: Message = {
  role: "nexus",
  text: "Привет! Я Nexus. Спроси что-нибудь — можно печатать, говорить голосом или присылать фото 🙂",
};

// конвертеры: сообщения тренера (assistant) ↔ сообщения истории (nexus)
function toChatMsgs(arr: AiMsg[]): Message[] {
  return arr.map((m) => ({ role: m.role === "user" ? "user" : "nexus", text: m.text, image: m.image }));
}
function toAiMsgs(arr: Message[]): AiMsg[] {
  return arr.map((m) => ({ role: m.role === "user" ? "user" : "assistant", text: m.text, image: m.image }));
}

// список голосов Яндекс SpeechKit (ru-RU)
const VOICES: VoiceOption[] = [
  { id: "alena", label: "Алёна — женский, тёплый" },
  { id: "filipp", label: "Филипп — мужской, приятный" },
  { id: "jane", label: "Джейн — женский, мягкий" },
  { id: "oksana", label: "Оксана — женский, нейтральный" },
  { id: "ermil", label: "Ермил — мужской, бодрый" },
  { id: "madirus", label: "Мадирус — мужской, глубокий" },
  { id: "zahar", label: "Захар — мужской, спокойный" },
];

function resampleTo16k(samples: Float32Array, from: number): Float32Array {
  if (from === 16000) return samples;
  const ratio = from / 16000;
  const length = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const pos = i * ratio;
    const left = Math.floor(pos);
    const right = Math.min(left + 1, samples.length - 1);
    out[i] = samples[left] + (samples[right] - samples[left]) * (pos - left);
  }
  return out;
}

function encodePcm(samples: Float32Array): ArrayBuffer {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out.buffer;
}

// сжимаем фото: не больше 1024px по большей стороне, jpeg ~75%
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1024;
      let w = img.width;
      let h = img.height;
      if (w > max || h > max) {
        const k = max / Math.max(w, h);
        w = Math.round(w * k);
        h = Math.round(h * k);
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")?.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.75).split(",")[1]);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Не удалось прочитать фото"));
    };
    img.src = url;
  });
}

// иконка микрофона
function MicIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <line x1="12" y1="17.5" x2="12" y2="21.5" />
      <line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
    </svg>
  );
}

// иконка отправки (стрелка)
function SendIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="13 6 19 12 13 18" />
    </svg>
  );
}

// иконка «скрепка» для фото
function ClipIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

// мини-крестик для превью
function XIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  );
}

// плавное проявление текста Nexus: каждое слово — отдельный спан с анимацией
function NexusText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\s+)/)
        .map((tok, j) =>
          tok ? (
            <span key={j} className="nx-token">
              {tok}
            </span>
          ) : null
        )}
    </>
  );
}

export default function Home() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<Mode>("chat");
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  // история переписок с ИИ-тренером («N фит»)
  const [fitChats, setFitChats] = useState<Chat[]>([]);
  const [fitActiveId, setFitActiveId] = useState<string | null>(null);
  const [fitMsgs, setFitMsgs] = useState<AiMsg[]>([AI_GREETING]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const [ttsOn, setTtsOn] = useState(true);
  const [speechRate, setSpeechRate] = useState(1);
  const [voice, setVoice] = useState(VOICES[0].id);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const ttsRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ttsOnRef = useRef(true);
  const speechRateRef = useRef(1);
  const voiceRef = useRef(VOICES[0].id);

  // загрузка истории, настроек и сессии при открытии приложения
  useEffect(() => {
    try {
      const rawUser = localStorage.getItem("nexus_user");
      if (rawUser) setUser(JSON.parse(rawUser));
      const raw = localStorage.getItem("nexus_chats");
      if (raw) setChats(JSON.parse(raw));
      const rawFit = localStorage.getItem("nexus_fit_chats");
      if (rawFit) setFitChats(JSON.parse(rawFit));
      const rawSettings = localStorage.getItem("nexus_settings");
      if (rawSettings) {
        const s = JSON.parse(rawSettings);
        if (typeof s.ttsOn === "boolean") {
          setTtsOn(s.ttsOn);
          ttsOnRef.current = s.ttsOn;
        }
        if (typeof s.speechRate === "number") {
          setSpeechRate(s.speechRate);
          speechRateRef.current = s.speechRate;
        }
        if (typeof s.voice === "string") {
          const known = VOICES.some((v) => v.id === s.voice);
          if (known) {
            setVoice(s.voice);
            voiceRef.current = s.voice;
          }
        }
      }
    } catch {}
  }, []);

  // сохранение истории чатов при изменении
  useEffect(() => {
    try {
      localStorage.setItem("nexus_chats", JSON.stringify(chats));
    } catch {}
  }, [chats]);

  // сохранение истории фит-диалогов при изменении
  useEffect(() => {
    try {
      localStorage.setItem("nexus_fit_chats", JSON.stringify(fitChats));
    } catch {}
  }, [fitChats]);

  // сохранение настроек при изменении
  useEffect(() => {
    try {
      localStorage.setItem(
        "nexus_settings",
        JSON.stringify({ ttsOn, speechRate, voice })
      );
    } catch {}
  }, [ttsOn, speechRate, voice]);

  // привязка текущего диалога к истории
  useEffect(() => {
    const hasUser = messages.some((m) => m.role === "user");
    if (!hasUser) return;
    const first = messages.find((m) => m.role === "user");
    const title =
      (first?.text || (first?.image ? "Фото" : "Чат")).slice(0, 40);
    if (activeId) {
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeId ? { ...c, messages, updatedAt: Date.now() } : c
        )
      );
    } else {
      const id = `chat_${Date.now()}`;
      setActiveId(id);
      setChats((prev) => [{ id, title, messages, updatedAt: Date.now() }, ...prev]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  // привязка текущего диалога с тренером к фит-истории
  useEffect(() => {
    const hasUser = fitMsgs.some((m) => m.role === "user");
    if (!hasUser) return;
    const first = fitMsgs.find((m) => m.role === "user");
    const title = (first?.text || (first?.image ? "Фото" : "Диалог")).slice(0, 40);
    if (fitActiveId) {
      setFitChats((prev) =>
        prev.map((c) =>
          c.id === fitActiveId
            ? { ...c, messages: toChatMsgs(fitMsgs), updatedAt: Date.now() }
            : c
        )
      );
    } else {
      const id = `fit_${Date.now()}`;
      setFitActiveId(id);
      setFitChats((prev) => [
        { id, title, messages: toChatMsgs(fitMsgs), updatedAt: Date.now() },
        ...prev,
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitMsgs]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

  useEffect(() => {
    if (!stickRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, thinking, listening]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function toggleTts() {
    const next = !ttsOnRef.current;
    ttsOnRef.current = next;
    setTtsOn(next);
    if (!next && ttsRef.current) {
      ttsRef.current.pause();
      ttsRef.current = null;
    }
  }

  function changeRate(v: number) {
    speechRateRef.current = v;
    setSpeechRate(v);
    if (ttsRef.current) {
      ttsRef.current.playbackRate = v;
    }
  }

  function changeVoice(v: string) {
    voiceRef.current = v;
    setVoice(v);
  }

  // выход из аккаунта: чистим сессию и возвращаем экран входа
  function logout() {
    try { localStorage.removeItem("nexus_user"); } catch {}
    setUser(null);
  }

  function newChat() {
    setActiveId(null);
    setMessages([GREETING]);
    setSidebarOpen(false);
  }

  function openChat(id: string) {
    const chat = chats.find((c) => c.id === id);
    setActiveId(id);
    setMessages(chat ? chat.messages : [GREETING]);
    setSidebarOpen(false);
  }

  function deleteChat(id: string) {
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) {
      setActiveId(null);
      setMessages([GREETING]);
    }
  }

  function newFitChat() {
    setFitActiveId(null);
    setFitMsgs([AI_GREETING]);
    setSidebarOpen(false);
  }

  function openFitChat(id: string) {
    const chat = fitChats.find((c) => c.id === id);
    setFitActiveId(id);
    setFitMsgs(chat ? toAiMsgs(chat.messages) : [AI_GREETING]);
    setSidebarOpen(false);
  }

  function deleteFitChat(id: string) {
    setFitChats((prev) => prev.filter((c) => c.id !== id));
    if (id === fitActiveId) {
      setFitActiveId(null);
      setFitMsgs([AI_GREETING]);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    try {
      const base64 = await compressImage(file);
      setPendingImage(base64);
    } catch {
      typeOut("Не смог прочитать это фото… попробуй другое 🙂");
    }
  }

  async function speak(text: string) {
    if (!ttsOnRef.current) return;
    const clean = text
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
      .slice(0, 500)
      .trim();
    if (!clean) return;
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, voice: voiceRef.current }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      if (ttsRef.current) {
        ttsRef.current.pause();
        ttsRef.current = null;
      }
      const audio = new Audio(URL.createObjectURL(blob));
      audio.playbackRate = speechRateRef.current;
      ttsRef.current = audio;
      audio.play();
    } catch {}
  }

  const typeTimer = useRef<number | null>(null);
  const typeFullRef = useRef("");

  function typeOut(full: string) {
    if (typeTimer.current) {
      window.clearInterval(typeTimer.current);
      typeTimer.current = null;
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { ...copy[copy.length - 1], text: typeFullRef.current };
        return copy;
      });
    }
    typeFullRef.current = full;
    setThinking(false);
    setMessages((m) => [...m, { role: "nexus", text: "" }]);
    const words = full.split(/(\s+)/);
    let i = 0;
    typeTimer.current = window.setInterval(() => {
      i += 2;
      const part = words.slice(0, i).join("");
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { ...copy[copy.length - 1], text: part };
        return copy;
      });
      if (i >= words.length) {
        if (typeTimer.current) window.clearInterval(typeTimer.current);
        typeTimer.current = null;
      }
    }, 45);
  }

  async function send(text: string) {
    const hasImage = !!pendingImage;
    const t = text.trim();
    if ((!t && !hasImage) || thinking) return;
    const history: Message[] = [
      ...messages,
      { role: "user", text: t, image: pendingImage ?? undefined },
    ];
    setMessages(history);
    setInput("");
    setPendingImage(null);
    setThinking(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history
            .map((m) => ({
              role: m.role === "user" ? "user" : "assistant",
              content: m.text,
              image: m.image,
            }))
            .slice(1),
        }),
      });
      if (!res.ok || !res.body) throw new Error("no stream");
      const ct = res.headers.get("content-type") || "";

      if (ct.includes("application/json")) {
        // обычный JSON — фолбэк для фото, печатаем целиком
        const data = await res.json();
        typeOut(data.text);
        speak(data.text);
      } else {
        // поток — наращиваем последний пузырь по мере поступления текста
        setThinking(false);
        setMessages((m) => [...m, { role: "nexus", text: "" }]);
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let full = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          full += dec.decode(value, { stream: true });
          setMessages((m) => {
            const copy = [...m];
            copy[copy.length - 1] = { ...copy[copy.length - 1], text: full };
            return copy;
          });
        }
        speak(full);
      }
    } catch {
      typeOut("Связь пропала… попробуй ещё раз 🙂");
    }
    setThinking(false);
  }

  async function toggleMic() {
    if (listening) {
      await stopAndRecognize();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;
      chunksRef.current = [];
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (e) => {
        chunksRef.current.push(
          new Float32Array(e.inputBuffer.getChannelData(0))
        );
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      processorRef.current = processor;
      setListening(true);
    } catch {
      typeOut("Не могу добраться до микрофона — разреши доступ к нему в настройках 🙂");
    }
  }

  async function stopAndRecognize() {
    const rate = audioCtxRef.current?.sampleRate || 16000;
    try {
      processorRef.current?.disconnect();
      sourceRef.current?.disconnect();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      await audioCtxRef.current?.close();
    } catch {}
    processorRef.current = null;
    sourceRef.current = null;
    streamRef.current = null;
    audioCtxRef.current = null;
    setListening(false);

    const merged = chunksRef.current;
    if (!merged.length) return;
    let total = 0;
    for (const c of merged) total += c.length;
    if (total < rate * 0.4) return; // короче 0.4 сек — случайный тап

    const all = new Float32Array(total);
    let offset = 0;
    for (const c of merged) {
      all.set(c, offset);
      offset += c.length;
    }
    const pcm = encodePcm(resampleTo16k(all, rate));

    setThinking(true);
    try {
      const res = await fetch("/api/speech", { method: "POST", body: pcm });
      const data = await res.json();
      if (data.text && data.text.trim()) {
        await send(data.text);
      } else {
        typeOut("Не расслышал… попробуй ещё раз 🙂");
      }
    } catch {
      typeOut("Слух подводит — попробуй ещё раз 🙂");
    }
    setThinking(false);
  }

  // имя для приветствия: первое слово из имени, иначе «Атлет»
  const firstName = (user?.name || "Атлет").trim().split(/\s+/)[0];
  // есть ли в чате сообщение пользователя — если нет, показываем приветствие
  const hasUserMsg = messages.some((m) => m.role === "user");

  // не вошёл — показываем экран входа/регистрации вместо приложения
  if (!user) {
    return (
      <AuthScreen
        onAuthed={(u) => {
          try { localStorage.setItem("nexus_user", JSON.stringify(u)); } catch {}
          setUser(u);
        }}
      />
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-[#08080c] px-4 pb-4 pt-32 text-white">
      <Sidebar
        open={sidebarOpen}
        setOpen={setSidebarOpen}
        mode={mode}
        onModeChange={setMode}
        chats={mode === "fit" ? fitChats : chats}
        activeId={mode === "fit" ? fitActiveId : activeId}
        onNewChat={mode === "fit" ? newFitChat : newChat}
        onSelectChat={mode === "fit" ? openFitChat : openChat}
        onDeleteChat={mode === "fit" ? deleteFitChat : deleteChat}
        ttsOn={ttsOn}
        onToggleTts={toggleTts}
        speechRate={speechRate}
        onRateChange={changeRate}
        voices={VOICES}
        voice={voice}
        onVoiceChange={changeVoice}
        user={user}
        onLogout={logout}
      />

      {mode === "fit" ? (
        // ---------- РЕЖИМ N ФИТ ----------
        <Fitness fitMsgs={fitMsgs} setFitMsgs={setFitMsgs} speak={speak} userName={firstName} onLogout={logout} />
      ) : (
        // ---------- РЕЖИМ N ЧАТ ----------
        <>
          <div ref={scrollRef} onScroll={handleScroll} className="flex-1 space-y-3 overflow-y-auto pb-2">
            {!hasUserMsg && (
              <div className="flex min-h-full flex-col items-center justify-center gap-3 text-center">
                <h1 className="bg-gradient-to-r from-emerald-300 to-emerald-500 bg-clip-text text-3xl font-bold text-transparent">
                  Привет, {firstName}!
                </h1>
                <p className="max-w-xs text-sm text-white/45">
                  Я Nexus. Спроси что-нибудь — можно печатать, говорить голосом или присылать фото 🙂
                </p>
              </div>
            )}
            {messages.map((m, i) => {
              if (!hasUserMsg && m.role === "nexus") return null;
              return (
                <div
                  key={i}
                  className={
                    "flex " + (m.role === "user" ? "justify-end nx-up" : "justify-start nx-fade")
                  }
                >
                  <div
                    className={
                      "max-w-[80%] text-sm leading-relaxed " +
                      (m.image
                        ? ""
                        : m.role === "user"
                          ? "rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-white/90"
                          : "text-white/85")
                    }
                  >
                    {m.image && (
                      <img
                        src={`data:image/jpeg;base64,${m.image}`}
                        alt="Фото пользователя"
                        className="mb-2 max-h-64 w-auto rounded-xl"
                      />
                    )}
                    {m.role === "nexus" ? <NexusText text={m.text} /> : m.text}
                  </div>
                </div>
              );
            })}
            {listening && (
              <div className="flex justify-start">
                <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/50">
                  <VoiceWaves streamRef={streamRef} />
                  <span>Слушаю… нажми ещё раз, чтобы отправить</span>
                </div>
              </div>
            )}
            {thinking && (
              <div className="flex justify-start py-2">
                <NexusThinking />
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="sticky bottom-0 mt-2">
            {pendingImage && (
              <div className="mb-2 flex">
                <div className="relative">
                  <img
                    src={`data:image/jpeg;base64,${pendingImage}`}
                    alt="Будет отправлено"
                    className="h-16 w-16 rounded-lg object-cover"
                  />
                  <button
                    onClick={() => setPendingImage(null)}
                    className="absolute -right-1.5 -top-1.5 rounded-full bg-[#2f3138] p-1 text-white/70"
                    aria-label="Убрать фото"
                  >
                    <XIcon />
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className={
                  "shrink-0 transition-transform active:scale-90 " +
                  (pendingImage ? "text-emerald-400" : "text-white/60")
                }
                aria-label="Прикрепить фото"
              >
                <ClipIcon />
              </button>
              <button
                onClick={toggleMic}
                className={
                  "shrink-0 transition-transform active:scale-90 " +
                  (listening ? "animate-pulse text-red-400" : "text-white/60")
                }
                aria-label="Голосовой ввод"
              >
                <MicIcon />
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send(input)}
                placeholder={listening ? "Слушаю тебя…" : pendingImage ? "Спроси что-нибудь про фото…" : "Спросите что-нибудь…"}
                className="w-full bg-transparent text-base text-white placeholder-white/35 outline-none"
              />
              <button
                onClick={() => send(input)}
                className="shrink-0 rounded-xl bg-emerald-600 p-2 text-white active:opacity-70"
                aria-label="Отправить"
              >
                <SendIcon />
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
