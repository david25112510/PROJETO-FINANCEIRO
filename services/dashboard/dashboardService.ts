import { receitaRepository } from "@/repositories/receitaRepository";
import { despesaRepository } from "@/repositories/despesaRepository";
import { compraRepository } from "@/repositories/compraRepository";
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

function inicioDoMes(data: Date): Date {
  return new Date(data.getFullYear(), data.getMonth(), 1);
}

function fimDoMes(data: Date): Date {
  return new Date(data.getFullYear(), data.getMonth() + 1, 0, 23, 59, 59, 999);
}

function mesAnterior(data: Date): Date {
  return new Date(data.getFullYear(), data.getMonth() - 1, 1);
}

function calcularVariacaoPercentual(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return ((atual - anterior) / Math.abs(anterior)) * 100;
}

export const dashboardService = {
  async getIndicadores(userId: string): Promise<IndicadoresDashboard> {
    const cacheKey = `dashboard:${userId}:resumo`;
    const emCache = cache.get<IndicadoresDashboard>(cacheKey);
    const fixas = await despesaFixaService.listar(userId, dataHojeBrasil().toISOString().slice(0, 7));
    if (emCache) return { ...emCache, saldoAtual: fixas.saldoAtual, despesasFixas: fixas.resumo };

    const hoje = new Date();
    const inicioAtual = inicioDoMes(hoje);
    const fimAtual = fimDoMes(hoje);
    const inicioAnterior = inicioDoMes(mesAnterior(hoje));
    const fimAnterior = fimDoMes(mesAnterior(hoje));

    const [
      receitasMes,
      despesasDiretasMes,
      comprasMes,
      receitasMesAnterior,
      despesasDiretasMesAnterior,
      comprasMesAnterior,
      historicoReceitas,
      historicoDespesas,
      historicoCompras,
      dividas,
    ] = await Promise.all([
      receitaRepository.somaPorPeriodo(userId, inicioAtual, fimAtual),
      despesaRepository.somaPorPeriodo(userId, inicioAtual, fimAtual),
      compraRepository.somaPorPeriodo(userId, inicioAtual, fimAtual),
      receitaRepository.somaPorPeriodo(userId, inicioAnterior, fimAnterior),
      despesaRepository.somaPorPeriodo(userId, inicioAnterior, fimAnterior),
      compraRepository.somaPorPeriodo(userId, inicioAnterior, fimAnterior),
      prisma.receita.findMany({ where: { userId, data: { gte: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5, 1)), lt: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1)) } }, select: { data: true, valor: true } }),
      prisma.despesa.findMany({ where: { userId, data: { gte: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5, 1)), lt: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1)) } }, select: { data: true, valor: true } }),
      prisma.compra.findMany({ where: { userId, data: { gte: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5, 1)), lt: new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1)) } }, select: { data: true, valor: true } }),
      prisma.divida.findMany({ where: { userId }, select: { valorOriginal: true, valorAtual: true } }),
    ]);

    const despesasMes = despesasDiretasMes + comprasMes;
    const despesasMesAnterior = despesasDiretasMesAnterior + comprasMesAnterior;
    const saldoMes = receitasMes - despesasMes;
    const saldoMesAnterior = receitasMesAnterior - despesasMesAnterior;

    const indicadores: IndicadoresDashboard = {
      despesasFixas: fixas.resumo,
      saldoAtual: fixas.saldoAtual,
      saldoMes,
      receitasMes,
      despesasMes,
      variacaoSaldoPercentual: calcularVariacaoPercentual(saldoMes, saldoMesAnterior),
      atualizadoEm: new Date().toISOString(),
      saudeFinanceira: {
        meses: calcularEvolucaoFinanceira(hoje, historicoReceitas.map(r => ({ data: r.data, valor: Number(r.valor) })), [...historicoDespesas, ...historicoCompras].map(r => ({ data: r.data, valor: Number(r.valor) }))),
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
