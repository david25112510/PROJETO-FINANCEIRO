"use client";
import { useId, useState } from "react";
import type { PontoProjecaoDto } from "@/features/inteligencia/api";
import { formatarMoeda } from "@/lib/format";
import { useChartWidth } from "@/components/ui/useChartWidth";

const compact = (value: number) => new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value);
export function ProjectionChart({ pontos }: { pontos: PontoProjecaoDto[] }) {
  const { ref, width } = useChartWidth();
  const id = useId().replaceAll(":", "");
  const [selected, setSelected] = useState<number | null>(null);
  if (!pontos.length) return <p className="rounded-3xl bg-[#111b29] p-6 text-sm text-graphite-500">Faça uma simulação para visualizar os próximos meses.</p>;
  const index = selected === null ? pontos.length - 1 : Math.min(selected, pontos.length - 1);
  const point = pontos[index];
  const values = [0, ...pontos.map(p => p.saldoAcumulado)];
  const min = Math.min(...values), max = Math.max(...values);
  const range = Math.max(max - min, 1);
  const left = 48, right = width - 22, top = 22, bottom = 210;
  const x = (i: number) => pontos.length === 1 ? (left + right) / 2 : left + i / (pontos.length - 1) * (right - left);
  const y = (value: number) => top + (max - value) / range * (bottom - top);
  const line = pontos.map((p, i) => `${i ? "L" : "M"} ${x(i)} ${y(p.saldoAcumulado)}`).join(" ");
  const color = pontos[pontos.length - 1].saldoAcumulado >= 0 ? "#06b6d4" : "#f87171";
  const every = Math.max(1, Math.ceil((pontos.length - 1) / (width < 420 ? 3 : 6)));
  return <section className="min-w-0 rounded-3xl border border-[#1b2a3f] bg-surface p-4 sm:p-6" aria-label="Projeção do saldo">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-medium text-graphite-500">Seus próximos meses</p><p className="mt-1 text-2xl font-semibold text-[#22d3ee]">{formatarMoeda(pontos[pontos.length - 1].saldoAcumulado)}</p><p className="mt-1 text-xs text-graphite-500">Saldo acumulado ao final da simulação</p></div>
      <span className="rounded-full bg-[#0b2a3a] px-3 py-1.5 text-xs text-[#0891b2]">Simulação, não garantia</span>
    </div>
    <div ref={ref} className="mt-5 min-w-0">
      <svg viewBox={`0 0 ${width} 242`} width="100%" height="242" role="img" aria-labelledby={id + "-title"}>
        <title id={id + "-title"}>Projeção mensal do saldo acumulado em reais. Consulte cada mês no seletor abaixo.</title>
        <defs><linearGradient id={id + "-area"} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".3" /><stop offset="1" stopColor={color} stopOpacity=".02" /></linearGradient></defs>
        {[0, .25, .5, .75, 1].map(level => { const value = max - level * range; return <g key={level}><line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#223349" strokeDasharray="3 5" /><text x={left - 7} y={y(value) + 4} textAnchor="end" fontSize="11" fill="#8fa3ba">{compact(value)}</text></g>; })}
        <line x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="#64748b" strokeDasharray="5 4" />
        <path d={`${line} L ${x(pontos.length - 1)} ${y(0)} L ${x(0)} ${y(0)} Z`} fill={`url(#${id}-area)`} />
        <path d={line} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(index)} x2={x(index)} y1={top} y2={bottom} stroke={color} strokeDasharray="3 5" opacity=".4" />
        {pontos.map((p, i) => <g key={p.mes}>
          <circle cx={x(i)} cy={y(p.saldoAcumulado)} r={i === index ? 6 : 3} fill="#0d1521" stroke={color} strokeWidth="2" />
          {(i === 0 || i === pontos.length - 1 || (i % every === 0 && pontos.length - 1 - i >= every / 2)) && <text x={x(i)} y="235" textAnchor="middle" fontSize="11" fill="#8fa3ba">M{p.mes}</text>}
          <rect x={i ? (x(i - 1) + x(i)) / 2 : left - 10} y={top - 10} width={pontos.length === 1 ? right - left + 20 : (right - left) / (pontos.length - 1)} height={bottom - top + 20} fill="transparent" aria-hidden="true" className="cursor-pointer" onMouseEnter={() => setSelected(i)} onClick={() => setSelected(i)} />
        </g>)}
      </svg>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#111b29] p-4">
      <label className="flex items-center gap-2 text-sm text-graphite-600" htmlFor={id + "-month"}>Explorar mês<select id={id + "-month"} value={index} onChange={e => setSelected(Number(e.target.value))} className="min-h-11 rounded-xl border border-[#223349] bg-surface px-3 text-[#22d3ee]">{pontos.map((p, i) => <option key={p.mes} value={i}>Mês {p.mes}</option>)}</select></label>
      <p aria-live="polite" className={`text-lg font-semibold ${point.saldoAcumulado < 0 ? "text-danger-600" : "text-[#22d3ee]"}`}>{formatarMoeda(point.saldoAcumulado)}</p>
    </div>
  </section>;
}
