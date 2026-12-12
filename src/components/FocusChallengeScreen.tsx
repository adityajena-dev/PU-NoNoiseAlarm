import React, { useEffect, useMemo, useState } from 'react';
import { Vibrate } from 'lucide-react';

interface FocusChallengeScreenProps {
  onComplete: () => void;
}

interface OrbitalNode {
  num: number;
  x: number; // percentage 18..82
  y: number; // percentage 18..82
}

function generateNodes(): OrbitalNode[] {
  // 4 distinct quadrants with slight random jitter so each wake-up is fresh
  const quadrants = [
    { minX: 18, maxX: 38, minY: 18, maxY: 38 },
    { minX: 62, maxX: 82, minY: 18, maxY: 38 },
    { minX: 18, maxX: 38, minY: 62, maxY: 82 },
    { minX: 62, maxX: 82, minY: 62, maxY: 82 },
  ];

  // Fisher-Yates shuffle of quadrants
  for (let i = quadrants.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [quadrants[i], quadrants[j]] = [quadrants[j], quadrants[i]];
  }

  return quadrants.map((q, idx) => ({
    num: idx + 1,
    x: q.minX + Math.random() * (q.maxX - q.minX),
    y: q.minY + Math.random() * (q.maxY - q.minY),
  }));
}

export const FocusChallengeScreen: React.FC<FocusChallengeScreenProps> = ({
  onComplete,
}) => {
  const nodes = useMemo(() => generateNodes(), []);
  const [nextExpected, setNextExpected] = useState(1);
  const [errorNode, setErrorNode] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleTap = (num: number) => {
    if (num === nextExpected) {
      if (num === 4) {
        onComplete();
      } else {
        setNextExpected(num + 1);
      }
    } else if (num > nextExpected) {
      setErrorNode(num);
      window.setTimeout(() => setErrorNode(null), 350);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#0F172A] text-[#F8FAFC] flex flex-col justify-between px-6 py-12 max-w-md mx-auto">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-800/80 border border-slate-700/60 text-xs text-slate-300">
          <Vibrate className="w-3.5 h-3.5 text-[#6366F1]" />
          <span>Dimmed to 35% · Vibration active</span>
        </div>
        <h2 className="text-xl font-medium pt-2">Quick Focus Check</h2>
        <p className="text-sm text-slate-400">
          Tap the 4 glowing orbital nodes in numbered order ({nextExpected} of 4)
        </p>
      </div>

      {/* Orbital Field */}
      <div className="relative w-full aspect-square max-w-[340px] mx-auto my-4 rounded-full border border-slate-800/80 bg-slate-900/50">
        {/* Subtle orbital guide rings */}
        <div className="absolute inset-8 rounded-full border border-slate-800/60 pointer-events-none" />
        <div className="absolute inset-20 rounded-full border border-slate-800/40 pointer-events-none" />

        {nodes.map((node) => {
          const isDone = node.num < nextExpected;
          const isCurrent = node.num === nextExpected;
          const isError = errorNode === node.num;

          return (
            <button
              key={node.num}
              type="button"
              onClick={() => handleTap(node.num)}
              style={{
                left: `${node.x}%`,
                top: `${node.y}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute w-16 h-16 rounded-full flex items-center justify-center text-xl font-semibold transition-all duration-200 ${
                isDone
                  ? 'bg-emerald-500/20 border-2 border-emerald-400/60 text-emerald-300 scale-90 opacity-60'
                  : isError
                  ? 'bg-rose-500/25 border-2 border-rose-400 text-rose-200 scale-95'
                  : isCurrent
                  ? 'bg-[#6366F1] border-2 border-indigo-300 text-white shadow-[0_0_24px_rgba(99,102,241,0.6)] scale-105'
                  : 'bg-slate-800/90 border-2 border-slate-600 text-slate-200 hover:border-slate-500'
              }`}
            >
              {node.num}
            </button>
          );
        })}
      </div>

      {/* Footer timer */}
      <div className="text-center text-xs text-slate-500 tabular-nums">
        Focus elapsed: {elapsedSec}s · Complete to soften vibration
      </div>
    </div>
  );
};
