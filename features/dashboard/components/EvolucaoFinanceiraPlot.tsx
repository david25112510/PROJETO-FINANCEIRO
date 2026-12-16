"use client";
import { useId, useState } from "react";
import type { MesFinanceiro } from "@/services/dashboard/saudeFinanceira";
import { formatarMoeda } from "@/lib/format";
import { useChartWidth } from "@/components/ui/useChartWidth";

const compact = (n: number) => new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const month = (m: string) => new Date(m + "-01T12:00:00Z").toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" });
const series = [{ key: "receitas", label: "Receitas", color: "#34d399" }, { key: "despesas", label: "Despesas + cartão", color: "#fb923c" }] as const;

export function EvolucaoFinanceiraPlot({ meses, indice, onSelecionar }: { meses: MesFinanceiro[]; indice: number; onSelecionar: (i: number) => void }) {
  const id = useId().replaceAll(":", "");
  const { ref, width } = useChartWidth();
  const [view, setView] = useState<"barras" | "linhas">("barras");
  const max = Math.max(1, ...meses.flatMap(m => [m.receitas, m.despesas]));
  const unit = 10 ** Math.floor(Math.log10(max));
  const ceiling = Math.ceil(max / unit) * unit;
  const left = 44, right = width - 12, top = 24, base = 218;
  const step = Math.max(1, (right - left) / Math.max(1, meses.length));
  const x = (i: number) => left + step * (i + .5);
  const y = (v: number) => base - v / ceiling * (base - top);
  const bar = Math.min(22, step * .28);
  const line = (key: "receitas" | "despesas") => meses.map((m, i) => `${i ? "L" : "M"} ${x(i)} ${y(m[key])}`).join(" ");
  if (!meses.length) return <p className="py-8 text-sm text-graphite-500">Seus lançamentos vão aparecer aqui.</p>;
  return <div className="mt-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-3 text-xs text-graphite-600">{series.map(s => <span key={s.key} className="flex items-center gap-1.5"><i className="size-2.5 rounded-full" style={{ background: s.color }} />{s.label}</span>)}</div>
      <div className="flex rounded-full bg-[#111b29] p-1" role="group" aria-label="Tipo de gráfico">{(["barras", "linhas"] as const).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-10 rounded-full px-4 text-xs font-semibold ${view === v ? "bg-surface text-[#22d3ee] shadow-sm" : "text-graphite-500"}`}>{v === "barras" ? "Barras" : "Linhas"}</button>)}</div>
    </div>
    <div ref={ref} className="min-w-0 rounded-2xl bg-[#0a111c]">
      <svg viewBox={`0 0 ${width} 246`} width="100%" height="246" role="img" aria-labelledby={id + "-title"}>
        <title id={id + "-title"}>Receitas e despesas por mês, em reais. Selecione um mês abaixo para consultar os valores.</title>
        <defs>{series.map(s => <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity=".22" /><stop offset="1" stopColor={s.color} stopOpacity=".02" /></linearGradient>)}</defs>
        {[0, 1, 2, 3, 4].map(n => <g key={n}><line x1={left} x2={right} y1={y(ceiling * n / 4)} y2={y(ceiling * n / 4)} stroke="#223349" strokeDasharray="3 5" /><text x={left - 7} y={y(ceiling * n / 4) + 4} textAnchor="end" fontSize="11" fill="#8fa3ba">{compact(ceiling * n / 4)}</text></g>)}
        <rect x={left + step * indice} y={top - 10} width={step} height={base - top + 20} rx="12" fill="#06b6d4" opacity=".055" />
        {view === "linhas" && series.map(s => <g key={s.key}><path d={`${line(s.key)} L ${x(meses.length - 1)} ${base} L ${x(0)} ${base} Z`} fill={`url(#${id}-${s.key})`} /><path d={line(s.key)} fill="none" stroke={s.color} strokeWidth="3" strokeDasharray={s.key === "despesas" ? "6 4" : undefined} strokeLinecap="round" strokeLinejoin="round" /></g>)}
        {meses.map((m, i) => <g key={m.mes}>
          {series.map((s, j) => view === "barras" ? <rect key={s.key} x={x(i) + (j ? 2 : -bar - 2)} y={y(m[s.key])} width={bar} height={Math.max(0, base - y(m[s.key]))} rx="5" fill={s.color} opacity={i === indice ? 1 : .65} /> : <circle key={s.key} cx={x(i)} cy={y(m[s.key])} r={indice === i ? 5 : 3} fill="#0d1521" stroke={s.color} strokeWidth="2" />)}
          <text x={x(i)} y="239" textAnchor="middle" fontSize="11" fill="#8fa3ba">{month(m.mes)}</text>
          <rect x={left + step * i} y={top - 10} width={step} height={base - top + 20} fill="transparent" aria-hidden="true" onMouseEnter={() => onSelecionar(i)} onClick={() => onSelecionar(i)} className="cursor-pointer" />
        </g>)}
      </svg>
    </div>
    <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6" role="group" aria-label="Selecionar mês do gráfico">
      {meses.map((m, i) => <button key={m.mes} type="button" aria-pressed={i === indice} aria-label={`${m.mes}: receitas ${formatarMoeda(m.receitas)}, despesas ${formatarMoeda(m.despesas)}`} onClick={() => onSelecionar(i)} className={`min-h-11 rounded-xl px-2 text-xs font-semibold ${i === indice ? "bg-[#0b2a3a] text-[#22d3ee]" : "text-graphite-500 hover:bg-graphite-50"}`}>{month(m.mes)} {m.mes.slice(2, 4)}</button>)}
    </div>
  </div>;
}
