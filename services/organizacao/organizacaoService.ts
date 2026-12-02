import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/errors";
import { dataHojeBrasil, calcularSaldoAtual } from "@/services/financeiro/saldoService";
import { despesaFixaService, competenciaSchema } from "@/services/despesasFixas/despesaFixaService";
import { GRUPOS, NOMES, limites503020, sugerirGrupo, type Grupo } from "./orcamento";

type Tipo = "DESPESA" | "COMPRA" | "FIXA" | "FINANCIAMENTO";
type Item = { id: string; tipo: Tipo; descricao: string; categoria: string; valor: number; data: string; previsto: boolean; grupo: Grupo; origem: string };
type Categoria = { nome: string; grupoOrcamento: Grupo | null } | null;
function classificar(proprio: Grupo | null, categoria: Categoria, padrao?: Grupo) {
  if (proprio) return { grupo: proprio, origem: "Definido no lançamento" };
  if (categoria?.grupoOrcamento) return { grupo: categoria.grupoOrcamento, origem: "Definido na categoria" };
  if (padrao) return { grupo: padrao, origem: "Regra do módulo" };
  const grupo = sugerirGrupo(categoria?.nome ?? "");
  return { grupo, origem: grupo === "SEM_GRUPO" ? "Revisão necessária" : "Sugerido pela categoria" };
}
const centavos = (v: { toString(): string } | number) => Math.round(Number(v) * 100);
export const classificacaoSchema = z.object({ tipo: z.enum(["CATEGORIA", "DESPESA", "COMPRA", "FIXA", "FINANCIAMENTO"]), id: z.string().min(1), grupo: z.enum(["NECESSIDADES", "DESEJOS", "PRIORIDADES", "SEM_GRUPO"]).nullable() });

