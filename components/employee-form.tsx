"use client";

import { useState } from "react";
import Link from "next/link";
import { TEAMS } from "@/lib/teams";
import { TOPICS, defaultTopicsForTeam } from "@/lib/kpi";
import type { Employee } from "@/lib/db";
import { Button, Input, Label } from "@/components/ui";
import { Save, User, Mail, UsersRound, Crown, Target } from "lucide-react";

export function EmployeeForm({
  employees,
  initial,
  action,
}: {
  employees: Employee[];
  initial?: Employee;
  action: (formData: FormData) => Promise<void>;
}) {
  const [teamId, setTeamId] = useState<string>(initial?.team_id ?? TEAMS[0].id);
  const [topics, setTopics] = useState<string[]>(
    initial?.topics ?? defaultTopicsForTeam(TEAMS[0].id)
  );

  function onTeamChange(next: string) {
    setTeamId(next);
    if (!initial) setTopics(defaultTopicsForTeam(next));
  }

  function toggleTopic(t: string) {
    setTopics((curr) => (curr.includes(t) ? curr.filter((x) => x !== t) : [...curr, t]));
  }

  const candidateSupervisors = employees.filter((e) => e.id !== initial?.id);

  return (
    <form action={action} className="space-y-6">
      <div className="rounded-2xl border border-border bg-white p-6 space-y-5">
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-ft-mid" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">Basic info</h3>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <Label hint="ชื่อ-นามสกุล">
            Name *
            <Input name="name" required defaultValue={initial?.name ?? ""} placeholder="Gun Chayut" />
          </Label>
          <Label hint="ใช้เป็น unique identifier">
            <span className="flex items-center gap-1">
              <Mail className="h-3 w-3" /> Email *
            </span>
            <Input
              name="email"
              type="email"
              required
              defaultValue={initial?.email ?? ""}
              placeholder="gun@foretoday.asia"
            />
          </Label>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-white p-6 space-y-5">
        <div className="flex items-center gap-2">
          <UsersRound className="h-4 w-4 text-ft-mid" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">Team & role</h3>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          <Label hint="สังกัด">
            Team *
            <select
              name="team_id"
              value={teamId}
              onChange={(e) => onTeamChange(e.target.value)}
              className="ft-focus w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm hover:border-border-strong"
              required
            >
              {TEAMS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.thaiName}
                </option>
              ))}
            </select>
          </Label>
          <Label hint="ผู้บริหาร / หัวหน้างาน">
            <span className="flex items-center gap-1">
              <Crown className="h-3 w-3" /> Supervisor
            </span>
            <select
              name="supervisor_id"
              defaultValue={initial?.supervisor_id != null ? String(initial.supervisor_id) : ""}
              className="ft-focus w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm hover:border-border-strong"
            >
              <option value="">— None —</option>
              {candidateSupervisors.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.email})
                </option>
              ))}
            </select>
          </Label>
          <Label hint="staff / supervisor / executive">
            Role
            <select
              name="role"
              defaultValue={initial?.role ?? "staff"}
              className="ft-focus w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm hover:border-border-strong"
            >
              <option value="staff">Staff</option>
              <option value="supervisor">Supervisor</option>
              <option value="executive">Executive</option>
            </select>
          </Label>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-ft-mid" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">KPI topics</h3>
        </div>
        <p className="text-xs text-muted">
          เลือก metrics ที่พนักงานคนนี้ต้องรายงานรายเดือน · ผู้บริหารจะตั้ง target แยกในหน้า Targets
        </p>
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {TOPICS.map((t) => {
            const on = topics.includes(t.id);
            return (
              <label
                key={t.id}
                className={`ft-focus flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                  on
                    ? "border-[rgba(254,109,0,0.35)] bg-[rgba(254,109,0,0.06)]"
                    : "border-border bg-white hover:border-border-strong"
                }`}
              >
                <input
                  type="checkbox"
                  name="topics"
                  value={t.id}
                  checked={on}
                  onChange={() => toggleTopic(t.id)}
                  className="mt-0.5 h-4 w-4 accent-[#fe6d00]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{t.label}</p>
                  <p className="text-[11px] text-muted">
                    Default goal: {t.kind === "currency" ? `฿${t.defaultGoal.toLocaleString()}` : t.kind === "percent" ? `${t.defaultGoal}%` : `${t.defaultGoal}`}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {initial && (
        <div className="rounded-2xl border border-border bg-white p-6">
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="active"
              value="1"
              defaultChecked={initial.active}
              className="h-4 w-4 accent-[#fe6d00]"
            />
            <span>
              <span className="font-medium">Active</span> — ถ้าเอาออก จะไม่ขึ้นใน grid (เก็บประวัติไว้)
            </span>
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link href="/employees" className="text-sm text-muted hover:text-foreground">
          Cancel
        </Link>
        <Button type="submit">
          <Save className="h-4 w-4" /> {initial ? "Save changes" : "Register employee"}
        </Button>
      </div>
    </form>
  );
}
