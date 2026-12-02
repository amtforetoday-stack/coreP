import { cn } from "@/lib/utils";

type Variant = "color" | "white" | "dark";
type Size = "sm" | "md" | "lg" | "xl";

const SIZES: Record<Size, { icon: number; text: number; gap: number }> = {
  sm: { icon: 20, text: 14, gap: 6 },
  md: { icon: 28, text: 18, gap: 8 },
  lg: { icon: 36, text: 24, gap: 10 },
  xl: { icon: 48, text: 32, gap: 14 },
};

export function JetrayMark({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const id = `jm-${size}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#ff582d" />
          <stop offset="50%" stopColor="#fe6d00" />
          <stop offset="100%" stopColor="#ffab24" />
        </linearGradient>
      </defs>
      {/* Ascending bars — performance rising */}
      <rect x="2"  y="22" width="7" height="8" rx="2" fill={`url(#${id})`} opacity="0.45" />
      <rect x="12" y="14" width="7" height="16" rx="2" fill={`url(#${id})`} opacity="0.72" />
      <rect x="22" y="4"  width="7" height="26" rx="2" fill={`url(#${id})`} />
      {/* Upward arrow overlay */}
      <path
        d="M5 18 L16 8 L27 18"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.9"
      />
    </svg>
  );
}

export function JetrayLogo({
  size = "md",
  variant = "color",
  className,
}: {
  size?: Size;
  variant?: Variant;
  className?: string;
}) {
  const s = SIZES[size];
  const textColor =
    variant === "white"
      ? "#ffffff"
      : variant === "dark"
      ? "#0f172a"
      : "#0f172a";
  const accentColor =
    variant === "white" ? "rgba(255,255,255,0.75)" : "#fe6d00";

  return (
    <div
      className={cn("flex items-center select-none", className)}
      style={{ gap: s.gap }}
    >
      <JetrayMark size={s.icon} />
      <span
        style={{
          fontSize: s.text,
          fontWeight: 700,
          letterSpacing: "-0.03em",
          lineHeight: 1,
          color: textColor,
        }}
      >
        jet
        <span style={{ color: accentColor, fontWeight: 400 }}>ray</span>
      </span>
    </div>
  );
}
