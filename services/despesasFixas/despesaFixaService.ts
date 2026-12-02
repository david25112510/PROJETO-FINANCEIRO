import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { calcularSaldoAtual, dataHojeBrasil } from "@/services/financeiro/saldoService";

import { deslocarMes, valorFixoNoMes } from "./projecaoFixa";

export const competenciaSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Informe um mês válido.");
const dinheiro = z.number().finite().positive().max(9999999999.99).multipleOf(0.01);
export const despesaFixaSchema = z.object({
  descricao: z.string().trim().min(2).max(120),
  categoriaId: z.string().min(1, "Selecione uma categoria."),
  valorPrevisto: dinheiro,
  diaVencimento: z.number().int().min(1).max(31),
  inicioMes: competenciaSchema,
  ativo: z.boolean().optional(),
  reajustePercentual: z.number().finite().min(0).max(100).multipleOf(0.01).optional(),
  primeiroReajusteMes: competenciaSchema.nullable().optional(),
  lembreteWhatsapp: z.boolean().optional(),
  lembreteDias: z.number().int().min(0).max(7).optional(),
  observacoes: z.string().trim().max(500).optional(),
});
export const pagarFixaSchema = z.object({
  competencia: competenciaSchema,
  valor: dinheiro,
  formaPagamento: z.enum(["PIX", "DEBITO", "DINHEIRO"]),
  data: z.coerce.date(),
});
export type CadastroFixa = z.infer<typeof despesaFixaSchema>;
export function vencimentoFixo(competencia: string, dia: number) {
  const [ano, mes] = competenciaSchema.parse(competencia).split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, Math.min(dia, new Date(Date.UTC(ano, mes, 0)).getUTCDate())));
}
function invalidar(userId: string) { cache.invalidatePrefix(`dashboard:${userId}`); }
async function categoriaValida(userId: string, categoriaId?: string) {
  if (categoriaId && !await prisma.categoria.findFirst({ where: { id: categoriaId, userId, tipo: "DESPESA" } })) throw new ValidationError("Selecione uma categoria de despesa da sua conta.");
}

function validarReajuste(f: { reajustePercentual: number; primeiroReajusteMes: string | null; inicioMes: string; valorPrevisto: number | { toString(): string } }) {
  if (f.reajustePercentual > 0 && (!f.primeiroReajusteMes || f.primeiroReajusteMes < f.inicioMes)) throw new ValidationError("Informe o primeiro mês de reajuste, igual ou posterior ao início da despesa.");
  const horizonte = deslocarMes(dataHojeBrasil().toISOString().slice(0, 7), 12);
  if (valorFixoNoMes({ ...f, valorPrevisto: Number(f.valorPrevisto) }, horizonte) > 9999999999.99) throw new ValidationError("O reajuste projetado ultrapassa o valor máximo. Revise o valor-base e o primeiro reajuste.");
}

