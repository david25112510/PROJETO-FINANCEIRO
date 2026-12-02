"use client";
import { useEffect, useState } from "react";
import { apiFixas } from "./api";
import { formatarMoeda } from "@/lib/format";
import type { despesaFixaService } from "@/services/despesasFixas/despesaFixaService";

type Previsao = Awaited<ReturnType<typeof despesaFixaService.prever>>;
export function PrevisaoFixas({ refresh }: { refresh: number }) {
  const [dados, setDados] = useState<Previsao | null>(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let ativo = true;
    apiFixas<Previsao>("/previsao").then(r => { if (ativo) { setDados(r); setErro(false); } }).catch(() => { if (ativo) setErro(true); });
    return () => { ativo = false; };
  }, [refresh, tentativa]);
  const maximo = Math.max(1, ...dados?.meses.map(m => m.previsto) ?? []);
  return <section className="rounded-2xl border border-graphite-200 bg-surface p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-aqua-600">Visão de longo prazo</p><h2 className="mt-1 text-lg font-semibold">Previsão dos próximos 12 meses</h2><p className="mt-1 text-sm text-graphite-500">Do mês atual em diante, incluindo os reajustes anuais cadastrados.</p></div>{dados && !erro && <div className="text-right"><p className="text-xs text-graphite-500">Total previsto</p><strong className="text-2xl text-navy-700">{formatarMoeda(dados.total)}</strong></div>}</div>
    {erro ? <p role="alert" className="mt-4 text-sm text-danger-600">Não foi possível atualizar a projeção. <button className="underline" onClick={() => setTentativa(t => t + 1)}>Tentar novamente</button></p> : !dados ? <p className="mt-4 text-sm text-graphite-500">Calculando previsão…</p> : <>
      <div className="mt-6 overflow-x-auto"><div className="flex min-w-[660px] items-end gap-3" aria-hidden="true">{dados.meses.map(m => <div key={m.competencia} className="flex flex-1 flex-col items-center gap-2"><div className="flex h-36 w-full items-end rounded-t-lg bg-graphite-50"><div title={formatarMoeda(m.previsto)} className="w-full rounded-t-lg bg-gradient-to-t from-navy-700 to-aqua-500" style={{ height: `${m.previsto / maximo * 100}%` }} /></div><span className="text-xs text-graphite-500">{m.competencia.slice(5)}/{m.competencia.slice(2, 4)}</span></div>)}</div></div>
      <div className="mt-5 overflow-x-auto"><table className="w-full text-right text-sm"><caption className="sr-only">Valores mensais previstos, pagos e pendentes das despesas fixas</caption><thead><tr className="border-b border-graphite-200 text-xs text-graphite-500"><th className="py-2 text-left">Mês</th><th>Previsto</th><th>Já pago</th><th>A pagar</th></tr></thead><tbody>{dados.meses.map(m => <tr key={m.competencia} className="border-b border-graphite-100"><th scope="row" className="py-2.5 text-left font-normal">{m.competencia.split("-").reverse().join("/")}</th><td className="font-medium">{formatarMoeda(m.previsto)}</td><td className="text-success-600">{formatarMoeda(m.pago)}</td><td>{formatarMoeda(m.pendente)}</td></tr>)}</tbody></table></div>
      {dados.total === 0 && <p className="mt-3 text-sm text-graphite-500">Cadastre ou reative despesas para visualizar a projeção.</p>}
    </>}
    <p className="mt-4 text-xs text-graphite-500">Estimativa de despesas fixas, sem receitas, gastos variáveis ou faturas de cartão. Previsões não descontam do saldo. Pagamentos mantêm os valores históricos; alterações no cadastro recalculam os meses ainda não pagos.</p>
  </section>;
}
