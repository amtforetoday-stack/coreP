import { cn } from "@/lib/utils";
import * as React from "react";

export function Card({
  className,
  interactive,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "ft-card p-5 md:p-6",
        interactive && "ft-card-interactive cursor-pointer",
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-base font-medium tracking-tight", className)} {...props} />;
}

export function CardSubtle({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-xs text-muted", className)} {...props} />;
}

export type BadgeTone = "default" | "success" | "warning" | "danger" | "brand" | "muted";

export function Badge({
  tone = "default",
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  const styles: Record<BadgeTone, string> = {
    default: "bg-surface-muted text-foreground border border-border",
    muted: "bg-surface-muted text-muted border border-border",
    success: "bg-emerald-50 text-emerald-700 border border-emerald-100",
    warning: "bg-amber-50 text-amber-800 border border-amber-100",
    danger: "bg-rose-50 text-rose-700 border border-rose-100",
    brand: "bg-[rgba(254,109,0,0.08)] text-[#c85200] border border-[rgba(254,109,0,0.18)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        styles[tone],
        className
      )}
      {...props}
    />
  );
}

export function StatTile({
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const toneRing: Record<BadgeTone, string> = {
    default: "",
    muted: "",
    success: "ring-1 ring-emerald-100",
    warning: "ring-1 ring-amber-100",
    danger: "ring-1 ring-rose-100",
    brand: "ring-1 ring-[rgba(254,109,0,0.2)]",
  };
  const toneDot: Record<BadgeTone, string> = {
    default: "",
    muted: "bg-gray-300",
    success: "bg-emerald-500",
    warning: "bg-amber-500",
    danger: "bg-rose-500",
    brand: "bg-[#fe6d00]",
  };
  const toneBg: Record<BadgeTone, string> = {
    default: "",
    muted: "",
    success: "bg-gradient-to-br from-white to-emerald-50/60",
    warning: "bg-gradient-to-br from-white to-amber-50/60",
    danger: "bg-gradient-to-br from-white to-rose-50/60",
    brand: "bg-gradient-to-br from-white to-orange-50/60",
  };

  return (
    <div className={cn("ft-card ft-stat-tile p-4 md:p-5", toneRing[tone], toneBg[tone], className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
        {tone !== "default" && tone !== "muted" && (
          <span
            aria-hidden
            className={cn("mt-1 h-2 w-2 shrink-0 rounded-full pulse-dot", toneDot[tone])}
          />
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground animate-in">{value}</div>
      {hint && <p className="mt-1.5 text-xs text-muted-soft">{hint}</p>}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  action,
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-4", className)}>
      <div>
        {eyebrow && (
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-ft-mid">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-1 text-xl md:text-2xl font-medium tracking-tight">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "ft-focus w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm shadow-[inset_0_0_0_1px_rgba(0,0,0,0)] placeholder:text-muted-soft",
        "hover:border-border-strong transition-colors",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "ft-focus w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm placeholder:text-muted-soft resize-y",
        "hover:border-border-strong transition-colors",
        className
      )}
      rows={4}
      {...props}
    />
  );
}

export function Label({
  className,
  children,
  hint,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement> & { hint?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)} {...props}>
      <span className="text-sm font-medium text-foreground">{children}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Button({
  className,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline";
}) {
  const styles = {
    primary:
      "ft-gradient text-white shadow-[0_6px_20px_-8px_rgba(255,88,45,0.6)] hover:opacity-95",
    ghost: "bg-transparent text-foreground hover:bg-surface-muted",
    outline:
      "border border-border bg-white text-foreground hover:border-border-strong",
  }[variant];
  return (
    <button
      className={cn(
        "ft-focus inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-all",
        styles,
        className
      )}
      {...props}
    />
  );
}
