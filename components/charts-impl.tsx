"use client";

import { useEffect, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const tooltipStyle = {
  backgroundColor: "#ffffff",
  border: "1px solid #ececec",
  borderRadius: 12,
  boxShadow: "0 12px 32px -18px rgba(45,43,43,0.18)",
  fontSize: 12,
  padding: "8px 12px",
};

/**
 * Measures its parent and renders children with exact pixel dimensions.
 * Avoids Recharts' "-1 width" warning that ResponsiveContainer emits
 * when it first renders before ResizeObserver has fired.
 */
function SizedChart({
  height,
  render,
}: {
  height: number;
  render: (w: number, h: number) => React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver((entries) => {
      const w = Math.max(0, Math.floor(entries[0]?.contentRect.width ?? 0));
      setWidth((prev) => (prev === w ? prev : w));
    });
    ro.observe(el);
    // seed immediately in case observer is delayed
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ width: "100%", height, position: "relative" }}>
      {width > 0 ? render(width, height) : null}
    </div>
  );
}

export type SparkPoint = { x: string; y: number | null };

export function SparkAreaImpl({ data, color = "#fe6d00", height = 68 }: { data: SparkPoint[]; color?: string; height?: number }) {
  const id = `spark-${color.replace("#", "")}`;
  return (
    <SizedChart
      height={height}
      render={(w, h) => (
        <AreaChart data={data} width={w} height={h} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="y"
            stroke={color}
            strokeWidth={2}
            fill={`url(#${id})`}
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      )}
    />
  );
}

export function TrendLineImpl({
  data,
  color = "#fe6d00",
  height = 220,
  label,
}: {
  data: Array<{ week: string; value: number | null }>;
  color?: string;
  height?: number;
  label?: string;
}) {
  return (
    <SizedChart
      height={height}
      render={(w, h) => (
        <LineChart data={data} width={w} height={h} margin={{ top: 12, right: 16, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#f2f2f2" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="week" stroke="#9b9898" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis stroke="#9b9898" fontSize={11} tickLine={false} axisLine={false} width={36} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "#ececec" }} formatter={(v) => [v, label ?? "Value"]} />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2.5}
            dot={{ r: 3, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 5 }}
            connectNulls
          />
        </LineChart>
      )}
    />
  );
}

export function TeamBarsImpl({
  data,
  height = 220,
}: {
  data: Array<{ name: string; value: number; fill: string }>;
  height?: number;
}) {
  return (
    <SizedChart
      height={height}
      render={(w, h) => (
        <BarChart data={data} width={w} height={h} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#f2f2f2" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" stroke="#9b9898" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis stroke="#9b9898" fontSize={11} tickLine={false} axisLine={false} width={36} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,171,36,0.08)" }} />
          <Bar dataKey="value" radius={[8, 8, 0, 0]}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.fill} />
            ))}
          </Bar>
        </BarChart>
      )}
    />
  );
}

export function DonutImpl({
  data,
  height = 200,
}: {
  data: Array<{ name: string; value: number; fill: string }>;
  height?: number;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <SizedChart
      height={height}
      render={(w, h) => (
        <>
          <PieChart width={w} height={h}>
            <Pie
              data={data}
              dataKey="value"
              innerRadius={Math.min(w, h) * 0.31}
              outerRadius={Math.min(w, h) * 0.45}
              paddingAngle={2}
              stroke="#fff"
              strokeWidth={2}
            >
              {data.map((d, i) => (
                <Cell key={i} fill={d.fill} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-xs text-muted">Total</div>
            <div className="text-xl font-medium">{total}</div>
          </div>
        </>
      )}
    />
  );
}

export type RadarPoint = { label: string; others: number | null; self: number | null; bar: number };

/** 360 spider chart: others (solid), self (dashed), the level bar of 3 (grey). */
export function ScoreRadarImpl({ data, height = 300 }: { data: RadarPoint[]; height?: number }) {
  return (
    <SizedChart
      height={height}
      render={(w, h) => (
        <RadarChart data={data} width={w} height={h} outerRadius={Math.min(w, h) / 2 - 44} margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
          <PolarGrid stroke="#e7e7e7" />
          <PolarAngleAxis dataKey="label" tick={{ fontSize: 12, fill: "#666666" }} />
          <PolarRadiusAxis domain={[1, 5]} tickCount={5} angle={90} tick={{ fontSize: 10, fill: "#878787" }} axisLine={false} />
          <Radar name="มาตรฐานระดับตำแหน่ง (3)" dataKey="bar" stroke="#b4b2a9" strokeWidth={1} fill="none" isAnimationActive={false} />
          <Radar name="คนอื่นประเมิน" dataKey="others" stroke="#257de0" strokeWidth={2} fill="#257de0" fillOpacity={0.12} dot={{ r: 3, fill: "#257de0" }} isAnimationActive={false} />
          <Radar name="ประเมินตัวเอง" dataKey="self" stroke="#f47230" strokeWidth={2} strokeDasharray="6 4" fill="none" dot={{ r: 3, fill: "#f47230" }} isAnimationActive={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(2) : "—")} />
        </RadarChart>
      )}
    />
  );
}
