"use client";

import { useEffect, useRef } from "react";

// Анимация звуковых волн: полоски «дышат» в зависимости от громкости микрофона.
// Монтируется на время записи и снимается вместе с ней.
function VoiceWaves({ streamRef }: { streamRef: React.RefObject<MediaStream | null> }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const BARS = 22;

  useEffect(() => {
    let ctx: AudioContext | null = null;
    let raf = 0;

    try {
      const stream = streamRef.current;
      if (!stream) return;
      ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const smooth = new Array<number>(BARS).fill(0);

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const el = boxRef.current;
        if (!el || !analyser) return;
        analyser.getByteFrequencyData(data);
        for (let i = 0; i < BARS; i++) {
          // зеркалим спектр вокруг центра: серединка живая, края спокойнее
          const half = BARS / 2;
          const mi = i < half ? half - 1 - i : i - half;
          const bin = Math.floor((mi * data.length) / half);
          const v = data[Math.min(bin, data.length - 1)] / 255;
          smooth[i] = smooth[i] * 0.65 + v * 0.35;
          const child = el.children[i] as HTMLElement | undefined;
          if (child) {
            child.style.height = 4 + smooth[i] * 26 + "px";
            child.style.opacity = String(0.45 + smooth[i] * 0.55);
          }
        }
      };
      tick();
    } catch {}

    return () => {
      if (raf) cancelAnimationFrame(raf);
      try { ctx?.close(); } catch {}
    };
  }, [streamRef]);

  return (
    <div ref={boxRef} style={{ display: "flex", alignItems: "center", gap: 3, height: 34, flexShrink: 0 }}>
      {Array.from({ length: BARS }).map((_, i) => (
        <span
          key={i}
          style={{
            width: 3,
            height: 4,
            borderRadius: 2,
            background: "linear-gradient(180deg, #34d399, #10b981)",
            transition: "height 0.08s linear",
            display: "block",
          }}
        />
      ))}
    </div>
  );
}

export default VoiceWaves;