export const organizacaoService = {
  async painel(userId: string, mes: string) {
    competenciaSchema.parse(mes);
    const inicio = new Date(mes + "-01T00:00:00Z");
    const fim = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 1));
    const hoje = dataHojeBrasil();
    const periodo = { gte: inicio, lt: fim };
    const [receitas, despesas, compras, fixas, cadastrosFixas, financiamentos, categorias, saldoAtual] = await Promise.all([
      prisma.receita.findMany({ where: { userId, data: periodo }, select: { valor: true, data: true } }),
      prisma.despesa.findMany({ where: { userId, data: periodo }, include: { categoria: true, pagamentoFinanciamento: { include: { financiamento: true } }, pagamentoFixo: { include: { despesaFixa: true } } } }),
      prisma.compra.findMany({ where: { userId, data: periodo }, include: { categoria: true } }),
      despesaFixaService.listar(userId, mes),
      prisma.despesaFixa.findMany({ where: { userId }, include: { categoria: true } }),
      prisma.financiamento.findMany({ where: { userId, status: "ATIVO" }, include: { parcelasContrato: { where: { vencimento: periodo } }, pagamentos: { select: { numero: true } } } }),
      prisma.categoria.findMany({ where: { userId, tipo: "DESPESA" }, orderBy: { nome: "asc" } }),
      calcularSaldoAtual(userId),
    ]);
    const renda = receitas.filter(r => r.data <= hoje).reduce((s, r) => s + centavos(r.valor), 0);
    const receitasFuturas = receitas.filter(r => r.data > hoje).reduce((s, r) => s + centavos(r.valor), 0);
    const itens: Item[] = despesas.map(d => {
      const financiamento = d.pagamentoFinanciamento?.financiamento;
      const fixa = d.pagamentoFixo?.despesaFixa;
      return { id: d.id, tipo: "DESPESA", descricao: d.descricao, categoria: d.categoria?.nome ?? (financiamento ? "Financiamento" : "Sem categoria"), valor: Number(d.valor), data: d.data.toISOString().slice(0, 10), previsto: d.data > hoje, ...classificar(d.grupoOrcamento ?? financiamento?.grupoOrcamento ?? fixa?.grupoOrcamento ?? null, d.categoria, financiamento ? "PRIORIDADES" : undefined) };
    });
    for (const c of compras) itens.push({ id: c.id, tipo: "COMPRA", descricao: c.descricao + (c.totalParcelas ? ` (${c.parcelaAtual}/${c.totalParcelas})` : ""), categoria: c.categoria?.nome ?? "Sem categoria", valor: Number(c.valor), data: c.data.toISOString().slice(0, 10), previsto: c.data > hoje, ...classificar(c.grupoOrcamento, c.categoria) });
    for (const f of fixas.itens.filter(f => ["PENDENTE", "ATRASADA"].includes(f.status))) {
      const cadastro = cadastrosFixas.find(c => c.id === f.id)!;
      itens.push({ id: f.id, tipo: "FIXA", descricao: f.descricao, categoria: cadastro.categoria?.nome ?? "Sem categoria", valor: f.valorPrevisto, data: f.vencimento, previsto: true, ...classificar(cadastro.grupoOrcamento, cadastro.categoria) });
    }
    for (const f of financiamentos) for (const p of f.parcelasContrato) {
      if (p.numero <= f.parcelasPagasAntes || f.pagamentos.some(pg => pg.numero === p.numero)) continue;
      itens.push({ id: f.id, tipo: "FINANCIAMENTO", descricao: `${f.descricao} (${p.numero}/${f.numeroParcelas})`, categoria: "Financiamento", valor: Number(p.valor), data: p.vencimento.toISOString().slice(0, 10), previsto: true, ...classificar(f.grupoOrcamento, null, "PRIORIDADES") });
    }
    const limites = limites503020(renda);
    const grupos = GRUPOS.map((grupo, i) => {
      const lista = itens.filter(item => item.grupo === grupo);
      const realizado = lista.filter(i => !i.previsto).reduce((s, i) => s + centavos(i.valor), 0);
      const previsto = lista.filter(i => i.previsto).reduce((s, i) => s + centavos(i.valor), 0);
      return { grupo, nome: NOMES[grupo], percentual: [50, 30, 20][i], limite: limites[grupo] / 100, realizado: realizado / 100, previsto: previsto / 100, comprometido: (realizado + previsto) / 100, restante: (limites[grupo] - realizado - previsto) / 100, percentualRenda: renda ? (realizado + previsto) / renda * 100 : null };
    });
    return { mes, renda: renda / 100, receitasFuturas: receitasFuturas / 100, saldoAtual, grupos,
      semClassificacao: itens.filter(i => i.grupo === "SEM_GRUPO").reduce((s, i) => s + centavos(i.valor), 0) / 100,
      totalComprometido: itens.reduce((s, i) => s + centavos(i.valor), 0) / 100,
      sugestoesPendentes: itens.filter(i => i.origem === "Sugerido pela categoria").length,
      financiamentosSemCronograma: financiamentos.filter(f => !f.valorParcelaContratada).length,
      itens: itens.sort((a, b) => a.data.localeCompare(b.data) || a.descricao.localeCompare(b.descricao)),
      categorias: categorias.map(c => ({ id: c.id, nome: c.nome, grupo: c.grupoOrcamento, sugestao: sugerirGrupo(c.nome) })),
    };
  },
  async classificar(userId: string, input: z.infer<typeof classificacaoSchema>) {
    const d = classificacaoSchema.parse(input);
    await prisma.$transaction(async tx => {
      const where = { id: d.id, userId };
      const data = { grupoOrcamento: d.grupo };
      const r = d.tipo === "CATEGORIA" ? await tx.categoria.updateMany({ where: { ...where, tipo: "DESPESA" }, data })
        : d.tipo === "DESPESA" ? await tx.despesa.updateMany({ where, data })
        : d.tipo === "COMPRA" ? await tx.compra.updateMany({ where, data })
        : d.tipo === "FIXA" ? await tx.despesaFixa.updateMany({ where, data })
        : await tx.financiamento.updateMany({ where, data });
      if (!r.count) throw new NotFoundError("Registro não encontrado na sua conta.");
      await tx.auditLog.create({ data: { userId, action: "CLASSIFICACAO_ORCAMENTO", entity: d.tipo, entityId: d.id, metadata: { grupo: d.grupo } } });
    });
  },
};
