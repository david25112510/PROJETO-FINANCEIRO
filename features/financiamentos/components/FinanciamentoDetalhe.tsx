"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DataTable, type Coluna } from "@/components/ui/DataTable";
import type { EstadoComponente } from "@/components/ui/IndicatorCard";
import {
  buscarAmortizacao,
  buscarFinanciamento,
  type AmortizacaoDto,
  type FinanciamentoDto,
  type ParcelaAmortizacaoDto,
} from "@/features/financiamentos/api";
import { formatarData, formatarMoeda } from "@/lib/format";

import { PagamentosFinanciamento } from "./PagamentosFinanciamento";

const PAGE_SIZE = 12;

export function FinanciamentoDetalhe({ financiamentoId }: { financiamentoId: string }) {
  const [financiamento, setFinanciamento] = useState<FinanciamentoDto | null>(null);
  const [amortizacao, setAmortizacao] = useState<AmortizacaoDto | null>(null);
  const [estado, setEstado] = useState<EstadoComponente>("carregando");
  const [refresh, setRefresh] = useState(0);
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      setEstado("carregando");
      try {
        const [respostaFinanciamento, respostaAmortizacao] = await Promise.all([
          buscarFinanciamento(financiamentoId),
          buscarAmortizacao(financiamentoId),
        ]);
        if (cancelado) return;

        if (!respostaFinanciamento.sucesso || !respostaFinanciamento.dados || !respostaAmortizacao.sucesso || !respostaAmortizacao.dados) {
          setEstado("erro");
          return;
        }

        setFinanciamento(respostaFinanciamento.dados);
        setAmortizacao(respostaAmortizacao.dados);
        setEstado("sucesso");
      } catch {
        if (!cancelado) setEstado("erro");
      }
    }

    carregar();
    return () => {
      cancelado = true;
    };
  }, [financiamentoId, refresh]);

  const totalPaginas = amortizacao ? Math.max(1, Math.ceil(amortizacao.parcelas.length / PAGE_SIZE)) : 1;
  const linhasPagina = useMemo(() => {
    if (!amortizacao) return [];
    return amortizacao.parcelas.slice((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE);
  }, [amortizacao, pagina]);

  const colunas: Coluna<ParcelaAmortizacaoDto>[] = amortizacao?.contratual ? [
    { chave: "numero", cabecalho: "Parcela", renderizar: p => p.numero },
    { chave: "vencimento", cabecalho: "Vencimento no carnê", renderizar: p => p.vencimento ? formatarData(p.vencimento) : "Histórico anterior" },
    { chave: "valorParcela", cabecalho: "Valor nominal", renderizar: p => formatarMoeda(p.valorParcela) },
    { chave: "paga", cabecalho: "Situação", renderizar: p => p.paga ? "Paga" : p.vencimento && p.vencimento < new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) ? "Vencida" : "Pendente" },
  ] : [
    { chave: "numero", cabecalho: "#", renderizar: (p) => p.numero },
    { chave: "valorParcela", cabecalho: "Parcela", className: "text-right", renderizar: (p) => formatarMoeda(p.valorParcela) },
    { chave: "juros", cabecalho: "Juros", className: "text-right", renderizar: (p) => p.juros === null ? "—" : formatarMoeda(p.juros) },
    { chave: "amortizacao", cabecalho: "Amortização", className: "text-right", renderizar: (p) => p.amortizacao === null ? "—" : formatarMoeda(p.amortizacao) },
    { chave: "saldoDevedor", cabecalho: "Saldo devedor", className: "text-right", renderizar: (p) => p.saldoDevedor === null ? "—" : formatarMoeda(p.saldoDevedor) },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/financiamentos" className="text-sm text-navy-600 hover:underline">
          ← Financiamentos
        </Link>
        <h1 className="mt-1 text-2xl font-semibold text-graphite-900">{financiamento?.descricao ?? "Financiamento"}</h1>
        {financiamento && (
          <p className="mt-1 text-sm text-graphite-500">
            {formatarMoeda(financiamento.valorTotal)} · {financiamento.numeroParcelas}x · {financiamento.taxaJurosMensal}% a.m. ·
            {financiamento.valorParcelaContratada ? "Parcela do contrato: " + formatarMoeda(financiamento.valorParcelaContratada) : "Sistema simulado: " + financiamento.sistemaAmortizacao}
          </p>
        )}
      </div>

      {estado === "carregando" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="h-32 animate-pulse rounded-xl border border-graphite-200 bg-graphite-50" />
          <div className="h-32 animate-pulse rounded-xl border border-graphite-200 bg-graphite-50" />
        </div>
      )}

      {estado === "erro" && (
        <div className="rounded-xl border border-danger-200 bg-danger-50 p-10 text-center">
          <p role="alert" className="text-sm text-danger-600">
            Não foi possível carregar este financiamento.
          </p>
        </div>
      )}

      {estado === "sucesso" && amortizacao && financiamento && (
        <>
          {amortizacao.contratual && financiamento.dadosContrato && <section className="rounded-xl border border-graphite-200 bg-surface p-5">
            <h2 className="font-semibold">Condições reais do financiamento</h2>
            <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-3">
              <div><dt>Instituição</dt><dd className="font-semibold">{financiamento.dadosContrato.credor}</dd></div>
              <div><dt>Contratação</dt><dd className="font-semibold">{formatarData(financiamento.dataContratacao)}</dd></div>
              <div><dt>Entrada já informada</dt><dd className="font-semibold">{formatarMoeda(financiamento.dadosContrato.entrada)}</dd></div>
              <div><dt>Valor financiado com impostos</dt><dd className="font-semibold">{formatarMoeda(financiamento.valorTotal)}</dd></div>
              <div><dt>CET mensal / anual</dt><dd className="font-semibold">{financiamento.dadosContrato.cetMensal}% / {financiamento.dadosContrato.cetAnual}%</dd></div>
              <div><dt>Soma nominal das parcelas restantes</dt><dd className="font-semibold">{formatarMoeda(amortizacao.totalRestanteNominal ?? 0)}</dd></div>
            </dl>
            <p className="mt-4 text-xs text-graphite-500">{financiamento.dadosContrato.observacaoVencimentos} Valores nominais sem multa, encargos de atraso ou desconto por antecipação. A soma das parcelas não é o saldo para quitação; consulte o banco para esse valor. Entrada e histórico importados não geram débitos retroativos.</p>
            <details className="mt-3 text-sm"><summary className="cursor-pointer text-navy-600">Ver composição e referências do contrato</summary><div className="mt-2 space-y-1 text-xs text-graphite-500">
              <p>Operação: {financiamento.dadosContrato.operacao} · Contrato no carnê: {financiamento.dadosContrato.contratoCarne}</p>
              <p>Veículo: {formatarMoeda(financiamento.dadosContrato.valorVeiculo)} · Crédito liberado: {formatarMoeda(financiamento.dadosContrato.valorLiberado)}</p>
              <p>Seguro: {formatarMoeda(financiamento.dadosContrato.seguro)} · Registro: {formatarMoeda(financiamento.dadosContrato.registro)} · Avaliação: {formatarMoeda(financiamento.dadosContrato.avaliacao)} · IOF: {formatarMoeda(financiamento.dadosContrato.iof)}</p>
              <p>Juros: {financiamento.dadosContrato.taxaDiaria}% a.d. / {financiamento.taxaJurosMensal}% a.m. / {financiamento.dadosContrato.taxaAnual}% a.a.</p>
              <p>Calendário original: {formatarData(financiamento.dadosContrato.primeiroVencimentoOriginal)} a {formatarData(financiamento.dadosContrato.ultimoVencimentoOriginal)}. Fonte: {financiamento.dadosContrato.fonte}.</p>
            </div></details>
          </section>}
          <PagamentosFinanciamento id={financiamentoId} parcelas={amortizacao.parcelas} quitado={financiamento.status === "QUITADO"} contratacao={financiamento.dataContratacao} onAtualizar={() => setRefresh(r => r + 1)} />
          {amortizacao.comparador && <div>
            <h2 className="mb-3 text-sm font-semibold text-graphite-700">Comparador de cenários</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(["price", "sac"] as const).map((sistema) => {
                const resumo = amortizacao.comparador![sistema];
                const contratado = financiamento.sistemaAmortizacao === sistema.toUpperCase();
                return (
                  <div
                    key={sistema}
                    className={`rounded-xl border p-5 shadow-sm ${
                      contratado ? "border-navy-500 bg-navy-50" : "border-graphite-200 bg-surface"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-graphite-800">{sistema.toUpperCase()}</span>
                      {contratado && (
                        <span className="rounded-full bg-navy-600 px-2 py-0.5 text-[11px] font-medium text-white">
                          Contratado
                        </span>
                      )}
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-graphite-400">1ª parcela</dt>
                        <dd className="numero-destaque font-semibold text-graphite-900">{formatarMoeda(resumo.primeiraParcela)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-graphite-400">Última parcela</dt>
                        <dd className="numero-destaque font-semibold text-graphite-900">{formatarMoeda(resumo.ultimaParcela)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-graphite-400">Total de juros</dt>
                        <dd className="numero-destaque font-semibold text-warning-600">{formatarMoeda(resumo.totalJuros)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-graphite-400">Total previsto no contrato</dt>
                        <dd className="numero-destaque font-semibold text-graphite-900">{formatarMoeda(resumo.totalPago)}</dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>
          </div>}

          <div>
            <h2 className="mb-3 text-sm font-semibold text-graphite-700">{amortizacao.contratual ? "Parcelas do contrato e carnê" : "Tabela de amortização prevista"}</h2>
            <DataTable
              colunas={colunas}
              linhas={linhasPagina}
              chaveLinha={(p) => String(p.numero)}
              estado="sucesso"
              pagina={pagina}
              totalPaginas={totalPaginas}
              onMudarPagina={setPagina}
            />
          </div>
        </>
      )}
    </div>
  );
}
