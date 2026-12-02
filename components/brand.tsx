import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * ForeToday primary logo — uses the actual brand asset extracted from the
 * 2024 Brand Identity Guideline. Charcoal text on light backgrounds.
 */
export function ForeTodayLogo({
  className,
  width = 160,
  variant = "color",
  priority = false,
}: {
  className?: string;
  width?: number;
  variant?: "color" | "white";
  priority?: boolean;
}) {
  const src = variant === "white" ? "/brand/logo-nav-white.png" : "/brand/logo-nav.png";
  // Source aspect is 1000:500 = 2:1
  const height = Math.round(width / 2);
  return (
    <Image
      src={src}
      alt="ForeToday"
      width={width}
      height={height}
      priority={priority}
      className={cn("select-none", className)}
    />
  );
}

/**
 * Full-size primary logo for hero placements (covers, investor decks, etc.)
 */
export function ForeTodayFullLogo({
  className,
  width = 320,
  variant = "color",
}: {
  className?: string;
  width?: number;
  variant?: "color" | "white";
}) {
  const src = variant === "white" ? "/brand/logo-primary-white.png" : "/brand/logo-primary.png";
  // Source is 1500:1100 ≈ 15:11
  const height = Math.round((width * 11) / 15);
  return (
    <Image
      src={src}
      alt="ForeToday — A Better Tomorrow Starts Today"
      width={width}
      height={height}
      className={cn("select-none", className)}
    />
  );
}

/**
 * Graphic element — the angular "rising performance" pennant used as a
 * corner-bleed accent on hero sections. Rendered via SVG so we can tint
 * and position it freely.
 */
export function BrandMotif({
  className,
  tone = "gradient",
  corner = "tr",
  size = 220,
  opacity = 1,
}: {
  className?: string;
  tone?: "gradient" | "white" | "charcoal";
  corner?: "tr" | "bl" | "tl" | "br";
  size?: number;
  opacity?: number;
}) {
  const pos = {
    tr: { top: 0, right: 0, transform: "translate(25%, -25%)" },
    br: { bottom: 0, right: 0, transform: "translate(25%, 25%) rotate(90deg)" },
    bl: { bottom: 0, left: 0, transform: "translate(-25%, 25%) rotate(180deg)" },
    tl: { top: 0, left: 0, transform: "translate(-25%, -25%) rotate(270deg)" },
  }[corner];

  const gradId = `brand-motif-${corner}`;
  const fill =
    tone === "white"
      ? "#ffffff"
      : tone === "charcoal"
      ? "#2d2b2b"
      : `url(#${gradId})`;

  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute", className)}
      style={{ width: size, height: size, opacity, ...pos }}
    >
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <defs>
          <linearGradient id={gradId} x1="5%" y1="100%" x2="95%" y2="0%">
            <stop offset="0%" stopColor="#ff582d" />
            <stop offset="50%" stopColor="#fe6d00" />
            <stop offset="100%" stopColor="#ffab24" />
          </linearGradient>
        </defs>
        {/* Upper flag (large, toward corner) */}
        <path d="M 22,0 L 100,0 L 100,70 L 50,50 Z" fill={fill} />
        {/* Lower counter-triangle */}
        <path d="M 50,50 L 8,78 L 8,100 L 62,100 Z" fill={fill} />
      </svg>
    </div>
  );
}
