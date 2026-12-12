"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { IndicatorCard } from "@/components/ui/IndicatorCard";
import type { ApiResponse } from "@/lib/api-response";
import { formatarMoeda } from "@/lib/format";
import type {
  ComparativoQuitacao,
  EstrategiaQuitacao,
  ResultadoEstrategia,
} from "@/services/dividas/simuladorQuitacao";

const ROTULOS: Record<EstrategiaQuitacao, { titulo: string; explicacao: string }> = {
  AVALANCHE: {
    titulo: "Avalanche",
    explicacao: "O extra ataca primeiro a dívida de maior taxa. É a que paga menos juros.",
  },
  BOLA_DE_NEVE: {
    titulo: "Bola de neve",
    explicacao: "O extra ataca primeiro a dívida de menor saldo. Quita dívidas mais cedo.",
  },
  SO_MINIMO: {
    titulo: "Só o mínimo",
    explicacao: "Referência: pagando só a parcela mínima de cada dívida, sem extra.",
  },
};

function rotuloMes(data: string | null): string {
  if (!data) return "não quita em 50 anos";
  const nome = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${data}-01T00:00:00Z`));
  return nome;
}

function CardEstrategia({
  resultado,
  economiaVsMinimo,
  destaque,
}: {
  resultado: ResultadoEstrategia;
  economiaVsMinimo: number | null;
  destaque: boolean;
}) {
  const rotulo = ROTULOS[resultado.estrategia];
  const descricao = [
    rotulo.explicacao,
    resultado.totalJuros !== null && resultado.totalPago !== null
      ? `Juros totais: ${formatarMoeda(resultado.totalJuros)} · Total pago: ${formatarMoeda(resultado.totalPago)}`
      : "Pagando só a parcela mínima, alguma dívida não quita: a parcela não cobre nem os juros do mês e o saldo cresce. Confira a taxa cadastrada dessa dívida.",
    economiaVsMinimo !== null && economiaVsMinimo > 0
      ? `Economiza ${formatarMoeda(economiaVsMinimo)} de juros vs. só o mínimo.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <IndicatorCard
      titulo={`${rotulo.titulo} — livre de dívidas em`}
      estado="sucesso"
      tom={destaque ? "sucesso" : "neutro"}
      valor={rotuloMes(resultado.dataLivre)}
      descricao={descricao}
    />
  );
}

