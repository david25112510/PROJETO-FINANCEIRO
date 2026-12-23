import { prisma } from "@/lib/prisma";
import { coletarItens } from "@/services/calendario/calendarioService";
import { somarDias } from "@/services/calendario/vencimentos";
import { calcularSaldoAtual, dataHojeBrasil } from "@/services/financeiro/saldoService";
import { projetarFluxo, type ProjecaoFluxo } from "./possoGastar";

/**
 * Projeção de fluxo de caixa dos próximos 90 dias.
 * Reaproveita a agregação do calendário de vencimentos (despesas fixas,
 * faturas, financiamento, despesas futuras; atrasados de até 90 dias) e o
 * saldo atual do dashboard. Receitas futuras já lançadas entram como
 * entrada na data delas. Dívidas sem dia de vencimento ficam fora da
 * projeção diária (sem inventar data) e são listadas à parte.
 */
export const projecaoService = {
  async projetar(userId: string): Promise<ProjecaoFluxo> {
    const hoje = dataHojeBrasil().toISOString().slice(0, 10);
    const [saldoAtual, { itens, semData }, receitas] = await Promise.all([
      calcularSaldoAtual(userId),
      coletarItens(userId, somarDias(hoje, -90), somarDias(hoje, 90), hoje),
      prisma.receita.findMany({
        where: {
          userId,
          data: {
            gt: new Date(`${hoje}T00:00:00Z`),
            lte: new Date(`${somarDias(hoje, 90)}T00:00:00Z`),
          },
        },
        orderBy: { data: "asc" },
      }),
    ]);

    return projetarFluxo({
      hoje,
      saldoAtual,
      vencimentos: itens
        .filter((i) => i.status !== "PAGO" && i.data !== null)
        .map((i) => ({
          id: i.id,
          descricao: i.descricao,
          valor: i.valor,
          data: i.data as string,
          href: i.href,
        })),
      receitasFuturas: receitas.map((r) => ({
        id: `receita:${r.id}`,
        descricao: r.descricao,
        valor: Number(r.valor),
        data: r.data.toISOString().slice(0, 10),
      })),
      semData: semData.map((i) => ({
        id: i.id,
        descricao: i.descricao,
        valor: i.valor,
        detalhe: i.detalhe,
        href: i.href,
      })),
    });
  },
};
