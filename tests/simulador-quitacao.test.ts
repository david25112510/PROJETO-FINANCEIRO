import assert from "node:assert/strict";
import { it } from "node:test";
import {
  simularQuitacao,
  TETO_MESES,
  type DividaSimulacao,
} from "@/services/dividas/simuladorQuitacao";

const REF = "2026-12";

function divida(parcial: Partial<DividaSimulacao>): DividaSimulacao {
  return {
    id: parcial.id ?? "d1",
    descricao: parcial.descricao ?? "Dívida",
    saldo: parcial.saldo ?? 1000,
    taxaMensal: parcial.taxaMensal ?? 2,
    valorParcela: parcial.valorParcela === undefined ? 100 : parcial.valorParcela,
    parcelasRestantes: parcial.parcelasRestantes ?? null,
    credor: parcial.credor ?? null,
  };
}

it("avalanche ataca a maior taxa primeiro e bola de neve o menor saldo", () => {
  const dividas = [
    divida({ id: "cara", descricao: "Cheque especial", saldo: 5000, taxaMensal: 8, valorParcela: 200 }),
    divida({ id: "pequena", descricao: "Cartão", saldo: 600, taxaMensal: 1, valorParcela: 100 }),
  ];
  const r = simularQuitacao(dividas, 500, REF);
  assert.equal(r.estrategias.BOLA_DE_NEVE.ordemQuitacao[0], "pequena");
  // Na avalanche a cara recebe o extra; mesmo assim a pequena pode quitar
  // antes pelo tamanho — o que importa é pagar menos juros no total.
  assert.ok((r.estrategias.AVALANCHE.totalJuros ?? Infinity) < (r.estrategias.BOLA_DE_NEVE.totalJuros ?? Infinity));
  assert.ok((r.economiaJuros.avalancheVsBolaDeNeve ?? 0) > 0);
});

it("avalanche quita a dívida cara antes quando os saldos são parecidos", () => {
  const dividas = [
    divida({ id: "cara", saldo: 2000, taxaMensal: 10, valorParcela: 100 }),
    divida({ id: "barata", saldo: 2000, taxaMensal: 1, valorParcela: 100 }),
  ];
  const r = simularQuitacao(dividas, 500, REF);
  assert.equal(r.estrategias.AVALANCHE.ordemQuitacao[0], "cara");
  // Na bola de neve, após as parcelas mínimas a barata fica com o menor
  // saldo (amortiza mais), então ela vira o alvo e quita primeiro.
  assert.equal(r.estrategias.BOLA_DE_NEVE.ordemQuitacao[0], "barata");
});

it("parcela de dívida quitada soma ao extra dos meses seguintes", () => {
  const dividas = [
    divida({ id: "a", saldo: 300, taxaMensal: 0, valorParcela: 300 }),
    divida({ id: "b", saldo: 3000, taxaMensal: 0, valorParcela: 100 }),
  ];
  const r = simularQuitacao(dividas, 0, REF);
  // Mês 1: "a" quita com a própria parcela. Daí em diante "b" recebe
  // 100 (parcela) + 300 (parcela liberada de "a") = 400/mês:
  // 2900 restantes / 400 = 7,25 -> quita no mês 9.
  const b = r.estrategias.AVALANCHE.dividas.find((d) => d.id === "b");
  assert.equal(b?.mesQuitacao, 9);
  assert.equal(r.estrategias.AVALANCHE.mesesAteLivre, 9);
  // Sem redirecionar, "b" levaria 30 meses só no mínimo.
  const bMinimo = r.estrategias.SO_MINIMO.dividas.find((d) => d.id === "b");
  assert.equal(bMinimo?.mesQuitacao, 30);
});

it("só o mínimo paga mais juros que as estratégias com extra", () => {
  const dividas = [divida({ id: "a", saldo: 10000, taxaMensal: 3, valorParcela: 400 })];
  const r = simularQuitacao(dividas, 600, REF);
  assert.ok((r.estrategias.SO_MINIMO.totalJuros ?? Infinity) > (r.estrategias.AVALANCHE.totalJuros ?? Infinity));
  assert.ok((r.economiaJuros.avalancheVsMinimo ?? 0) > 0);
  assert.ok(
    (r.estrategias.AVALANCHE.mesesAteLivre ?? Infinity) <
      (r.estrategias.SO_MINIMO.mesesAteLivre ?? Infinity),
  );
});

