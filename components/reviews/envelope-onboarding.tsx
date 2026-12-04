"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ChevronRight, Users, Shield, Clock, Star } from "lucide-react";

type Phase = "envelope" | "open" | "rules" | "done";

const RULES = [
  {
    icon: <Users size={16} className="text-primary" />,
    title: "เลือก 5 คนที่คุณทำงานด้วย",
    desc: "สูงสุด 3 คนจากทีมเดียวกัน และอีก 2 คนจากทีมอื่น",
  },
  {
    icon: <Shield size={16} className="text-primary" />,
    title: "ผลประเมินเป็นความลับ",
    desc: "คะแนนและ comment ถูกรวม — ไม่มีใครรู้ว่าใครให้คะแนนอะไร",
  },
  {
    icon: <Star size={16} className="text-primary" />,
    title: "คะแนน 1, 4, 5 ต้องมี comment",
    desc: "เหนือหรือต่ำกว่าความคาดหวังต้องอธิบายเหตุผล ไม่งั้นระบบคิด 3",
  },
  {
    icon: <Clock size={16} className="text-primary" />,
    title: "ประเมินด้วยความซื่อสัตย์",
    desc: "ผลประเมินนำไปใช้พัฒนาบุคคลและประกอบการพิจารณาตำแหน่ง",
  },
];

export function EnvelopeOnboarding({
  cycleId,
  cycleName,
  children,
}: {
  cycleId: string;
  cycleName: string;
  children: React.ReactNode;
}) {
  const storageKey = `rules_seen_${cycleId}`;
  const [phase, setPhase] = useState<Phase>("done"); // start done until hydrated
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const seen = localStorage.getItem(storageKey);
    if (!seen) {
      setPhase("envelope");
      // auto-open envelope after 600ms
      const t1 = setTimeout(() => setPhase("open"), 600);
      const t2 = setTimeout(() => setPhase("rules"), 1500);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
  }, [storageKey]);

  function accept() {
    localStorage.setItem(storageKey, "1");
    setPhase("done");
  }

  if (!mounted || phase === "done") {
    return <>{children}</>;
  }

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">

        {/* Envelope stage */}
        {(phase === "envelope" || phase === "open") && (
          <div className="flex flex-col items-center gap-4 select-none">
            {/* Envelope SVG */}
            <div
              className="relative transition-all duration-700"
              style={{ width: 160, height: 120 }}
            >
              {/* Body */}
              <svg viewBox="0 0 160 120" className="absolute inset-0 w-full h-full">
                {/* envelope body */}
                <rect x="4" y="40" width="152" height="76" rx="6" fill="white" stroke="#e2e2e2" strokeWidth="1.5" />
                {/* bottom-left fold */}
                <path d="M4 46 L80 90 L156 46" fill="none" stroke="#e2e2e2" strokeWidth="1.5" />
                {/* flap */}
                <path
                  d="M4 42 L80 4 L156 42"
                  fill="white"
                  stroke="#e2e2e2"
                  strokeWidth="1.5"
                  style={{
                    transformOrigin: "80px 42px",
                    transform: phase === "open" ? "rotateX(180deg)" : "rotateX(0deg)",
                    transition: "transform 0.8s ease",
                  }}
                />
                {/* FT logo circle on envelope */}
                <circle cx="80" cy="78" r="14" fill="#ff582d" opacity="0.15" />
                <text x="80" y="83" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#ff582d">FT</text>
              </svg>
            </div>
            <p className="text-white text-sm font-medium animate-pulse">
              {phase === "envelope" ? "คุณมีจดหมาย..." : "เปิดจดหมาย..."}
            </p>
          </div>
        )}

        {/* Rules modal */}
        {phase === "rules" && (
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md mx-4 overflow-hidden"
            style={{ animation: "slideUp 0.5s ease" }}
          >
            {/* Header gradient */}
            <div className="jr-gradient px-6 pt-6 pb-8 text-white">
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center mb-3">
                <span className="text-lg">📋</span>
              </div>
              <h2 className="text-xl font-bold leading-tight">
                กฎการประเมิน 360°
              </h2>
              <p className="text-white/80 text-sm mt-1">{cycleName}</p>
            </div>

            {/* Rules list */}
            <div className="px-6 py-5 space-y-4">
              {RULES.map((r, i) => (
                <div key={i} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                    {r.icon}
                  </div>
                  <div>
                    <p className="text-sm font-bold">{r.title}</p>
                    <p className="text-xs text-gray-500 leading-relaxed mt-0.5">{r.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Accept button */}
            <div className="px-6 pb-6">
              <button
                type="button"
                onClick={accept}
                className="w-full flex items-center justify-center gap-2 py-3 jr-gradient text-white font-bold rounded-2xl text-sm hover:opacity-90 transition-opacity"
              >
                <CheckCircle2 size={16} />
                เข้าใจแล้ว ไปเลือก peer
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slide-up keyframe */}
      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(32px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </>
  );
}