export function SimuladorQuitacaoPage() {
  const [extra, setExtra] = useState("1000");
  const [dados, setDados] = useState<ComparativoQuitacao | null>(null);
  const [estado, setEstado] = useState<"carregando" | "sucesso" | "erro">("carregando");
  const [erroExtra, setErroExtra] = useState<string | undefined>(undefined);

  const carregar = (valor: number) => {
    fetch(`/api/v1/dividas/simulacao?extra=${valor}`)
      .then(async (res) => {
        const body: ApiResponse<ComparativoQuitacao> = await res.json();
        if (!body.sucesso || !body.dados) { setEstado("erro"); return; }
        setDados(body.dados);
        setEstado("sucesso");
      })
      .catch(() => setEstado("erro"));
  };

  useEffect(() => {
    carregar(1000);
  }, []);

  const simular = () => {
    const valor = Number(extra.replace(",", "."));
    if (!Number.isFinite(valor) || valor < 0) {
      setErroExtra("Informe um valor maior ou igual a zero.");
      return;
    }
    setErroExtra(undefined);
    setEstado("carregando");
    carregar(valor);
  };

  const estrategias = dados?.estrategias;
  const empate =
    estrategias !== undefined &&
    estrategias.AVALANCHE.totalJuros === estrategias.BOLA_DE_NEVE.totalJuros;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-aqua-600">Planejamento</p>
        <h1 className="mt-1 text-2xl font-semibold">Simulador de quitação</h1>
        <p className="mt-1 text-sm text-graphite-500">
          Quanto sobra por mês além das parcelas? Veja quando cada dívida morre e quanto de
          juros você economiza em cada estratégia.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <FormField
          label="Sobra por mês para amortizar (R$)"
          type="number"
          min="0"
          step="50"
          inputMode="decimal"
          value={extra}
          error={erroExtra}
          onChange={(e) => setExtra(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") simular(); }}
        />
        <Button onClick={simular}>Simular</Button>
      </div>

      {estado === "carregando" && <p className="text-sm text-graphite-500">Simulando…</p>}
      {estado === "erro" && (
        <p className="text-sm text-danger-600">Não foi possível simular. Tente novamente.</p>
      )}

      {estado === "sucesso" && dados && estrategias && (
        <>
          {dados.totalDividas === 0 ? (
            <p className="text-sm text-graphite-500">
              Nenhuma dívida ativa cadastrada. Cadastre suas dívidas em{" "}
              <Link href="/dividas" className="font-medium text-navy-700 underline-offset-2 hover:underline">
                Dívidas
              </Link>{" "}
              para simular a quitação.
            </p>
          ) : (
            <>
              <p className="text-sm text-graphite-500">
                {dados.totalDividas} dívida{dados.totalDividas === 1 ? "" : "s"} ativa
                {dados.totalDividas === 1 ? "" : "s"} somando {formatarMoeda(dados.saldoTotal)},
                com {formatarMoeda(dados.extra)} de extra por mês.
              </p>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <CardEstrategia
                  resultado={estrategias.AVALANCHE}
                  economiaVsMinimo={dados.economiaJuros.avalancheVsMinimo}
                  destaque={!empate}
                />
                <CardEstrategia
                  resultado={estrategias.BOLA_DE_NEVE}
                  economiaVsMinimo={dados.economiaJuros.bolaDeNeveVsMinimo}
                  destaque={false}
                />
                <CardEstrategia
                  resultado={estrategias.SO_MINIMO}
                  economiaVsMinimo={null}
                  destaque={false}
                />
              </div>

              {dados.taxasIguais && (
                <p className="rounded-xl border border-warning-500 bg-warning-50 p-4 text-sm text-graphite-700">
                  Todas as suas dívidas estão cadastradas com a mesma taxa de juros, então
                  avalanche e bola de neve empatam nesta simulação. Se as taxas reais forem
                  diferentes (cheque especial e cartão costumam ser bem mais caros que uma
                  renegociação), atualize a taxa de cada dívida em{" "}
                  <Link href="/dividas" className="font-medium text-navy-700 underline-offset-2 hover:underline">
                    Dívidas
                  </Link>{" "}
                  para o comparativo ficar fiel à realidade.
                </p>
              )}

              <section aria-label="Quando cada dívida quita">
                <h2 className="mb-3 text-lg font-semibold">Quando cada dívida quita</h2>
                <div className="overflow-x-auto rounded-xl border border-graphite-200">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-graphite-200 bg-graphite-100 text-graphite-600">
                        <th className="px-4 py-3 font-medium">Dívida</th>
                        <th className="px-4 py-3 font-medium">Saldo</th>
                        <th className="px-4 py-3 font-medium">Taxa/mês</th>
                        <th className="px-4 py-3 font-medium">Parcela mínima</th>
                        <th className="px-4 py-3 font-medium">Avalanche</th>
                        <th className="px-4 py-3 font-medium">Bola de neve</th>
                        <th className="px-4 py-3 font-medium">Só o mínimo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estrategias.AVALANCHE.dividas.map((divida) => {
                        const bola = estrategias.BOLA_DE_NEVE.dividas.find((d) => d.id === divida.id);
                        const minimo = estrategias.SO_MINIMO.dividas.find((d) => d.id === divida.id);
                        return (
                          <tr key={divida.id} className="border-b border-graphite-200 last:border-0">
                            <td className="px-4 py-3 font-medium text-navy-700">
                              {divida.descricao}
                              {divida.credor ? (
                                <span className="block text-xs font-normal text-graphite-500">{divida.credor}</span>
                              ) : null}
                            </td>
                            <td className="px-4 py-3">{formatarMoeda(divida.saldoInicial)}</td>
                            <td className="px-4 py-3">{divida.taxaMensal.toLocaleString("pt-BR")}%</td>
                            <td className="px-4 py-3">
                              {formatarMoeda(divida.parcelaMinima)}
                              {divida.minimoEstimado ? (
                                <span className="block text-xs text-graphite-500">estimada</span>
                              ) : null}
                              {divida.parcelaMenorQueJuros ? (
                                <span className="block text-xs font-medium text-danger-600">
                                  menor que os juros do mês
                                </span>
                              ) : null}
                            </td>
                            <td className="px-4 py-3 capitalize">{rotuloMes(divida.dataQuitacao)}</td>
                            <td className="px-4 py-3 capitalize">{rotuloMes(bola?.dataQuitacao ?? null)}</td>
                            <td className="px-4 py-3 capitalize">{rotuloMes(minimo?.dataQuitacao ?? null)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-graphite-500">
                  Como funciona: todo mês cada dívida rende juros sobre o saldo, paga-se a
                  parcela mínima de todas e o extra inteiro vai para a dívida-alvo da
                  estratégia. Quando uma dívida quita, a parcela dela soma ao extra dos meses
                  seguintes.
                  {dados.usaMinimoEstimado
                    ? " Dívidas sem parcela cadastrada usam um pagamento mínimo estimado de juros do mês + 1% do saldo (amortização mínima de R$ 10) — cadastre a parcela real para uma projeção mais fiel."
                    : ""}
                  {" "}A simulação não considera multas, descontos de negociação nem mudanças
                  de taxa; o resultado depende das taxas cadastradas.
                </p>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