it("dívida sem parcela usa mínimo estimado de juros + 1% do saldo", () => {
  const dividas = [divida({ id: "a", saldo: 10000, taxaMensal: 2, valorParcela: null })];
  const r = simularQuitacao(dividas, 0, REF);
  const a = r.estrategias.SO_MINIMO.dividas[0];
  assert.equal(a.minimoEstimado, true);
  assert.equal(r.usaMinimoEstimado, true);
  // juros do mês 1 = 200; 1% do saldo = 100; mínimo = 300.
  assert.equal(a.parcelaMinima, 300);
  assert.ok(a.mesQuitacao !== null && a.mesQuitacao > 0);
});

it("extra zero não quebra e taxas iguais são sinalizadas", () => {
  const dividas = [
    divida({ id: "a", saldo: 1500, taxaMensal: 2.99, valorParcela: null }),
    divida({ id: "b", saldo: 16000, taxaMensal: 2.99, valorParcela: 475.37 }),
  ];
  const r = simularQuitacao(dividas, 1000, REF);
  assert.equal(r.taxasIguais, true);
  assert.ok(r.estrategias.AVALANCHE.mesesAteLivre !== null);
  // Extra zero também não quebra (só redireciona parcelas liberadas).
  const semExtra = simularQuitacao([divida({ saldo: 500, taxaMensal: 1, valorParcela: 100 })], 0, REF);
  assert.equal(semExtra.extra, 0);
  assert.ok(semExtra.estrategias.AVALANCHE.mesesAteLivre !== null);
});

it("dívida impagável respeita o teto de meses sem inventar data", () => {
  // Parcela menor que os juros: o saldo só cresce.
  const dividas = [divida({ id: "a", saldo: 10000, taxaMensal: 10, valorParcela: 100 })];
  const r = simularQuitacao(dividas, 0, REF);
  assert.equal(r.estrategias.SO_MINIMO.mesesAteLivre, null);
  assert.equal(r.estrategias.SO_MINIMO.dataLivre, null);
  assert.equal(r.estrategias.SO_MINIMO.dividas[0].mesQuitacao, null);
  assert.ok(TETO_MESES === 600);
});

it("sem dívidas ativas retorna comparativo vazio", () => {
  const r = simularQuitacao([divida({ saldo: 0 })], 1000, REF);
  assert.equal(r.totalDividas, 0);
  assert.equal(r.saldoTotal, 0);
  assert.equal(r.estrategias.AVALANCHE.totalJuros, 0);
});

it("data de quitação avança a partir do mês de referência", () => {
  const dividas = [divida({ id: "a", saldo: 100, taxaMensal: 0, valorParcela: 100 })];
  const r = simularQuitacao(dividas, 0, REF);
  assert.equal(r.estrategias.AVALANCHE.dividas[0].mesQuitacao, 1);
  assert.equal(r.estrategias.AVALANCHE.dividas[0].dataQuitacao, "2027-01");
  assert.equal(r.estrategias.AVALANCHE.dataLivre, "2027-01");
});

it("parcela menor que os juros: só mínimo não quita e juros voltam null", () => {
  const dividas = [divida({ id: "a", saldo: 16637.95, taxaMensal: 2.99, valorParcela: 475.37 })];
  const r = simularQuitacao(dividas, 1200, REF);
  assert.equal(r.estrategias.SO_MINIMO.dataLivre, null);
  assert.equal(r.estrategias.SO_MINIMO.totalJuros, null);
  assert.equal(r.estrategias.SO_MINIMO.totalPago, null);
  assert.equal(r.estrategias.SO_MINIMO.dividas[0].jurosPagos, null);
  assert.equal(r.estrategias.SO_MINIMO.dividas[0].parcelaMenorQueJuros, true);
  assert.equal(r.economiaJuros.avalancheVsMinimo, null);
  assert.notEqual(r.estrategias.AVALANCHE.dataLivre, null);
});
