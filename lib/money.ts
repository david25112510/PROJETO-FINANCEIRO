import { z } from "zod";

/** Valores compatíveis com Decimal(12, 2), sem arredondamento silencioso. */
export const valorMonetarioSchema = z.number().finite()
  .min(0, "O valor não pode ser negativo.")
  .max(9999999999.99, "O valor ultrapassa o limite permitido.")
  .multipleOf(0.01, "Informe no máximo duas casas decimais.");

export const valorPositivoSchema = valorMonetarioSchema.positive("O valor deve ser maior que zero.");
