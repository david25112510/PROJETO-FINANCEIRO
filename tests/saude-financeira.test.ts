import assert from "node:assert/strict";
import { it } from "node:test";
import { calcularEvolucaoFinanceira, resumirMes } from "../services/dashboard/saudeFinanceira";
import { calcularProgressoDivida } from "../services/dividas/progressoDivida";

it("não confunde falta de dados com equilíbrio ou dívida crescente com progresso", () => {
  assert.equal(resumirMes("2026-11", 0, 0).situacao, "Sem lançamentos");
  assert.equal(resumirMes("2026-11", 0, 100).margem, null);
  assert.equal(resumirMes("2026-11", 100, 120).margem, -20);
  assert.equal(resumirMes("2026-11", 100, 100).saldo, 0);
  assert.deepEqual(calcularProgressoDivida(100, 120), { reducao: -20, percentual: -20, percentualBarra: 0 });
  assert.equal(calcularProgressoDivida(100, 0).percentualBarra, 100);
  assert.equal(calcularProgressoDivida(0, 0).percentual, 0);
});

it("agrupa seis meses na virada do ano, preservando centavos e meses vazios", () => {
  const r = calcularEvolucaoFinanceira(new Date("2027-01-15T12:00:00Z"), [
    { data: new Date("2026-08-01T00:00:00Z"), valor: 0.1 },
    { data: new Date("2026-08-31T00:00:00Z"), valor: 0.2 },
    { data: new Date("2027-02-01T00:00:00Z"), valor: 100 },
  ], [{ data: new Date("2027-01-01T00:00:00Z"), valor: 10 }]);
  assert.equal(r.length, 6);
  assert.equal(r[0].mes, "2026-08");
  assert.equal(r[0].receitas, 0.3);
  assert.equal(r[1].situacao, "Sem lançamentos");
  assert.equal(r[5].saldo, -10);
});