export const despesaFixaService = {
  async prever(userId: string) {
    const inicio = dataHojeBrasil().toISOString().slice(0, 7);
    const fim = deslocarMes(inicio, 11);
    const fixas = await prisma.despesaFixa.findMany({ where: { userId }, include: { pagamentos: { where: { competencia: { gte: inicio, lte: fim } }, include: { despesa: true } } } });
    const meses = Array.from({ length: 12 }, (_, i) => {
      const competencia = deslocarMes(inicio, i);
      let previsto = 0, pago = 0, pendente = 0;
      for (const f of fixas) {
        const p = f.pagamentos.find(p => p.competencia === competencia);
        if (!p && (!f.ativo || f.inicioMes > competencia)) continue;
        previsto += Math.round((p ? Number(p.valorPrevisto) : valorFixoNoMes(f, competencia)) * 100);
        if (p) pago += Math.round(Number(p.despesa.valor) * 100);
        else pendente += Math.round(valorFixoNoMes(f, competencia) * 100);
      }
      return { competencia, previsto: previsto / 100, pago: pago / 100, pendente: pendente / 100 };
    });
    return { meses, total: meses.reduce((s, m) => s + Math.round(m.previsto * 100), 0) / 100 };
  },
  async listar(userId: string, mes: string) {
    const competencia = competenciaSchema.parse(mes);
    const hoje = dataHojeBrasil();
    const [fixas, saldoAtual] = await Promise.all([prisma.despesaFixa.findMany({
      where: { userId }, include: { categoria: true, lembretes: { where: { competencia } }, pagamentos: { where: { competencia }, include: { despesa: { include: { categoria: true } } } } },
      orderBy: [{ diaVencimento: "asc" }, { descricao: "asc" }],
    }), calcularSaldoAtual(userId)]);
    const itens = fixas.map(f => {
      const p = f.pagamentos[0];
      const vencimento = p?.vencimento ?? vencimentoFixo(competencia, f.diaVencimento);
      const status = p ? "PAGA" : !f.ativo ? "PAUSADA" : f.inicioMes > competencia ? "FUTURA" : vencimento < hoje ? "ATRASADA" : "PENDENTE";
      return {
        id: f.id, grupoOrcamento: f.grupoOrcamento, descricao: p?.despesa.descricao.replace(/^Despesa fixa — /, "") ?? f.descricao,
        cadastro: { descricao: f.descricao, categoriaId: f.categoriaId, valorPrevisto: Number(f.valorPrevisto), diaVencimento: f.diaVencimento, inicioMes: f.inicioMes, ativo: f.ativo, observacoes: f.observacoes ?? "", reajustePercentual: Number(f.reajustePercentual), primeiroReajusteMes: f.primeiroReajusteMes, lembreteWhatsapp: f.lembreteWhatsapp, lembreteDias: f.lembreteDias },
        lembrete: f.lembretes[0] ? { status: f.lembretes[0].status, enviadoEm: f.lembretes[0].enviadoEm?.toISOString() ?? null } : null,
        categoria: p ? p.despesa.categoria : f.categoria,
        valorPrevisto: p ? Number(p.valorPrevisto) : valorFixoNoMes(f, competencia), vencimento: vencimento.toISOString().slice(0, 10), status,
        pagamento: p ? { id: p.id, valor: Number(p.despesa.valor), data: p.despesa.data.toISOString().slice(0, 10), formaPagamento: p.despesa.formaPagamento } : null,
      };
    });
    const consideradas = itens.filter(i => !["PAUSADA", "FUTURA"].includes(i.status));
    const somar = (valores: number[]) => valores.reduce((s, v) => s + Math.round(v * 100), 0) / 100;
    const resumo = {
      previsto: somar(consideradas.map(i => i.valorPrevisto)),
      pago: somar(consideradas.map(i => i.pagamento?.valor ?? 0)),
      pendente: somar(consideradas.filter(i => !i.pagamento).map(i => i.valorPrevisto)),
      atrasadas: consideradas.filter(i => i.status === "ATRASADA").length,
      quantidade: consideradas.length,
    };
    return { competencia, itens, resumo, saldoAtual };
  },
  async criar(userId: string, input: CadastroFixa) {
    const dados = despesaFixaSchema.parse(input);
    await categoriaValida(userId, dados.categoriaId);
    validarReajuste({ reajustePercentual: 0, primeiroReajusteMes: null, ...dados });
    const criada = await prisma.$transaction(async tx => {
      const f = await tx.despesaFixa.create({ data: { userId, ...dados } });
      await tx.auditLog.create({ data: { userId, action: "CREATE", entity: "DespesaFixa", entityId: f.id } });
      return f;
    });
    invalidar(userId);
    return { ...criada, valorPrevisto: Number(criada.valorPrevisto) };
  },
  async atualizar(id: string, userId: string, input: Partial<CadastroFixa>) {
    const dados = despesaFixaSchema.partial().parse(input);
    await categoriaValida(userId, dados.categoriaId);
    const atualizada = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM despesas_fixas WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      const anterior = await tx.despesaFixa.findFirst({ where: { id, userId } });
      if (!anterior) throw new NotFoundError("Despesa fixa não encontrada.");
      validarReajuste({ ...anterior, reajustePercentual: Number(anterior.reajustePercentual), ...dados });
      const f = await tx.despesaFixa.update({ where: { id }, data: dados });
      await tx.auditLog.create({ data: { userId, action: "UPDATE", entity: "DespesaFixa", entityId: id } });
      return f;
    });
    invalidar(userId);
    return { ...atualizada, valorPrevisto: Number(atualizada.valorPrevisto) };
  },
  async pagar(id: string, userId: string, input: z.infer<typeof pagarFixaSchema>) {
    const dados = pagarFixaSchema.parse(input);
    if (dados.data > dataHojeBrasil()) throw new ValidationError("A data do pagamento não pode estar no futuro.");
    const resultado = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM despesas_fixas WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      const f = await tx.despesaFixa.findFirst({ where: { id, userId } });
      if (!f) throw new NotFoundError("Despesa fixa não encontrada.");
      const anterior = await tx.pagamentoDespesaFixa.findUnique({ where: { despesaFixaId_competencia: { despesaFixaId: id, competencia: dados.competencia } }, include: { despesa: true } });
      if (anterior) {
        if (!anterior.despesa.valor.equals(dados.valor)) throw new ConflictError("Esta despesa já foi paga neste mês. Estorne o pagamento antes de corrigir o valor.");
        return { id: anterior.id, jaPago: true };
      }
      if (!f.ativo || dados.competencia < f.inicioMes) throw new ValidationError("Esta despesa não está prevista para o mês selecionado.");
      const despesa = await tx.despesa.create({ data: { userId, categoriaId: f.categoriaId, descricao: `Despesa fixa — ${f.descricao}`, valor: dados.valor, data: dados.data, formaPagamento: dados.formaPagamento, observacoes: `Competência ${dados.competencia}` } });
      const pagamento = await tx.pagamentoDespesaFixa.create({ data: { despesaFixaId: id, competencia: dados.competencia, valorPrevisto: valorFixoNoMes(f, dados.competencia), vencimento: vencimentoFixo(dados.competencia, f.diaVencimento), despesaId: despesa.id } });
      await tx.auditLog.create({ data: { userId, action: "PAGAMENTO", entity: "DespesaFixa", entityId: id, metadata: { competencia: dados.competencia, valor: dados.valor, despesaId: despesa.id } } });
      return { id: pagamento.id, jaPago: false };
    });
    invalidar(userId);
    return resultado;
  },
  async estornar(id: string, userId: string, mes: string) {
    const competencia = competenciaSchema.parse(mes);
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM despesas_fixas WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
      if (!await tx.despesaFixa.findFirst({ where: { id, userId } })) throw new NotFoundError("Despesa fixa não encontrada.");
      const p = await tx.pagamentoDespesaFixa.findUnique({ where: { despesaFixaId_competencia: { despesaFixaId: id, competencia } }, include: { despesa: true } });
      if (!p) throw new NotFoundError("Pagamento não encontrado.");
      await tx.pagamentoDespesaFixa.delete({ where: { id: p.id } });
      await tx.despesa.delete({ where: { id: p.despesaId } });
      await tx.auditLog.create({ data: { userId, action: "ESTORNO", entity: "DespesaFixa", entityId: id, metadata: { competencia, valor: Number(p.despesa.valor) } } });
    });
    invalidar(userId);
  },
};
