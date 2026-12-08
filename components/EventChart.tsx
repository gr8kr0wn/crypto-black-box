"use client";
import {
  Area,
  Bar,
  ComposedChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Report } from "@/lib/types";
import { price, usd } from "@/lib/format";

const KIND_COLOR: Record<string, string> = {
  precursor: "#5ee7ff",
  ignition: "#f5b83d",
  breakout: "#3ddc97",
  volume_spike: "#f5b83d",
  peak: "#ff5c7a",
  launch: "#a78bfa",
};

export default function EventChart({ r, height = 300 }: { r: Report; height?: number }) {
  const data = r.series.map((x) => ({ ...x, label: x.t }));
  const color = r.move.direction === "up" ? "#3ddc97" : "#ff5c7a";
  const marks = r.timeline.filter((e) => KIND_COLOR[e.kind] && e.t >= (data[0]?.t ?? 0));
  const snap = (t: number) => data.reduce((best, d) => (Math.abs(d.t - t) < Math.abs(best - t) ? d.t : best), data[0]?.t ?? t);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="px" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="t"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(t) => new Date(t).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
            stroke="#ffffff30"
            tick={{ fontSize: 10, fontFamily: "var(--font-mono)" }}
            minTickGap={40}
          />
          <YAxis yAxisId="p" orientation="right" stroke="#ffffff30" tick={{ fontSize: 10, fontFamily: "var(--font-mono)" }} tickFormatter={(v) => price(v)} width={64} domain={["auto", "auto"]} />
          <YAxis yAxisId="v" hide domain={[0, (max: number) => max * 4]} />
          <ReferenceArea yAxisId="p" x1={snap(r.move.startT)} x2={snap(r.move.endT)} fill="#f5b83d" fillOpacity={0.06} stroke="#f5b83d" strokeOpacity={0.2} />
          <Bar yAxisId="v" dataKey="v" fill="#ffffff" fillOpacity={0.12} isAnimationActive={false} />
          <Area yAxisId="p" type="monotone" dataKey="c" stroke={color} strokeWidth={1.6} fill="url(#px)" isAnimationActive={false} />
          {marks.map((m, i) => (
            <ReferenceLine key={i} yAxisId="p" x={snap(m.t)} stroke={KIND_COLOR[m.kind]} strokeDasharray="3 3" strokeOpacity={0.7} />
          ))}
          <Tooltip
            contentStyle={{ background: "#0a0e14", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, fontSize: 12 }}
            labelFormatter={(t) => new Date(t as number).toUTCString().slice(5, 22) + " UTC"}
            formatter={(v: any, k: any) => (k === "c" ? [price(v), "Price"] : [usd(v), "Volume"])}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
