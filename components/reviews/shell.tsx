import Link from "next/link";
import { ArrowLeft, CalendarClock } from "lucide-react";
import { PHASE_LABEL_TH, type ReviewCyclePhase } from "@/lib/review-constants";

type CycleChip = {
  name: string;
  phase: ReviewCyclePhase | null;
  start_date: string;
  end_date: string;
  probation_cutoff_date?: string | null;
};

/** Page frame for every Performance 360 page. */
export function ReviewShell({
  title,
  subtitle,
  back,
  cycle,
  wide,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  back?: { href: string; label: string };
  cycle?: CycleChip | null;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`mx-auto w-full space-y-6 ${wide ? "max-w-4xl" : "max-w-3xl"}`}>
      <header>
        {back && (
          <Link href={back.href} className="mb-3 inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-foreground">
            <ArrowLeft size={14} />
            {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>}
        {cycle && (
          <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs">
            <CalendarClock size={13} className="text-primary" />
            <strong>{cycle.name}</strong>
            {cycle.phase && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">{PHASE_LABEL_TH[cycle.phase]}</span>
            )}
            <span className="text-text-secondary">
              · {cycle.start_date} → {cycle.end_date}
            </span>
            {cycle.probation_cutoff_date && <span className="text-text-secondary">· ผ่านทดลองงานภายใน {cycle.probation_cutoff_date}</span>}
          </div>
        )}
      </header>
      {children}
    </div>
  );
}

export function EmptyCard({ icon, title, message }: { icon?: React.ReactNode; title?: string; message: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-surface p-10 text-center">
      {icon && <div className="mb-2 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">{icon}</div>}
      {title && <h2 className="text-lg font-bold">{title}</h2>}
      <div className="mx-auto max-w-md text-sm text-text-secondary">{message}</div>
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background">
      <span className="text-xs font-bold text-text-secondary">{(name[0] ?? "?").toUpperCase()}</span>
    </div>
  );
}
