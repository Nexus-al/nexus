"use client";

import { useEffect, useRef, useState } from "react";

import NexusThinking from "./NexusThinking";
import VoiceWaves from "./VoiceWaves";
import DeleteAccountButton from "./DeleteAccountButton";

// ---------- Данные профиля ----------

export type Profile = {
  name: string;
  sex: "Мужской" | "Женский";
  age: number;
  height: number;
  weight: number;
  goal: string;
  level: string;
  daysPerWeek: number;
  equipment: string;
  weightHistory: { d: string; w: number }[];
};

// Значения по умолчанию; сверяй с формулировками из nexus_core.py
const GOALS = ["Похудеть", "Поддержать форму", "Набрать мышечную массу"];
const LEVELS = ["Новичок", "Средний", "Продвинутый"];
const EQUIPMENT = ["Без инвентаря", "Гантели", "Полный зал"];
const SEXES: Profile["sex"][] = ["Мужской", "Женский"];

const DEFAULT_PROFILE: Profile = {
  name: "Атлет",
  sex: "Мужской",
  age: 25,
  height: 175,
  weight: 75,
  goal: GOALS[0],
  level: LEVELS[0],
  daysPerWeek: 3,
  equipment: EQUIPMENT[0],
  weightHistory: [],
};

type FitTab = "ai" | "workouts" | "nutrition" | "progress" | "profile" | "help";
type Exercise = { name: string; sets: number; reps: string; rest: number; group: "upper" | "lower" | "core" | "full" };

// ---------- Иконки (свои SVG, без эмодзи) ----------

function RobotIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="7" width="14" height="12" rx="3" />
      <circle cx="9.5" cy="12.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="12.5" r="1.2" fill="currentColor" stroke="none" />
      <line x1="12" y1="7" x2="12" y2="4" />
      <circle cx="12" cy="3" r="1" />
    </svg>
  );
}

function DumbbellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6.5 6.5v11M17.5 6.5v11" />
      <rect x="3" y="9" width="3.5" height="6" rx="1" />
      <rect x="17.5" y="9" width="3.5" height="6" rx="1" />
      <line x1="6.5" y1="12" x2="17.5" y2="12" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 8c-4-2-8 1-7 5s4 8 7 8 6-4 7-8-3-7-7-5z" />
      <path d="M12 8c0-2 1-4 3-5" />
    </svg>
  );
}

function ChartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="M7 15l4-5 3 3 5-7" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c1.5-4 13.5-4 14 0" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 1-1 1.7" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function RebuildIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 11a8 8 0 1 0-1.5 5.5" />
      <polyline points="20 5 20 11 14 11" />
    </svg>
  );
}

function CheckIconSmall() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 12.5 9.5 18 20 6.5" />
    </svg>
  );
}

function SendIconSmall() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="13 6 19 12 13 18" />
    </svg>
  );
}

// иконка выхода из аккаунта
function ExitIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

// иконка микрофона
function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <line x1="12" y1="17.5" x2="12" y2="21.5" />
      <line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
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

// ---------- Расчёты ----------

function nutrition(p: Profile) {
  const bmr =
    10 * p.weight + 6.25 * p.height - 5 * p.age +
    (p.sex === "Мужской" ? 5 : -161);
  const tdee = Math.round(bmr * (1.2 + 0.075 * p.daysPerWeek));
  const kcal =
    p.goal === "Похудеть" ? Math.round(tdee * 0.8) :
    p.goal === "Набрать мышечную массу" ? Math.round(tdee * 1.15) :
    tdee;
  const protein = Math.round(p.weight * (p.goal === "Набрать мышечную массу" ? 2.0 : 1.8));
  const fat = Math.max(Math.round(kcal * 0.25 / 9), 1);
  const carbs = Math.max(Math.round((kcal - protein * 4 - fat * 9) / 4), 30);
  const water = Math.round((p.weight * 30) / 50) * 50;
  return { bmr: Math.round(bmr), tdee, kcal, protein, fat, carbs, water };
}

function bmiValue(p: Profile) {
  const h = p.height / 100;
  return p.weight / (h * h);
}

function bmiCategory(v: number) {
  if (v < 18.5) return "Недостаточный вес";
  if (v < 25) return "Норма";
  if (v < 30) return "Избыточный вес";
  return "Ожирение";
}

// ---------- База упражнений ----------

