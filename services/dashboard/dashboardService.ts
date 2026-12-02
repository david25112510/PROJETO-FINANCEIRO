import { cache } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import { calcularEvolucaoFinanceira, type MesFinanceiro } from "./saudeFinanceira";
import { calcularProgressoDivida } from "@/services/dividas/progressoDivida";
import { despesaFixaService } from "@/services/despesasFixas/despesaFixaService";
import { dataHojeBrasil } from "@/services/financeiro/saldoService";

const TTL_CACHE_MS = 60_000;

export type IndicadoresDashboard = {
  despesasFixas: { previsto: number; pago: number; pendente: number; atrasadas: number; quantidade: number };
  saldoAtual: number;
  saldoMes: number;
  receitasMes: number;
  despesasMes: number;
  variacaoSaldoPercentual: number | null;
  atualizadoEm: string;
  saudeFinanceira: {
    meses: MesFinanceiro[];
    dividas: { original: number; atual: number; quantidade: number; reducao: number; percentual: number; percentualBarra: number };
  };
};

function calcularVariacaoPercentual(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return ((atual - anterior) / Math.abs(anterior)) * 100;
}

export const dashboardService = {
  async getIndicadores(userId: string): Promise<IndicadoresDashboard> {
    const hoje = dataHojeBrasil();
    const cacheKey = `dashboard:${userId}:${hoje.toISOString().slice(0, 10)}`;
    const emCache = cache.get<IndicadoresDashboard>(cacheKey);
    const fixasPromise = despesaFixaService.listar(userId, hoje.toISOString().slice(0, 7));
    if (emCache) {
      const fixas = await fixasPromise;
      return { ...emCache, saldoAtual: fixas.saldoAtual, despesasFixas: fixas.resumo };
    }

    const [
      fixas,
      historicoReceitas,
      historicoDespesas,
      historicoCompras,
      dividas,
    ] = await Promise.all([
      fixasPromise,
      prisma.receita.findMany({ where: { userId, data: { gte: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5, 1)), lt: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1)) } }, select: { data: true, valor: true } }),
      prisma.despesa.findMany({ where: { userId, data: { gte: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5, 1)), lt: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1)) } }, select: { data: true, valor: true } }),
      prisma.compra.findMany({ where: { userId, data: { gte: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5, 1)), lt: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1)) } }, select: { data: true, valor: true } }),
      prisma.divida.findMany({ where: { userId }, select: { valorOriginal: true, valorAtual: true } }),
    ]);

    // The history already contains both months; avoid six duplicate aggregate queries.
    const meses = calcularEvolucaoFinanceira(hoje,
      historicoReceitas.map(r => ({ data: r.data, valor: Number(r.valor) })),
      [...historicoDespesas, ...historicoCompras].map(r => ({ data: r.data, valor: Number(r.valor) })));
    const { receitas: receitasMes, despesas: despesasMes, saldo: saldoMes } = meses[5];
    const saldoMesAnterior = meses[4].saldo;

    const indicadores: IndicadoresDashboard = {
      despesasFixas: fixas.resumo,
      saldoAtual: fixas.saldoAtual,
      saldoMes,
      receitasMes,
      despesasMes,
      variacaoSaldoPercentual: calcularVariacaoPercentual(saldoMes, saldoMesAnterior),
      atualizadoEm: new Date().toISOString(),
      saudeFinanceira: {
        meses,
        dividas: (() => {
          const original = dividas.reduce((total, d) => total + Math.round(Number(d.valorOriginal) * 100), 0) / 100;
          const atual = dividas.reduce((total, d) => total + Math.round(Number(d.valorAtual) * 100), 0) / 100;
          return { original, atual, quantidade: dividas.length, ...calcularProgressoDivida(original, atual) };
        })(),
      },
    };

    cache.set(cacheKey, indicadores, TTL_CACHE_MS);
    return indicadores;
  },
};
