"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IndicatorCard } from "@/components/ui/IndicatorCard";
import type { ApiResponse } from "@/lib/api-response";
import { formatarMoeda } from "@/lib/format";
import type { ProjecaoFluxo } from "@/services/projecao/possoGastar";

function rotuloData(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function PossoGastarPage() {
  const [dados, setDados] = useState<ProjecaoFluxo | null>(null);
  const [estado, setEstado] = useState<"carregando" | "sucesso" | "erro">("carregando");

  useEffect(() => {
    let ativo = true;
    fetch("/api/v1/projecao")
      .then(async (res) => {
        const body: ApiResponse<ProjecaoFluxo> = await res.json();
        if (!ativo) return;
        if (!body.sucesso || !body.dados) { setEstado("erro"); return; }
        setDados(body.dados);
        setEstado("sucesso");
      })
      .catch(() => { if (ativo) setEstado("erro"); });
    return () => { ativo = false; };
  }, []);

  const negativo = dados !== null && dados.possoGastarHoje < 0;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-aqua-600">Planejamento</p>
        <h1 className="mt-1 text-2xl font-semibold">Posso gastar?</h1>
        <p className="mt-1 text-sm text-graphite-500">
          Seu saldo de hoje menos tudo que já está comprometido: despesas fixas, faturas,
          financiamento e parcelas lançadas, dia a dia pelos próximos 90 dias.
        </p>
      </header>

      {estado === "carregando" && <p className="text-sm text-graphite-500">Projetando seu fluxo…</p>}
      {estado === "erro" && (
        <p className="text-sm text-danger-600">Não foi possível projetar. Tente novamente.</p>
      )}

      {estado === "sucesso" && dados && (
        <>
          <IndicatorCard
            titulo={negativo ? "Faltam para cobrir os próximos 30 dias" : "Você pode gastar até"}
            estado="sucesso"
            tom={negativo ? "critico" : "sucesso"}
            valor={formatarMoeda(Math.abs(dados.possoGastarHoje))}
            descricao={
              negativo
                ? `Saldo atual de ${formatarMoeda(dados.saldoAtual)} não cobre os vencimentos dos próximos 30 dias. Segure gastos novos até entrar receita.`
                : `Sem ficar negativo em nenhum dia dos próximos 30 dias. Saldo atual: ${formatarMoeda(dados.saldoAtual)}.`
            }
          />

          {dados.primeiroDiaNegativo && (
            <p className="rounded-xl border border-danger-500 bg-danger-50 p-4 text-sm text-graphite-700">
              ⚠️ O saldo projetado fica negativo em{" "}
              <strong>{rotuloData(dados.primeiroDiaNegativo.data)}</strong>
              {dados.primeiroDiaNegativo.causador
                ? ` ao pagar ${dados.primeiroDiaNegativo.causador.descricao} (${formatarMoeda(dados.primeiroDiaNegativo.causador.valor)})`
                : " — ele já começa negativo hoje"}
              , indo para {formatarMoeda(dados.primeiroDiaNegativo.saldoApos)}.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            {dados.horizontes.map((h) => (
              <IndicatorCard
                key={h.dias}
                titulo={`Próximos ${h.dias} dias`}
                estado="sucesso"
                tom={h.menorSaldo < 0 ? "critico" : "neutro"}
                valor={formatarMoeda(h.saldoProjetado)}
                descricao={`Saldo projetado em ${rotuloData(h.ate)}. A vencer: ${formatarMoeda(h.totalVencer)}${h.totalReceitas > 0 ? ` · Receitas lançadas: ${formatarMoeda(h.totalReceitas)}` : ""}. Menor saldo no caminho: ${formatarMoeda(h.menorSaldo)} em ${rotuloData(h.dataMenorSaldo)}.`}
              />
            ))}
          </div>

          <section aria-label="Próximos vencimentos">
            <h2 className="mb-3 text-lg font-semibold">Próximos vencimentos</h2>
            {dados.proximosVencimentos.length === 0 ? (
              <p className="text-sm text-graphite-500">
                Nenhum vencimento nos próximos 90 dias. 🎉
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-graphite-200">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-graphite-200 bg-graphite-100 text-graphite-600">
                      <th className="px-4 py-3 font-medium">Data</th>
                      <th className="px-4 py-3 font-medium">Vencimento</th>
                      <th className="px-4 py-3 font-medium">Valor</th>
                      <th className="px-4 py-3 font-medium">Saldo após pagar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.proximosVencimentos.map((evento) => (
                      <tr key={evento.id} className="border-b border-graphite-200 last:border-0">
                        <td className="px-4 py-3 whitespace-nowrap">
                          {rotuloData(evento.data)}
                          {evento.atrasado ? (
                            <span className="block text-xs font-medium text-danger-600">atrasado</span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 font-medium text-navy-700">
                          {evento.href ? (
                            <Link href={evento.href} className="underline-offset-2 hover:underline">
                              {evento.descricao}
                            </Link>
                          ) : (
                            evento.descricao
                          )}
                        </td>
                        <td className="px-4 py-3">{formatarMoeda(evento.valor)}</td>
                        <td className={`px-4 py-3 ${evento.saldoApos < 0 ? "font-medium text-danger-600" : ""}`}>
                          {formatarMoeda(evento.saldoApos)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {dados.foraDaProjecao.itens.length > 0 && (
            <section aria-label="Fora da projeção">
              <h2 className="mb-3 text-lg font-semibold">Fora da projeção</h2>
              <p className="mb-3 text-sm text-graphite-500">
                Estas parcelas não têm dia de vencimento cadastrado, então não entram na conta
                diária — mas somam {formatarMoeda(dados.foraDaProjecao.total)} por mês. Cadastre
                o dia em{" "}
                <Link href="/dividas" className="font-medium text-navy-700 underline-offset-2 hover:underline">
                  Dívidas
                </Link>{" "}
                para entrarem na projeção.
              </p>
              <ul className="flex flex-col gap-2">
                {dados.foraDaProjecao.itens.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-graphite-200 px-4 py-3 text-sm"
                  >
                    <span className="font-medium text-navy-700">
                      <Link href={item.href} className="underline-offset-2 hover:underline">
                        {item.descricao}
                      </Link>
                      {item.detalhe ? (
                        <span className="block text-xs font-normal text-graphite-500">{item.detalhe}</span>
                      ) : null}
                    </span>
                    <span>{formatarMoeda(item.valor)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="text-xs text-graphite-400">
            A projeção considera só o que já está lançado: receitas futuras cadastradas entram na
            data delas; salário e gastos variáveis ainda não lançados ficam de fora.
          </p>
        </>
      )}
    </div>
  );
}