const BODY: Exercise[] = [
  { name: "Отжимания", sets: 3, reps: "8–15", rest: 60, group: "upper" },
  { name: "Отжимания узким хватом", sets: 3, reps: "8–12", rest: 60, group: "upper" },
  { name: "Подтягивания", sets: 3, reps: "макс.", rest: 90, group: "upper" },
  { name: "Приседания", sets: 3, reps: "15–20", rest: 60, group: "lower" },
  { name: "Выпады", sets: 3, reps: "10 на каждую ногу", rest: 60, group: "lower" },
  { name: "Ягодичный мостик", sets: 3, reps: "15", rest: 45, group: "lower" },
  { name: "Планка", sets: 3, reps: "30–60 сек", rest: 45, group: "core" },
  { name: "Планка боковая", sets: 2, reps: "30 сек на сторону", rest: 30, group: "core" },
  { name: "Скручивания", sets: 3, reps: "15–20", rest: 45, group: "core" },
  { name: "Скалолаз", sets: 3, reps: "30 сек", rest: 45, group: "core" },
  { name: "Велосипед", sets: 3, reps: "40 сек", rest: 45, group: "core" },
  { name: "Берпи", sets: 3, reps: "8–12", rest: 60, group: "full" },
];

const DUMBBELL: Exercise[] = [
  { name: "Тяга гантели в наклоне", sets: 3, reps: "10–12 на руку", rest: 60, group: "upper" },
  { name: "Жим гантелей стоя", sets: 3, reps: "10–12", rest: 60, group: "upper" },
  { name: "Жим гантелей лёжа на полу", sets: 3, reps: "10–12", rest: 60, group: "upper" },
  { name: "Махи гантелями в стороны", sets: 3, reps: "12–15", rest: 45, group: "upper" },
  { name: "Сгибания на бицепс с гантелями", sets: 3, reps: "10–12", rest: 60, group: "upper" },
  { name: "Французский жим с гантелью", sets: 3, reps: "10–12", rest: 60, group: "upper" },
  { name: "Приседания с гантелями", sets: 3, reps: "12–15", rest: 60, group: "lower" },
  { name: "Румынская тяга с гантелями", sets: 3, reps: "10–12", rest: 60, group: "lower" },
];

const GYM: Exercise[] = [
  { name: "Жим штанги лёжа", sets: 4, reps: "8–10", rest: 90, group: "upper" },
  { name: "Тяга верхнего блока", sets: 4, reps: "10–12", rest: 90, group: "upper" },
  { name: "Тяга штанги в наклоне", sets: 4, reps: "8–10", rest: 90, group: "upper" },
  { name: "Разгибания на триблоке", sets: 3, reps: "12–15", rest: 60, group: "upper" },
  { name: "Жим ногами", sets: 4, reps: "10–12", rest: 90, group: "lower" },
  { name: "Сгибания ног в тренажёре", sets: 3, reps: "12–15", rest: 60, group: "lower" },
];

function shuffle<T>(arr: T[]): T[] {
  return arr.map((v) => [Math.random(), v] as [number, T])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
}

function pick(pool: Exercise[], group: Exercise["group"], n: number): Exercise[] {
  return shuffle(pool.filter((e) => e.group === group)).slice(0, n);
}

function generatePlan(p: Profile): Record<string, Exercise[]> {
  const tier = p.equipment === "Полный зал" ? 2 : p.equipment === "Гантели" ? 1 : 0;
  const pool = [...BODY, ...(tier >= 1 ? DUMBBELL : []), ...(tier >= 2 ? GYM : [])];
  const extraSet = p.level === "Продвинутый" ? 1 : 0;
  const bump = (exs: Exercise[]) => exs.map((e) => ({ ...e, sets: e.sets + extraSet }));

  const dayNames = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
  const templates: string[] =
    p.daysPerWeek <= 2 ? ["Всё тело A", "Всё тело B"]
    : p.daysPerWeek === 3 ? ["Верх тела", "Низ тела", "Всё тело A"]
    : p.daysPerWeek === 4 ? ["Верх тела", "Низ тела", "Верх тела", "Низ тела"]
    : ["Грудь и трицепс", "Спина и бицепс", "Ноги", "Плечи и пресс", "Всё тело B"];

  const plan: Record<string, Exercise[]> = {};
  templates.forEach((tpl, i) => {
    let exs: Exercise[] = [];
    if (tpl === "Всё тело A" || tpl === "Всё тело B") {
      exs = [...pick(pool, "upper", 2), ...pick(pool, "lower", 2), ...pick(pool, "core", 1), ...pick(pool, "full", 1)];
    } else if (tpl === "Верх тела") {
      exs = [...pick(pool, "upper", 5)];
    } else if (tpl === "Низ тела") {
      exs = [...pick(pool, "lower", 4), ...pick(pool, "core", 1)];
    } else if (tpl === "Грудь и трицепс") {
      exs = [...shuffle(pool.filter((e) => /жим|отжим/i.test(e.name))).slice(0, 3), ...shuffle(pool.filter((e) => /француз|триблок|узким/i.test(e.name))).slice(0, 2)];
    } else if (tpl === "Спина и бицепс") {
      exs = [...shuffle(pool.filter((e) => /тяга|подтяг/i.test(e.name))).slice(0, 3), ...shuffle(pool.filter((e) => /бицепс/i.test(e.name))).slice(0, 2)];
    } else if (tpl === "Ноги") {
      exs = [...pick(pool, "lower", 5)];
    } else if (tpl === "Плечи и пресс") {
      exs = [...shuffle(pool.filter((e) => /жим гантелей стоя|махи/i.test(e.name))).slice(0, 2), ...pick(pool, "core", 2)];
    }
    if (exs.length === 0) exs = [...pick(pool, "upper", 2), ...pick(pool, "lower", 2)];
    plan[dayNames[i]] = bump(exs);
  });
  return plan;
}

