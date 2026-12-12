import { prisma } from "@/lib/prisma";
import { competenciaSchema, vencimentoFixo } from "@/services/despesasFixas/despesaFixaService";
import { valorFixoNoMes } from "@/services/despesasFixas/projecaoFixa";
import { calcularTabelaAmortizacao } from "@/services/financiamentos/amortizacaoService";
import { dataHojeBrasil } from "@/services/financeiro/saldoService";
import {
  competenciasDaJanela,
  filtrarAlertas,
  janelaDoMes,
  montarItem,
  ordenarItens,
  resumirItens,
  somarDias,
  type ItemVencimento,
} from "./vencimentos";

export type CalendarioMes = {
  mes: string;
  hoje: string;
  itens: ItemVencimento[];
  /** Dívidas com parcela mas sem dia de vencimento cadastrado (não inventamos data). */
  semData: ItemVencimento[];
  resumo: ReturnType<typeof resumirItens>;
  alertas: ItemVencimento[];
  proximos30Dias: ItemVencimento[];
};

const iso = (data: Date) => data.toISOString().slice(0, 10);

/**
 * Agrega vencimentos de todas as fontes em uma janela [inicio, fim] (ISO).
 * Fontes: despesas fixas ativas, faturas não pagas, parcelas de
 * financiamento, despesas futuras já lançadas. Dívidas com valorParcela
 * não têm dia de vencimento no cadastro e vão para `semData`.
 */
