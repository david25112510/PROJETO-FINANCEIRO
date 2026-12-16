"use client";

import { EvolucaoFinanceiraPlot } from "./EvolucaoFinanceiraPlot";
import { useState } from "react";
import Link from "next/link";
import type { IndicadoresDashboard } from "@/services/dashboard/dashboardService";
import { formatarMoeda } from "@/lib/format";

function nomeMes(mes: string) {
  return new Date(`${mes}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
}

export function SaudeFinanceiraChart({ dados }: { dados: IndicadoresDashboard["saudeFinanceira"] }) {
  const [indice, setIndice] = useState(Math.max(0, dados.meses.length - 1));
  const { meses, dividas } = dados;
  const selectedIndex = Math.min(indice, Math.max(0, meses.length - 1));
  const mes = meses[selectedIndex];
  if (!mes) return <section className="rounded-3xl bg-surface p-6 text-graphite-500">Ainda não há meses para comparar.</section>;
  const temDados = meses.some(m => m.receitas > 0 || m.despesas > 0);
  return <section className="overflow-hidden rounded-3xl border border-[#1b2a3f] bg-surface p-5 shadow-sm sm:p-7" aria-labelledby="saude-titulo">
    <div className="flex flex-wrap justify-between gap-2">
      <div><h2 id="saude-titulo" className="text-lg font-semibold text-graphite-900">Seu dinheiro em movimento</h2><p className="mt-1 text-sm text-graphite-500">Compare os meses e encontre seu ritmo. Toque em um mês para explorar.</p></div>
      <span className="self-start rounded-full bg-graphite-100 px-3 py-1 text-xs text-graphite-600">Últimos 6 meses</span>
    </div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        {!temDados && <p className="mt-4 rounded-xl bg-graphite-50 p-4 text-sm text-graphite-500">Cadastre receitas e despesas para começar sua análise. Meses sem lançamentos não indicam equilíbrio financeiro.</p>}
        <EvolucaoFinanceiraPlot meses={meses} indice={selectedIndex} onSelecionar={setIndice} />
        <div aria-live="polite" className="mt-5 rounded-2xl border border-[#1b2a3f] bg-[#0a111c] p-4">
          <p className={`text-sm font-medium ${mes.saldo < 0 ? "text-danger-600" : "text-graphite-900"}`}>{nomeMes(mes.mes)} · {mes.situacao}</p>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-graphite-500">Receitas</dt><dd className="font-semibold">{formatarMoeda(mes.receitas)}</dd></div>
            <div><dt className="text-xs text-graphite-500">Despesas + cartão</dt><dd className="font-semibold">{formatarMoeda(mes.despesas)}</dd></div>
            <div><dt className="text-xs text-graphite-500">Saldo do mês</dt><dd className="font-semibold">{formatarMoeda(mes.saldo)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-graphite-600">{mes.margem === null ? "Sem receita registrada para calcular a margem." : `Margem do mês: ${mes.margem.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%. Cálculo: (receitas − despesas) ÷ receitas × 100.`}</p>
        </div>
      </div>
      <aside className="rounded-3xl border border-[#14532d] bg-[#0a231a] p-5">
        <h3 className="text-sm font-semibold text-graphite-900">Um passo de cada vez</h3>
        {dividas.quantidade === 0 ? <p className="mt-3 text-sm text-graphite-500">Suas dívidas aparecem aqui quando você cadastrar uma.</p> : <>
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
