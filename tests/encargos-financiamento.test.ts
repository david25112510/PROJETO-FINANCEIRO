import assert from "node:assert/strict";
import { it } from "node:test";
import { calcularEncargosFinanciamento } from "@/services/financiamentos/encargosFinanciamento";

it("encargos: multa única, juros proporcionais, centavos e data sem atraso", () => {
  const regra = { multaFixa: 24.88, jurosPor30Dias: 3.73, fonte: "Carnê" };
  const c = calcularEncargosFinanciamento(1244.17, "2026-11-16", "2026-12-02", regra);
  assert.equal(c.diasAtraso, 16); assert.equal(c.juros, 24.75); assert.equal(c.multa, 24.88); assert.equal(c.total, 1293.80);
  assert.equal(calcularEncargosFinanciamento(1244.17, "2026-11-16", "2026-11-16", regra).total, 1244.17);
  assert.equal(calcularEncargosFinanciamento(1244.17, "2026-11-16", "2026-11-15", regra).multa, 0);
  assert.equal(calcularEncargosFinanciamento(100, "2026-12-31", "2027-01-01", { ...regra, multaFixa: 2, jurosPor30Dias: 3 }).total, 102.10);
  assert.equal(calcularEncargosFinanciamento(100, "2028-02-28", "2028-03-01", regra).diasAtraso, 2);
  assert.equal(calcularEncargosFinanciamento(100, "2026-01-01", "2026-03-02", { ...regra, multaFixa: 2, jurosPor30Dias: 3 }).total, 108);
  assert.equal(calcularEncargosFinanciamento(100, null, "2026-12-02", regra).configurado, false);
  assert.equal(calcularEncargosFinanciamento(100, "2026-11-16", "2026-12-02", null).configurado, false);
  assert.throws(() => calcularEncargosFinanciamento(100, "2026-02-30", "2026-12-02", regra));
});