export async function coletarItens(userId: string, inicio: string, fim: string, hoje: string) {
  const competencias = competenciasDaJanela(inicio, fim);
  const [fixas, faturas, financiamentos, despesasFuturas, dividas] = await Promise.all([
    prisma.despesaFixa.findMany({
      where: { userId, ativo: true, inicioMes: { lte: competencias[competencias.length - 1] } },
      include: {
        pagamentos: {
          where: { competencia: { in: competencias } },
          include: { despesa: true, compra: true },
        },
      },
    }),
    prisma.fatura.findMany({
      where: {
        cartao: { userId },
        status: { not: "PAGA" },
        dataVencimento: { gte: new Date(`${inicio}T00:00:00Z`), lte: new Date(`${fim}T00:00:00Z`) },
      },
      include: { cartao: true },
    }),
    prisma.financiamento.findMany({
      where: { userId, status: "ATIVO" },
      include: { parcelasContrato: true, pagamentos: { select: { numero: true } } },
    }),
    prisma.despesa.findMany({
      where: {
        userId,
        data: { gt: new Date(`${hoje}T00:00:00Z`), gte: new Date(`${inicio}T00:00:00Z`), lte: new Date(`${fim}T00:00:00Z`) },
        pagamentoFixo: null,
        pagamentoFinanciamento: null,
        formaPagamento: { not: "PAGAMENTO_CARTAO" },
      },
      orderBy: { data: "asc" },
    }),
    prisma.divida.findMany({
      where: { userId, status: "ATIVA", valorParcela: { not: null } },
      orderBy: { valorAtual: "desc" },
    }),
  ]);

  const itens: ItemVencimento[] = [];

  for (const fixa of fixas) {
    for (const competencia of competencias) {
      if (fixa.inicioMes > competencia) continue;
      const pagamento = fixa.pagamentos.find((p) => p.competencia === competencia);
      const vencimento = iso(pagamento?.vencimento ?? vencimentoFixo(competencia, fixa.diaVencimento));
      if (vencimento < inicio || vencimento > fim) continue;
      itens.push(montarItem({
        id: `fixa:${fixa.id}:${competencia}`,
        tipo: "DESPESA_FIXA",
        descricao: fixa.descricao,
        valor: pagamento
          ? Number((pagamento.despesa ?? pagamento.compra!).valor)
          : valorFixoNoMes(fixa, competencia),
        data: vencimento,
        estimado: false,
        detalhe: pagamento ? `Competência ${competencia} paga` : `Competência ${competencia}`,
        href: "/despesas-fixas",
      }, hoje, Boolean(pagamento)));
    }
  }

  if (faturas.length) {
    const somas = await prisma.compra.groupBy({
      by: ["faturaId"],
      where: { faturaId: { in: faturas.map((f) => f.id) } },
      _sum: { valor: true },
    });
    const totalPorFatura = new Map(somas.map((s) => [s.faturaId, Number(s._sum.valor ?? 0)]));
    for (const fatura of faturas) {
      const restante = Math.round(((totalPorFatura.get(fatura.id) ?? 0) - Number(fatura.valorPago)) * 100) / 100;
      if (restante <= 0) continue;
      itens.push(montarItem({
        id: `fatura:${fatura.id}`,
        tipo: "FATURA",
        descricao: `Fatura ${fatura.cartao.nome}`,
        valor: restante,
        data: iso(fatura.dataVencimento),
        estimado: false,
        detalhe: Number(fatura.valorPago) > 0
          ? `Parcialmente paga (${fatura.status.toLowerCase().replace("_", " ")})`
          : `Fecha em ${iso(fatura.dataFechamento).split("-").reverse().join("/")}`,
        href: `/cartoes/${fatura.cartaoId}`,
      }, hoje, false));
    }
  }

  for (const financiamento of financiamentos) {
    const pagas = new Set(financiamento.pagamentos.map((p) => p.numero));
    const jaPaga = (numero: number) => numero <= financiamento.parcelasPagasAntes || pagas.has(numero);
    if (financiamento.parcelasContrato.length) {
      for (const parcela of financiamento.parcelasContrato) {
        const vencimento = iso(parcela.vencimento);
        if (vencimento < inicio || vencimento > fim || jaPaga(parcela.numero)) continue;
        itens.push(montarItem({
          id: `financiamento:${financiamento.id}:${parcela.numero}`,
          tipo: "FINANCIAMENTO",
          descricao: `${financiamento.descricao} (${parcela.numero}/${financiamento.numeroParcelas})`,
          valor: Number(parcela.valor),
          data: vencimento,
          estimado: false,
          detalhe: "Parcela do cronograma contratual",
          href: `/financiamentos/${financiamento.id}`,
        }, hoje, false));
      }
    } else {
      // Sem cronograma contratual: estima o vencimento somando meses à
      // contratação e o valor pela tabela de amortização. Marcado estimado.
      const tabela = calcularTabelaAmortizacao(
        financiamento.sistemaAmortizacao,
        Number(financiamento.valorTotal),
        Number(financiamento.taxaJurosMensal),
        financiamento.numeroParcelas,
      );
      for (const parcela of tabela) {
        if (jaPaga(parcela.numero)) continue;
        const base = financiamento.dataContratacao;
        const vencimento = iso(new Date(Date.UTC(
          base.getUTCFullYear(),
          base.getUTCMonth() + parcela.numero,
          Math.min(base.getUTCDate(), new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + parcela.numero + 1, 0)).getUTCDate()),
        )));
        if (vencimento < inicio || vencimento > fim) continue;
        itens.push(montarItem({
          id: `financiamento:${financiamento.id}:${parcela.numero}`,
          tipo: "FINANCIAMENTO",
          descricao: `${financiamento.descricao} (${parcela.numero}/${financiamento.numeroParcelas})`,
          valor: Number(financiamento.valorParcelaContratada ?? parcela.valorParcela),
          data: vencimento,
          estimado: true,
          detalhe: "Vencimento estimado a partir da contratação",
          href: `/financiamentos/${financiamento.id}`,
        }, hoje, false));
      }
    }
  }

  for (const despesa of despesasFuturas) {
    itens.push(montarItem({
      id: `despesa:${despesa.id}`,
      tipo: "DESPESA_FUTURA",
      descricao: despesa.totalParcelas && despesa.parcelaAtual
        ? `${despesa.descricao} (${despesa.parcelaAtual}/${despesa.totalParcelas})`
        : despesa.descricao,
      valor: Number(despesa.valor),
      data: iso(despesa.data),
      estimado: false,
      detalhe: "Despesa já lançada com data futura",
      href: "/despesas",
    }, hoje, false));
  }

  const semData = dividas.map((divida) => montarItem({
    id: `divida:${divida.id}`,
    tipo: "DIVIDA" as const,
    descricao: divida.descricao,
    valor: Number(divida.valorParcela),
    data: null,
    estimado: false,
    detalhe: [
      divida.credor,
      divida.parcelasRestantes ? `${divida.parcelasRestantes} parcelas restantes` : null,
      "sem dia de vencimento cadastrado",
    ].filter(Boolean).join(" · "),
    href: "/dividas",
  }, hoje, false));

  return { itens: ordenarItens(itens), semData };
}

export const calendarioService = {
  async mes(userId: string, mesInformado?: string): Promise<CalendarioMes> {
    const hoje = iso(dataHojeBrasil());
    const mes = competenciaSchema.parse(mesInformado ?? hoje.slice(0, 7));
    const { inicio, fim } = janelaDoMes(mes);
    // Alertas olham 90 dias para trás (atrasados) e 3 para frente,
    // independente do mês exibido; próximos 30 dias a partir de hoje.
    const [doMes, janelaAlertas, janela30] = await Promise.all([
      coletarItens(userId, inicio, fim, hoje),
      coletarItens(userId, somarDias(hoje, -90), somarDias(hoje, 3), hoje),
      coletarItens(userId, hoje, somarDias(hoje, 30), hoje),
    ]);
    return {
      mes,
      hoje,
      itens: doMes.itens,
      semData: doMes.semData,
      resumo: resumirItens(doMes.itens),
      alertas: filtrarAlertas(janelaAlertas.itens),
      proximos30Dias: janela30.itens.filter((i) => i.status !== "PAGO"),
    };
  },
};
