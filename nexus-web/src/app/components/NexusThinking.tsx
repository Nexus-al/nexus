"use client";

export default function NexusThinking() {
  return (
    <>
      <style>{`
        .nx-think { display: inline-flex; align-items: center; gap: 8px; }
        .nx-n {
          width: 26px; height: 26px;
          transform-origin: center;
          animation: nx-pulse 1.6s ease-in-out infinite;
        }
        .nx-n path {
          fill: none;
          stroke: url(#nx-g);
          stroke-width: 10;
          stroke-linecap: round;
          stroke-linejoin: round;
          stroke-dasharray: 210;
          filter: drop-shadow(0 0 5px rgba(34, 197, 94, 0.8));
          animation: nx-draw 1.6s ease-in-out infinite;
        }
        @keyframes nx-draw {
          0%   { stroke-dashoffset: 210; }
          45%  { stroke-dashoffset: 0; }
          55%  { stroke-dashoffset: 0; }
          100% { stroke-dashoffset: -210; }
        }
        @keyframes nx-pulse {
          0%, 100% { transform: scale(1); }
          50%      { transform: scale(1.18); }
        }
        .nx-dots { display: inline-flex; gap: 3px; }
        .nx-dots i {
          width: 5px; height: 5px;
          border-radius: 50%;
          background: #22c55e;
          opacity: 0.35;
          animation: nx-blink 1.2s infinite;
        }
        .nx-dots i:nth-child(2) { animation-delay: 0.2s; }
        .nx-dots i:nth-child(3) { animation-delay: 0.4s; }
        @keyframes nx-blink {
          0%, 100% { opacity: 0.25; }
          40%      { opacity: 1; }
        }
      `}</style>
      <span className="nx-think" aria-label="Nexus думает">
        <svg className="nx-n" viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <linearGradient id="nx-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#4ade80" />
            </linearGradient>
          </defs>
          <path d="M22 82 L22 18 L78 82 L78 18" />
        </svg>
        <span className="nx-dots"><i /><i /><i /></span>
      </span>
    </>
  );
}
