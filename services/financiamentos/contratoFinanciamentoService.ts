import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { cache } from "@/lib/cache";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { regraAtrasoSchema } from "./encargosFinanciamento";

const dinheiro = z.number().finite().positive().max(9999999999.99).multipleOf(0.01);
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
export const dadosContratoSchema = z.object({
  encargosAtraso: regraAtrasoSchema.optional(),
  credor: z.string().max(120), operacao: z.string().max(60), contratoCarne: z.string().max(60),
  valorVeiculo: dinheiro, entrada: dinheiro, valorLiberado: dinheiro,
  seguro: dinheiro, registro: dinheiro, avaliacao: dinheiro, iof: dinheiro,
  taxaAnual: z.number().nonnegative(), taxaDiaria: z.number().nonnegative(),
  cetMensal: z.number().nonnegative(), cetAnual: z.number().nonnegative(),
  primeiroVencimentoOriginal: data, ultimoVencimentoOriginal: data,
  fonte: z.string().max(200), observacaoVencimentos: z.string().max(400),
});
const importarSchema = z.object({
  descricao: z.string().min(2).max(120), valorTotal: dinheiro,
  taxaJurosMensal: z.number().nonnegative().max(100), numeroParcelas: z.number().int().min(1).max(600),
  dataContratacao: data, parcelasPagasAntes: z.number().int().nonnegative(), valorParcelaContratada: dinheiro,
  dadosContrato: dadosContratoSchema,
  parcelas: z.array(z.object({ numero: z.number().int().min(1).max(600), valor: dinheiro, vencimento: data })).max(600),
});

/** Importação administrativa de dados conferidos; não cria nem modifica saídas de caixa. */
export async function importarContratoFinanciamento(id: string, userId: string, versaoEsperada: string, input: z.infer<typeof importarSchema>) {
  const d = importarSchema.parse(input);
  if (d.parcelasPagasAntes > d.numeroParcelas) throw new ValidationError("Histórico excede o total de parcelas.");
  const numeros = new Set(d.parcelas.map(p => p.numero));
  if (numeros.size !== d.parcelas.length || d.parcelas.some(p => p.numero > d.numeroParcelas)) throw new ValidationError("Cronograma contém parcelas inválidas ou duplicadas.");
  for (let n = d.parcelasPagasAntes + 1; n <= d.numeroParcelas; n++) if (!numeros.has(n)) throw new ValidationError("Cronograma incompleto para as parcelas restantes.");
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM financiamentos WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
    const f = await tx.financiamento.findFirst({ where: { id, userId }, include: { pagamentos: true } });
    if (!f) throw new NotFoundError("Financiamento não encontrado.");
    if (f.updatedAt.toISOString() !== versaoEsperada) throw new ConflictError("O financiamento mudou durante a conferência. Releia antes de importar.");
    if (f.pagamentos.some(p => p.numero > d.numeroParcelas)) throw new ValidationError("Há pagamento fora do cronograma informado.");
    const { parcelas, ...cadastro } = d;
    const pagos = d.parcelasPagasAntes + f.pagamentos.filter(p => p.numero > d.parcelasPagasAntes).length;
    await tx.financiamento.update({ where: { id }, data: { ...cadastro, dataContratacao: new Date(d.dataContratacao + "T00:00:00Z"), status: pagos === d.numeroParcelas ? "QUITADO" : "ATIVO" } });
    await tx.parcelaContratoFinanciamento.deleteMany({ where: { financiamentoId: id } });
    await tx.parcelaContratoFinanciamento.createMany({ data: parcelas.map(p => ({ ...p, financiamentoId: id, vencimento: new Date(p.vencimento + "T00:00:00Z") })) });
    await tx.auditLog.create({ data: { userId, action: "IMPORTACAO", entity: "Financiamento", entityId: id, metadata: { origem: d.dadosContrato.fonte, parcelasPagasAntes: d.parcelasPagasAntes, quantidadeParcelasImportadas: parcelas.length, semMovimentacaoCaixa: true, anterior: { valorTotal: String(f.valorTotal), dataContratacao: f.dataContratacao.toISOString(), parcelasPagasAntes: f.parcelasPagasAntes } } } });
  });
  cache.invalidatePrefix(`dashboard:${userId}`);
}
