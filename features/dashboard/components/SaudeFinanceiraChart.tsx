"use client";

import { useState } from "react";
import Link from "next/link";
import type { IndicadoresDashboard } from "@/services/dashboard/dashboardService";
import { formatarMoeda } from "@/lib/format";

function nomeMes(mes: string) {
  return new Date(`${mes}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
}

export function SaudeFinanceiraChart({ dados }: { dados: IndicadoresDashboard["saudeFinanceira"] }) {
  const [indice, setIndice] = useState(5);
  const { meses, dividas } = dados;
  const mes = meses[indice];
  const teto = Math.max(1, ...meses.flatMap(m => [m.receitas, m.despesas]));
  const temDados = meses.some(m => m.receitas > 0 || m.despesas > 0);
  return <section className="rounded-xl border border-graphite-200 bg-surface p-5 shadow-sm sm:p-6" aria-labelledby="saude-titulo">
    <div className="flex flex-wrap justify-between gap-2">
      <div><h2 id="saude-titulo" className="text-lg font-semibold text-graphite-900">Saúde financeira</h2><p className="mt-1 text-sm text-graphite-500">Seu equilíbrio mensal e o progresso das dívidas.</p></div>
      <span className="self-start rounded-full bg-graphite-100 px-3 py-1 text-xs text-graphite-600">Últimos 6 meses</span>
    </div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="min-w-0">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-graphite-500"><span>Valores em reais · escala até {formatarMoeda(teto)}</span><div className="flex gap-3"><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-teal-600" />Receitas</span><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-orange-500" />Despesas</span></div></div>
        {!temDados && <p className="mt-4 rounded-lg bg-graphite-50 p-3 text-sm text-graphite-600">Cadastre receitas e despesas para acompanhar o gráfico. Ausência de lançamentos não indica boa saúde financeira.</p>}
        <div className="mt-4 grid h-52 grid-cols-6 gap-1 border-b border-graphite-200 sm:gap-3" aria-label="Comparação mensal de receitas e despesas">
          {meses.map((m, i) => <button key={m.mes} type="button" aria-pressed={indice === i} aria-label={`${nomeMes(m.mes)}: receitas ${formatarMoeda(m.receitas)}, despesas ${formatarMoeda(m.despesas)}, saldo ${formatarMoeda(m.saldo)}`} onClick={() => setIndice(i)} className={`flex min-w-0 flex-col rounded-t-lg px-1 pt-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-navy-600 ${indice === i ? "bg-navy-50" : "hover:bg-graphite-50"}`}>
            <span className="flex w-full flex-1 items-end justify-center gap-1" aria-hidden="true">
              <span className="w-4 rounded-t bg-teal-600 sm:w-7" style={{ height: `${m.receitas / teto * 100}%` }} />
              <span className="w-4 rounded-t bg-orange-500 sm:w-7" style={{ height: `${m.despesas / teto * 100}%` }} />
            </span>
            <span className="w-full py-2 text-center text-[10px] text-graphite-600 sm:text-xs">{nomeMes(m.mes)}</span>
          </button>)}
        </div>
        <div aria-live="polite" className="mt-4 rounded-lg bg-graphite-50 p-4">
          <p className={`text-sm font-medium ${mes.saldo < 0 ? "text-danger-600" : "text-graphite-900"}`}>{nomeMes(mes.mes)} · {mes.situacao}</p>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-graphite-500">Receitas</dt><dd className="font-semibold">{formatarMoeda(mes.receitas)}</dd></div>
            <div><dt className="text-xs text-graphite-500">Despesas + cartão</dt><dd className="font-semibold">{formatarMoeda(mes.despesas)}</dd></div>
            <div><dt className="text-xs text-graphite-500">Saldo do mês</dt><dd className="font-semibold">{formatarMoeda(mes.saldo)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-graphite-600">{mes.margem === null ? "Sem receita registrada para calcular a margem." : `Margem do mês: ${mes.margem.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%. Cálculo: (receitas − despesas) ÷ receitas × 100.`}</p>
        </div>
      </div>
      <aside className="rounded-xl border border-graphite-200 p-4">
        <h3 className="text-sm font-semibold text-graphite-900">Evolução das dívidas</h3>
        {dividas.quantidade === 0 ? <p className="mt-3 text-sm text-graphite-500">Nenhuma dívida cadastrada para acompanhar.</p> : <>
          <p className="mt-4 text-xs text-graphite-500">Saldo devedor atual</p><p className="mt-1 break-words text-2xl font-semibold text-graphite-900">{formatarMoeda(dividas.atual)}</p>
          <p className="mt-2 text-xs text-graphite-500">Valor original somado: {formatarMoeda(dividas.original)}</p>
          <div role="progressbar" aria-label="Redução do saldo das dívidas" aria-valuenow={dividas.percentualBarra} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-3 overflow-hidden rounded-full bg-graphite-100"><div className="h-full rounded-full bg-teal-600" style={{ width: `${dividas.percentualBarra}%` }} /></div>
          <p className={`mt-3 text-sm font-medium ${dividas.reducao < 0 ? "text-danger-600" : "text-success-600"}`}>{Math.abs(dividas.percentual).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% {dividas.reducao < 0 ? "de aumento" : "de redução"} · {formatarMoeda(Math.abs(dividas.reducao))}</p>
          <p className="mt-2 text-xs text-graphite-500">Comparação dos saldos atuais com os valores originais das dívidas cadastradas, inclusive quitadas. Reduções podem incluir descontos.</p>
        </>}
        <Link href="/dividas" className="mt-5 inline-block text-sm font-medium text-navy-600 underline">Atualizar minhas dívidas</Link>
      </aside>
    </div>
    <details className="mt-5 text-xs text-graphite-500"><summary className="cursor-pointer">Como interpretar este acompanhamento</summary><p className="mt-2">O gráfico considera receitas, despesas e compras no cartão pelas datas cadastradas. O mês atual está em andamento e inclui lançamentos futuros dentro do mês. Não é uma avaliação de crédito: não inclui patrimônio, reservas nem o saldo de financiamentos. Atualizar uma dívida não lança automaticamente uma despesa. Meses sem registros ficam sem base de avaliação.</p></details>
  </section>;
}
