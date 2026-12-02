import { Prisma } from "@prisma/client";
import { z } from "zod";

export const dataPagamentoSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, "Data inválida.");
export const regraAtrasoSchema = z.object({
  multaFixa: z.number().finite().min(0).max(9999999999.99).multipleOf(0.01),
  jurosPor30Dias: z.number().finite().min(0).max(100),
  fonte: z.string().min(1).max(200),
});

/** Estimativa simples proporcional aos dias corridos, conforme taxa por 30 dias do carnê. */
export function calcularEncargosFinanciamento(valorOriginal: number, vencimento: string | null, dataPagamento: string, regra: z.infer<typeof regraAtrasoSchema> | null) {
  dataPagamentoSchema.parse(dataPagamento);
  if (vencimento) dataPagamentoSchema.parse(vencimento);
  const diasAtraso = vencimento ? Math.max(0, Math.round((Date.parse(dataPagamento) - Date.parse(vencimento)) / 86400000)) : 0;
  const configurado = Boolean(vencimento && regra);
  const juros = configurado && diasAtraso > 0 ? new Prisma.Decimal(valorOriginal).mul(regra!.jurosPor30Dias).div(100).mul(diasAtraso).div(30).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber() : 0;
  const multa = configurado && diasAtraso > 0 ? regra!.multaFixa : 0;
  return { valorOriginal, vencimento, dataPagamento, diasAtraso, juros, multa,
    total: new Prisma.Decimal(valorOriginal).plus(juros).plus(multa).toNumber(),
    configurado, jurosPor30Dias: regra?.jurosPor30Dias ?? null, fonte: regra?.fonte ?? null };
}