// ---------- График веса ----------

function WeightChart({ data }: { data: { d: string; w: number }[] }) {
  if (data.length < 2) return null;
  const ws = data.map((x) => x.w);
  const min = Math.min(...ws);
  const max = Math.max(...ws);
  const range = max - min || 1;
  const pts = data
    .map((x, i) => `${(i / (data.length - 1)) * 280 + 10},${110 - ((x.w - min) / range) * 90}`)
    .join(" ");
  return (
    <svg viewBox="0 0 300 120" style={{ width: "100%", height: 120 }}>
      <polyline points={pts} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {data.map((x, i) => {
        const cx = (i / (data.length - 1)) * 280 + 10;
        const cy = 110 - ((x.w - min) / range) * 90;
        return <circle key={i} cx={cx} cy={cy} r="3" fill="#10b981" />;
      })}
    </svg>
  );
}

// ---------- ИИ-тренер ----------

export type AiMsg = { role: "user" | "assistant"; text: string; image?: string };

export const AI_GREETING: AiMsg = {
  role: "assistant",
  text: "Привет! Я твой ИИ-тренер. Спроси про тренировку, питание или восстановление — отвечу с учётом твоих данных 🙂",
};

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

// голос: сведение к 16 кГц и кодирование в PCM для SpeechKit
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

// Плавное проявление текста: каждое слово — отдельный спан с анимацией.
// Работает и при стриминге: новые слова проявляются по мере прихода текста.
function FitMsgText({ text }: { text: string }) {
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((p, i) =>
        p === "" ? null : /^\s+$/.test(p) ? p : (
          <span key={i} className="nxfit-word">{p}</span>
        )
      )}
    </>
  );
}

// Стили анимаций фит-раздела: сообщения, слова, пульсация микрофона,
// плавное переключение вкладок. Рендерится один раз в корне Fitness.
const fitChatStyles = (
  <style>{`
    @keyframes nxfit-msg-in {
      from { opacity: 0; transform: translateY(8px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes nxfit-word-in {
      from { opacity: 0; filter: blur(3px); }
      to { opacity: 1; filter: blur(0); }
    }
    @keyframes nxfit-pulse {
      0%, 100% { opacity: 0.6; }
      50% { opacity: 1; }
    }
    @keyframes nxfit-tab-in {
      from { opacity: 0; transform: translateY(12px) scale(0.99); filter: blur(5px); }
      to { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
    }
    .nxfit-msg-in { animation: nxfit-msg-in 0.28s ease both; }
    .nxfit-word { display: inline-block; animation: nxfit-word-in 0.3s ease both; }
    .nxfit-tab-in { animation: nxfit-tab-in 0.32s ease both; }
  `}</style>
);

