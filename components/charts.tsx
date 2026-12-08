"use client";

import dynamic from "next/dynamic";

const NoSsrSparkArea = dynamic(() => import("./charts-impl").then((m) => m.SparkAreaImpl), { ssr: false, loading: () => <div className="h-[68px] w-full animate-pulse rounded-md bg-surface-muted" /> });
const NoSsrTrendLine = dynamic(() => import("./charts-impl").then((m) => m.TrendLineImpl), { ssr: false, loading: () => <div className="h-[220px] w-full animate-pulse rounded-md bg-surface-muted" /> });
const NoSsrTeamBars = dynamic(() => import("./charts-impl").then((m) => m.TeamBarsImpl), { ssr: false, loading: () => <div className="h-[220px] w-full animate-pulse rounded-md bg-surface-muted" /> });
const NoSsrRadar = dynamic(() => import("./charts-impl").then((m) => m.ScoreRadarImpl), { ssr: false, loading: () => <div className="h-[300px] w-full animate-pulse rounded-md bg-surface-muted" /> });
const NoSsrDonut = dynamic(() => import("./charts-impl").then((m) => m.DonutImpl), { ssr: false, loading: () => <div className="h-[200px] w-full animate-pulse rounded-md bg-surface-muted" /> });

export type SparkPoint = { x: string; y: number | null };

export function SparkArea(props: { data: SparkPoint[]; color?: string; height?: number }) {
  return <NoSsrSparkArea {...props} />;
}

export function TrendLine(props: {
  data: Array<{ week: string; value: number | null }>;
  color?: string;
  height?: number;
  label?: string;
}) {
  return <NoSsrTrendLine {...props} />;
}

export function TeamBars(props: { data: Array<{ name: string; value: number; fill: string }>; height?: number }) {
  return <NoSsrTeamBars {...props} />;
}

export function DonutChart(props: { data: Array<{ name: string; value: number; fill: string }>; height?: number }) {
  return <NoSsrDonut {...props} />;
}

export type RadarPoint = { label: string; others: number | null; self: number | null; bar: number };

export function ScoreRadar(props: { data: RadarPoint[]; height?: number }) {
  return <NoSsrRadar {...props} />;
}
