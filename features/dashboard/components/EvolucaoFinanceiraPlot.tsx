"use client";
import { useId } from "react";
import type { MesFinanceiro } from "@/services/dashboard/saudeFinanceira";
import { formatarMoeda } from "@/lib/format";

const abreviar = (n: number) => new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const mesCurto = (m: string) => new Date(m + "-01T12:00:00Z").toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" });
export function EvolucaoFinanceiraPlot({ meses, indice, onSelecionar }: { meses: MesFinanceiro[]; indice: number; onSelecionar: (i: number) => void }) {
  const id = useId().replaceAll(":", "");
  const tetoBruto = Math.max(1, ...meses.flatMap(m => [m.receitas, m.despesas]));
  const unidade = 10 ** Math.floor(Math.log10(tetoBruto));
  const teto = Math.ceil(tetoBruto / unidade) * unidade;
  const esquerda = 66, direita = 714, topo = 22, base = 250;
  const x = (i: number) => esquerda + i * (direita - esquerda) / Math.max(1, meses.length - 1);
  const y = (v: number) => base - v / teto * (base - topo);
  const caminho = (chave: "receitas" | "despesas") => meses.map((m, i) => `${i ? "L" : "M"} ${x(i)} ${y(m[chave])}`).join(" ");
  const selecionado = meses[indice];
  if (!selecionado) return null;
  return <div className="mt-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs">
      <span className="font-medium uppercase tracking-wider text-graphite-400">Movimentação em R$</span>
      <div className="flex gap-4"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-teal-600" />Receitas</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-amber-500" />Despesas + cartão</span></div>
    </div>
    <div className="overflow-hidden rounded-xl border border-graphite-100 bg-gradient-to-b from-white to-slate-50/70">
      <svg viewBox="0 0 750 280" className="block w-full" role="img" aria-labelledby={id + "-titulo " + id + "-desc"}>
        <title id={id + "-titulo"}>Evolução mensal de receitas e despesas</title>
        <desc id={id + "-desc"}>Gráfico dos últimos seis meses. Os valores exatos estão nos botões de mês e no resumo abaixo. Previsões de despesas fixas não pagas não entram nas despesas realizadas.</desc>
        <defs>
          <linearGradient id={id + "-receita"} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0d9488" stopOpacity=".20" /><stop offset="100%" stopColor="#0d9488" stopOpacity=".015" /></linearGradient>
          <linearGradient id={id + "-despesa"} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f59e0b" stopOpacity=".16" /><stop offset="100%" stopColor="#f59e0b" stopOpacity=".01" /></linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map(n => <g key={n}><line x1={esquerda} x2={direita} y1={y(teto * n / 4)} y2={y(teto * n / 4)} stroke="#e2e8f0" strokeDasharray={n ? "3 5" : undefined} /><text x={esquerda - 12} y={y(teto * n / 4) + 4} textAnchor="end" fontSize="11" fill="#64748b">{abreviar(teto * n / 4)}</text></g>)}
        <path d={caminho("receitas") + ` L ${x(meses.length - 1)} ${base} L ${esquerda} ${base} Z`} fill={`url(#${id}-receita)`} />
        <path d={caminho("despesas") + ` L ${x(meses.length - 1)} ${base} L ${esquerda} ${base} Z`} fill={`url(#${id}-despesa)`} />
        <line x1={x(indice)} x2={x(indice)} y1={topo} y2={base} stroke="#94a3b8" strokeDasharray="4 5" />
        <path d={caminho("receitas")} fill="none" stroke="#0d9488" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <path d={caminho("despesas")} fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {meses.map((m, i) => <g key={m.mes}>
          <circle cx={x(i)} cy={y(m.receitas)} r={indice === i ? 5 : 3} fill="white" stroke="#0d9488" strokeWidth="2" />
          <circle cx={x(i)} cy={y(m.despesas)} r={indice === i ? 5 : 3} fill="white" stroke="#f59e0b" strokeWidth="2" />
          <text x={x(i)} y={272} textAnchor="middle" fontSize="11" fill="#64748b">{mesCurto(m.mes)}</text>
          <rect x={Math.max(esquerda, x(i) - 50)} y={topo} width={i === meses.length - 1 ? 50 : 100} height={base - topo} fill="transparent" aria-hidden="true" onMouseEnter={() => onSelecionar(i)} onClick={() => onSelecionar(i)} className="cursor-pointer" />
        </g>)}
      </svg>
    </div>
    <div className="mt-3 grid grid-cols-6 gap-1" aria-label="Selecionar mês do gráfico">
      {meses.map((m, i) => <button key={m.mes} type="button" aria-pressed={i === indice} aria-label={`${m.mes}: receitas ${formatarMoeda(m.receitas)}, despesas ${formatarMoeda(m.despesas)}`} onClick={() => onSelecionar(i)} onFocus={() => onSelecionar(i)} className={`rounded-lg px-1 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-aqua-500 ${i === indice ? "bg-navy-900 text-white shadow-sm" : "text-graphite-500 hover:bg-graphite-100"}`}>{mesCurto(m.mes)}<span className="hidden sm:inline"> {m.mes.slice(2, 4)}</span></button>)}
    </div>
  </div>;
}