function TrainerChat({
  profile,
  msgs,
  setMsgs,
  speak,
  userName,
}: {
  profile: Profile;
  msgs: AiMsg[];
  setMsgs: (m: AiMsg[] | ((prev: AiMsg[]) => AiMsg[])) => void;
  speak: (text: string) => void;
  userName?: string;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);

  // имя для приветствия: проп от пользователя, затем имя из профиля, затем «Атлет»
  const firstName = (userName || profile.name || "Атлет").trim().split(/\s+/)[0];
  // есть ли в диалоге сообщение пользователя — если нет, показываем приветствие
  const hasUserMsg = msgs.some((m) => m.role === "user");

  useEffect(() => {
    const el = boxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy, listening]);

  const system =
    `Ты — ИИ-тренер приложения Nexus Fitness. Отвечай кратко (до 120 слов), тепло и на русском. ` +
    `Данные пользователя: ${profile.name}, ${profile.sex.toLowerCase()}, ${profile.age} лет, ` +
    `рост ${profile.height} см, вес ${profile.weight} кг, цель: ${profile.goal}, уровень: ${profile.level}, ` +
    `инвентарь: ${profile.equipment}, тренировок в неделю: ${profile.daysPerWeek}. ` +
    `Если просят план — учитывай инвентарь и уровень. Если прислали фото — учитывай его содержимое в ответе. ` +
    `При признаках боли или травмы советуй обратиться к врачу.`;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const base64 = await compressImage(file);
      setPendingImage(base64);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Не смог прочитать это фото… попробуй другое 🙂" }]);
    }
  }

  async function send(text?: string) {
    const t = (text ?? input).trim();
    const hasImage = !!pendingImage;
    if ((!t && !hasImage) || busy) return;
    const history: AiMsg[] = [
      ...msgs,
      { role: "user", text: t, image: pendingImage ?? undefined },
    ];
    setMsgs(history);
    setInput("");
    setPendingImage(null);
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system,
          messages: history.slice(-20).map((m) => ({
            role: m.role === "user" ? "user" : "assistant",
            content: m.text,
            image: m.image,
          })),
        }),
      });
      if (!res.ok || !res.body) throw new Error("no stream");
      setMsgs((m) => [...m, { role: "assistant", text: "" }]);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let full = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        full += dec.decode(value, { stream: true });
        setMsgs((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: "assistant", text: full };
          return copy;
        });
      }
      speak(full);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Связь с тренером пропала… попробуй ещё раз 🙂" }]);
    }
    setBusy(false);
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
        chunksRef.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      processorRef.current = processor;
      setListening(true);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Не могу добраться до микрофона — разреши доступ к нему в настройках 🙂" }]);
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

    setBusy(true);
    try {
      const res = await fetch("/api/speech", { method: "POST", body: pcm });
      const data = await res.json();
      if (data.text && data.text.trim()) {
        await send(data.text);
      } else {
        setMsgs((m) => [...m, { role: "assistant", text: "Не расслышал… попробуй ещё раз 🙂" }]);
      }
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Слух подводит — попробуй ещё раз 🙂" }]);
    }
    setBusy(false);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div ref={boxRef} style={{ overflowY: "auto", flex: 1, minHeight: 0, paddingBottom: 8 }}>
        {!hasUserMsg && (
          <div
            style={{
              minHeight: "60vh",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              textAlign: "center",
            }}
          >
            <h1
              className="bg-gradient-to-r from-emerald-300 to-emerald-500 bg-clip-text text-3xl font-bold text-transparent"
              style={{ margin: 0 }}
            >
              Привет, {firstName}!
            </h1>
            <p style={{ maxWidth: 280, margin: 0, fontSize: 14, color: "rgba(255,255,255,0.45)", lineHeight: 1.55 }}>
              Я твой ИИ-тренер. Спроси про тренировку, питание или восстановление — составим план 💪
            </p>
          </div>
        )}
        {msgs.map((m, i) => {
          // пока пользователь не написал — приветственное сообщение не рисуем
          if (!hasUserMsg && m.role === "assistant" && m.text === AI_GREETING.text) return null;
          const isLast = i === msgs.length - 1;
          const streaming = isLast && busy && m.role === "assistant";
          return (
            <div
              key={i}
              className="nxfit-msg-in"
              style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}
            >
              <div
                style={{
                  maxWidth: "85%",
                  fontSize: 14,
                  lineHeight: 1.5,
                  borderRadius: 14,
                  padding: m.role === "user" && !m.image ? "10px 14px" : "4px 2px",
                  margin: "4px 0",
                  border: m.role === "user" && !m.image ? "1px solid rgba(255,255,255,0.1)" : "none",
                  background: m.role === "user" && !m.image ? "rgba(255,255,255,0.06)" : "transparent",
                  color: m.role === "user" ? "#fff" : "rgba(255,255,255,0.85)",
                }}
              >
                {m.image && (
                  <img
                    src={`data:image/jpeg;base64,${m.image}`}
                    alt="Фото пользователя"
                    style={{ maxWidth: 220, maxHeight: 260, width: "auto", borderRadius: 12, marginBottom: 6, display: "block" }}
                  />
                )}
                {streaming && m.text ? <FitMsgText text={m.text} /> : m.text || null}
              </div>
            </div>
          );
        })}
        {listening && (
          <div style={{ padding: "8px 2px", display: "flex", alignItems: "center", gap: 12 }}>
            <VoiceWaves streamRef={streamRef} />
            <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 13 }}>
              Слушаю… нажми ещё раз, чтобы отправить
            </span>
          </div>
        )}
        {busy && (
          <div style={{ padding: "8px 2px" }}>
            <NexusThinking />
          </div>
        )}
      </div>

      {/* нижняя панель: превью фото + поле ввода, приклеена к низу */}
      <div
        style={{
          position: "sticky",
          bottom: 0,
          zIndex: 5,
          background: "#08080c",
          paddingTop: 8,
        }}
      >
        {/* превью фото перед отправкой */}
        {pendingImage && (
          <div style={{ marginBottom: 8, display: "flex" }}>
            <div style={{ position: "relative" }}>
              <img
                src={`data:image/jpeg;base64,${pendingImage}`}
                alt="Будет отправлено"
                style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, display: "block" }}
              />
              <button
                onClick={() => setPendingImage(null)}
                aria-label="Убрать фото"
                style={{
                  position: "absolute",
                  top: -6,
                  right: -6,
                  background: "#2f3138",
                  border: "none",
                  borderRadius: 999,
                  padding: 4,
                  color: "rgba(255,255,255,0.7)",
                  cursor: "pointer",
                  display: "flex",
                }}
              >
                <XIcon />
              </button>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            aria-label="Прикрепить фото"
            style={{
              background: "transparent",
              border: "none",
              color: pendingImage ? "#10b981" : "rgba(255,255,255,0.6)",
              cursor: "pointer",
              display: "flex",
              padding: 4,
              flexShrink: 0,
            }}
          >
            <ClipIcon />
          </button>
          <button
            onClick={toggleMic}
            aria-label="Голосовой ввод"
            style={{
              background: "transparent",
              border: "none",
              color: listening ? "#f87171" : "rgba(255,255,255,0.6)",
              cursor: "pointer",
              display: "flex",
              padding: 4,
              flexShrink: 0,
              animation: listening ? "nxfit-pulse 1.2s ease-in-out infinite" : "none",
            }}
          >
            <MicIcon />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder={listening ? "Слушаю тебя…" : pendingImage ? "Спроси тренера про фото…" : "Спроси тренера…"}
            style={{
              flex: 1,
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: 12,
              padding: "10px 14px",
              color: "#fff",
              fontSize: 15,
              outline: "none",
            }}
          />
          <button
            onClick={() => send()}
            aria-label="Отправить"
            style={{
              background: "#10b981",
              border: "none",
              borderRadius: 12,
              padding: "10px 14px",
              color: "#fff",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            <SendIconSmall />
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- Основной компонент ----------

const TABS: { id: FitTab; label: string; icon: () => React.ReactElement }[] = [
  { id: "ai", label: "ИИ-тренер", icon: RobotIcon },
  { id: "workouts", label: "Тренировки", icon: DumbbellIcon },
  { id: "nutrition", label: "Питание", icon: AppleIcon },
  { id: "progress", label: "Прогресс", icon: ChartIcon },
  { id: "profile", label: "Профиль", icon: UserIcon },
  { id: "help", label: "Помощь", icon: HelpIcon },
];

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "rgba(255,255,255,0.05)",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 10,
  padding: "10px 12px",
  color: "#fff",
  fontSize: 15,
  outline: "none",
};

const cardStyle: React.CSSProperties = {
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 14,
  padding: 16,
  background: "rgba(255,255,255,0.03)",
};

export default function Fitness({
  fitMsgs,
  setFitMsgs,
  speak,
  userName,
  onLogout,
}: {
  fitMsgs: AiMsg[];
  setFitMsgs: React.Dispatch<React.SetStateAction<AiMsg[]>>;
  speak: (text: string) => void;
  userName?: string;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<FitTab>("ai");
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [draft, setDraft] = useState<Profile>(DEFAULT_PROFILE);
  const [savedFlash, setSavedFlash] = useState(false);
  const [plan, setPlan] = useState<Record<string, Exercise[]>>({});
  const [done, setDone] = useState<Set<string>>(new Set());
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [newDate, setNewDate] = useState("");
  const [newWeight, setNewWeight] = useState("");

  // загрузка данных
  useEffect(() => {
    try {
      const rawP = localStorage.getItem("nexus_profile");
      if (rawP) {
        const p = { ...DEFAULT_PROFILE, ...JSON.parse(rawP) } as Profile;
        setProfile(p);
        setDraft(p);
      }
      const rawPlan = localStorage.getItem("nexus_plan");
      if (rawPlan) setPlan(JSON.parse(rawPlan));
      const rawDone = localStorage.getItem("nexus_fit_done");
      if (rawDone) setDone(new Set(JSON.parse(rawDone)));
    } catch {}
    setNewDate(new Date().toLocaleDateString("ru-RU"));
  }, []);

  function persistProfile(p: Profile) {
    setProfile(p);
    try {
      localStorage.setItem("nexus_profile", JSON.stringify(p));
    } catch {}
  }

  function savePlan(planNew: Record<string, Exercise[]>) {
    setPlan(planNew);
    try {
      localStorage.setItem("nexus_plan", JSON.stringify(planNew));
    } catch {}
  }

  function toggleDone(key: string) {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try {
        localStorage.setItem("nexus_fit_done", JSON.stringify([...next]));
      } catch {}
      return next;
    });
  }

  function addMeasurement() {
    const w = parseFloat(newWeight.replace(",", "."));
    if (!newDate.trim() || !w || w < 35 || w > 200) return;
    const p = { ...profile, weightHistory: [...profile.weightHistory, { d: newDate, w }] };
    persistProfile(p);
    setNewWeight("");
  }

  const n = nutrition(profile);
  const bmi = bmiValue(profile);

  const field = (label: string, node: React.ReactNode) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 13, color: "#8a8b92", marginBottom: 6 }}>{label}</div>
      {node}
    </div>
  );

  const selectRow = (options: string[], value: string, onPick: (v: string) => void) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onPick(o)}
          style={{
            background: o === value ? "rgba(16,185,129,0.15)" : "transparent",
            border: "1px solid " + (o === value ? "#10b981" : "#3a3b42"),
            color: o === value ? "#fff" : "#c9cad0",
            borderRadius: 10,
            padding: "8px 12px",
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          {o}
        </button>
      ))}
    </div>
  );

  return (
    <div className="nx-fade flex-1 overflow-y-auto pb-2">
      {fitChatStyles}

      {/* заголовок */}
      <div className="text-[22px] font-bold">N Фит</div>
      <div className="mb-4 text-sm text-white/45">
        Твой фитнес-раздел — всё, что было в приложении, теперь здесь
      </div>

      {/* подвкладки */}
      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 6, marginBottom: 8 }}>
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                whiteSpace: "nowrap",
                transition: "all 0.25s ease",
                background: active ? "#2c2d33" : "transparent",
                border: "1px solid " + (active ? "#10b981" : "#3a3b42"),
                color: active ? "#fff" : "#c9cad0",
                borderRadius: 10,
                padding: "9px 14px",
                fontSize: 14,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <Icon />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* содержимое вкладок: ключ tab перезапускает анимацию при переключении */}
      <div key={tab} className="nxfit-tab-in">

      {/* ----- ИИ-тренер ----- */}
      {tab === "ai" && (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: "55vh" }}>
          <TrainerChat profile={profile} msgs={fitMsgs} setMsgs={setFitMsgs} speak={speak} userName={userName} />
        </div>
      )}

      {/* ----- Тренировки ----- */}
      {tab === "workouts" && (
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
            План недели: {profile.goal.toLowerCase()}, {profile.level.toLowerCase()}
          </div>
          <div style={{ fontSize: 13, color: "#8a8b92", marginBottom: 12 }}>
            {profile.daysPerWeek} тренировки в неделю · инвентарь: {profile.equipment.toLowerCase()}
          </div>
          <button
            onClick={() => savePlan(generatePlan(profile))}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "#2c2d33",
              border: "1px solid #3a3b42",
              color: "#e8e8ea",
              borderRadius: 10,
              padding: "10px 14px",
              fontSize: 14,
              cursor: "pointer",
              marginBottom: 14,
            }}
          >
            <RebuildIcon />
            Пересобрать план
          </button>

          {Object.keys(plan).length === 0 && (
            <div style={cardStyle}>
              <div style={{ color: "#c9cad0", fontSize: 14, marginBottom: 10 }}>
                План ещё не собран — нажми «Пересобрать план» или сохрани профиль, и он появится
              </div>
            </div>
          )}

          {Object.entries(plan).map(([day, exs]) => {
            const doneCount = exs.filter((e) => done.has(day + e.name)).length;
            const open = openDay === day;
            return (
              <div key={day} style={{ ...cardStyle, marginBottom: 10, padding: 0, overflow: "hidden" }}>
                <div
                  onClick={() => setOpenDay(open ? null : day)}
                  style={{ padding: "12px 16px", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}
                >
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{day}</span>
                  <span style={{ fontSize: 13, color: "#8a8b92" }}>
                    {doneCount} из {exs.length}
                  </span>
                </div>
                {open && (
                  <div style={{ padding: "0 16px 14px" }}>
                    {exs.map((e) => {
                      const key = day + e.name;
                      const checked = done.has(key);
                      return (
                        <label
                          key={key}
                          onClick={() => toggleDone(key)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "9px 10px",
                            borderRadius: 10,
                            marginBottom: 4,
                            cursor: "pointer",
                            border: "1px solid " + (checked ? "#10b981" : "rgba(255,255,255,0.08)"),
                            background: checked ? "rgba(16,185,129,0.08)" : "transparent",
                          }}
                        >
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 6,
                              border: "1.5px solid " + (checked ? "#10b981" : "#5a5b63"),
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: checked ? "#10b981" : "transparent",
                              flexShrink: 0,
                            }}
                          >
                            <CheckIconSmall />
                          </span>
                          <span style={{ fontSize: 14, color: "#e8e8ea" }}>
                            <b>{e.name}</b> — {e.sets} подхода × {e.reps}, отдых {e.rest} с
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ----- Питание ----- */}
      {tab === "nutrition" && (
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>
            Цель: {n.kcal} ккал в день
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
            {[
              ["Калории", n.kcal + " ккал"],
              ["Белки", n.protein + " г"],
              ["Жиры", n.fat + " г"],
              ["Углеводы", n.carbs + " г"],
              ["Вода", "~" + n.water + " мл"],
              ["Базовый обмен", n.bmr + " ккал"],
            ].map(([k, v]) => (
              <div key={k} style={cardStyle}>
                <div style={{ fontSize: 12, color: "#8a8b92" }}>{k}</div>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{v}</div>
              </div>
            ))}
          </div>
          <div style={{ ...cardStyle, marginBottom: 12 }}>
            <div style={{ fontSize: 14, color: "#c9cad0", lineHeight: 1.6 }}>
              Как это устроено: базовый обмен — {n.bmr} ккал, с учётом {profile.daysPerWeek} тренировок
              в неделю расход — {n.tdee} ккал. Цель «{profile.goal}»{" "}
              {profile.goal === "Похудеть"
                ? "— дефицит 20%"
                : profile.goal === "Набрать мышечную массу"
                  ? "— профицит 15%"
                  : "— поддержание"}
              .
            </div>
          </div>
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>Примерное меню на день</div>
          {[
            ["Завтрак", "Овсянка на молоке с бананом и горстью орехов, чай или кофе без сахара"],
            ["Перекус", "Творог 5% с ягодами или йогурт без добавок"],
            ["Обед", "Курица или рыба + гарнир из гречки/риса + овощной салат с ложкой масла"],
            ["Перекус 2", "Яблоко и горсть миндаля"],
            ["Ужин", "Яйца или творог + овощи на пару; за 2 часа до сна — кефир"],
          ].map(([meal, dish]) => (
            <div key={meal} style={{ fontSize: 14, color: "#c9cad0", marginBottom: 6 }}>
              <b style={{ color: "#fff" }}>{meal}:</b> {dish}
            </div>
          ))}
          <div style={{ fontSize: 12, color: "#6d6e75", marginTop: 10 }}>
            Питание — это привычки, а не диеты: начни с одного изменения (например, белок в каждый
            приём пищи) и держи его две недели.
          </div>
        </div>
      )}

      {/* ----- Прогресс ----- */}
      {tab === "progress" && (
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Динамика веса</div>
          {profile.weightHistory.length >= 2 ? (
            <>
              <div style={cardStyle}>
                <WeightChart data={profile.weightHistory} />
              </div>
              {(() => {
                const first = profile.weightHistory[0].w;
                const last = profile.weightHistory[profile.weightHistory.length - 1].w;
                const diff = last - first;
                return (
                  <div style={{ ...cardStyle, marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 14, color: "#8a8b92" }}>Изменение</span>
                    <span style={{ fontSize: 18, fontWeight: 700 }}>
                      {diff > 0 ? "+" : ""}
                      {diff.toFixed(1)} кг
                    </span>
                  </div>
                );
              })()}
            </>
          ) : (
            <div style={{ ...cardStyle, marginBottom: 12, color: "#c9cad0", fontSize: 14 }}>
              Пока нет замеров — добавь первый ниже
            </div>
          )}

          <div style={{ ...cardStyle, marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
              <input
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                placeholder="дд.мм.гггг"
                style={{ ...inputStyle, flex: 2 }}
              />
              <input
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                placeholder="Вес, кг"
                inputMode="decimal"
                style={{ ...inputStyle, flex: 1 }}
              />
            </div>
            <button
              onClick={addMeasurement}
              style={{
                width: "100%",
                background: "#10b981",
                border: "none",
                borderRadius: 10,
                padding: "11px 0",
                color: "#fff",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Записать замер
            </button>
          </div>

          <div style={{ ...cardStyle, marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 12, color: "#8a8b92" }}>ИМТ</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{bmi.toFixed(1)}</div>
            </div>
            <div style={{ fontSize: 13, color: "#10b981" }}>{bmiCategory(bmi)}</div>
          </div>
        </div>
      )}

      {/* ----- Профиль ----- */}
      {tab === "profile" && (
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Ваш профиль</div>
          {field("Имя", (
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={inputStyle} />
          ))}
          {field("Пол", selectRow(SEXES, draft.sex, (v) => setDraft({ ...draft, sex: v as Profile["sex"] })))}
          {field("Возраст: " + draft.age, (
            <input type="range" min={14} max={90} value={draft.age} onChange={(e) => setDraft({ ...draft, age: parseInt(e.target.value) })} style={{ width: "100%", accentColor: "#10b981" }} />
          ))}
          {field("Рост: " + draft.height + " см", (
            <input type="range" min={130} max={220} value={draft.height} onChange={(e) => setDraft({ ...draft, height: parseInt(e.target.value) })} style={{ width: "100%", accentColor: "#10b981" }} />
          ))}
          {field("Вес: " + draft.weight + " кг", (
            <input type="range" min={35} max={200} step={0.5} value={draft.weight} onChange={(e) => setDraft({ ...draft, weight: parseFloat(e.target.value) })} style={{ width: "100%", accentColor: "#10b981" }} />
          ))}
          {field("Цель", selectRow(GOALS, draft.goal, (v) => setDraft({ ...draft, goal: v })))}
          {field("Уровень", selectRow(LEVELS, draft.level, (v) => setDraft({ ...draft, level: v })))}
          {field("Тренировок в неделю", selectRow(["2", "3", "4", "5"], String(draft.daysPerWeek), (v) => setDraft({ ...draft, daysPerWeek: parseInt(v) })))}
          {field("Инвентарь", selectRow(EQUIPMENT, draft.equipment, (v) => setDraft({ ...draft, equipment: v })))}

          <button
            onClick={() => {
              persistProfile(draft);
              savePlan(generatePlan(draft));
              setSavedFlash(true);
              setTimeout(() => setSavedFlash(false), 2000);
            }}
            style={{
              width: "100%",
              background: "#10b981",
              border: "none",
              borderRadius: 10,
              padding: "12px 0",
              color: "#fff",
              fontSize: 15,
              fontWeight: 600,
              cursor: "pointer",
              marginTop: 4,
            }}
          >
            {savedFlash ? "Профиль сохранён, план обновлён" : "Сохранить профиль"}
          </button>

          <div style={{ ...cardStyle, marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 12, color: "#8a8b92" }}>ИМТ</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{bmiValue(draft).toFixed(1)}</div>
            </div>
            <div style={{ fontSize: 13, color: "#10b981" }}>{bmiCategory(bmiValue(draft))}</div>
          </div>

          <button
            onClick={onLogout}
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
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              marginTop: 12,
            }}
          >
            <ExitIcon />
            Выйти из аккаунта 123
          </button>

          <DeleteAccountButton />
        </div>
      )}

      {/* ----- Помощь ----- */}
      {tab === "help" && (
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Твой навигатор по N Фиту</div>
          <div style={{ fontSize: 13, color: "#8a8b92", marginBottom: 14 }}>
            Коротко и по делу: что умеет каждая вкладка
          </div>

          {[
            ["ИИ-тренер", "Твой персональный тренер. Пиши, говори голосом (микрофон слева) или присылай фото — разберёт. Ответы тренер озвучивает, если голос включён в настройках. Учитывает твою цель, уровень и инвентарь."],
            ["Тренировки", "Готовый недельный план под твои параметры. Отмечай выполненные упражнения — прогресс сохраняется. Кнопка «Пересобрать план» даст новый вариант."],
            ["Питание", "Суточная норма калорий и макронутриентов (белки, жиры, углеводы), норма воды и примерное меню на день."],
            ["Прогресс", "График динамики веса и ИМТ. Добавь замер: дата + вес → «Записать замер». Чем чаще фиксируешь — тем точнее картина."],
            ["Профиль", "Здесь меняются параметры: рост, вес, цель, уровень, инвентарь. После изменений нажми «Сохранить профиль» — план пересчитается."],
          ].map(([title, text]) => (
            <div key={title} style={{ ...cardStyle, marginBottom: 10 }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{title}</div>
              <div style={{ fontSize: 14, color: "#c9cad0", lineHeight: 1.55 }}>{text}</div>
            </div>
          ))}
        </div>
      )}

      </div>
    </div>
  );
}
