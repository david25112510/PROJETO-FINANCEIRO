import assert from "node:assert/strict";
import { it } from "node:test";
import { projetarFluxo, type VencimentoProjecao } from "@/services/projecao/possoGastar";

const HOJE = "2026-12-11";

function venc(parcial: Partial<VencimentoProjecao>): VencimentoProjecao {
  return {
    id: parcial.id ?? "v1",
    descricao: parcial.descricao ?? "Conta",
    valor: parcial.valor ?? 100,
    data: parcial.data ?? "2026-12-20",
    href: parcial.href,
  };
}

it("horizontes somam vencimentos e receitas do período", () => {
  const r = projetarFluxo({
    hoje: HOJE,
    saldoAtual: 2000,
    vencimentos: [
      venc({ id: "a", valor: 500, data: "2026-12-16" }),
      venc({ id: "b", valor: 300, data: "2027-01-20" }), // 40 dias
      venc({ id: "c", valor: 200, data: "2027-03-01" }), // 80 dias
      venc({ id: "d", valor: 999, data: "2027-06-01" }), // fora dos 90
    ],
    receitasFuturas: [{ id: "r1", descricao: "Salário", valor: 1000, data: "2027-01-05" }],
    semData: [],
  });
  const [h30, h60, h90] = r.horizontes;
  assert.equal(h30.totalVencer, 500);
  assert.equal(h30.totalReceitas, 1000);
  assert.equal(h30.saldoProjetado, 2500);
  assert.equal(h60.totalVencer, 800);
  assert.equal(h60.saldoProjetado, 2200);
  assert.equal(h90.totalVencer, 1000);
  assert.equal(h90.saldoProjetado, 2000);
  assert.equal(r.proximosVencimentos.length, 3);
});

it("posso gastar é o menor saldo em 30 dias, mesmo com receita depois", () => {
  const r = projetarFluxo({
    hoje: HOJE,
    saldoAtual: 1000,
    vencimentos: [venc({ valor: 800, data: "2026-12-15" })],
    receitasFuturas: [{ id: "r1", descricao: "Salário", valor: 5000, data: "2027-01-05" }],
    semData: [],
  });
  assert.equal(r.possoGastarHoje, 200);
  assert.equal(r.horizontes[0].menorSaldo, 200);
  assert.equal(r.horizontes[0].dataMenorSaldo, "2026-12-15");
});

it("primeiro dia negativo aponta o vencimento causador", () => {
  const r = projetarFluxo({
    hoje: HOJE,
    saldoAtual: 1000,
    vencimentos: [
      venc({ id: "a", descricao: "Fatura", valor: 600, data: "2026-12-20" }),
      venc({ id: "b", descricao: "Financiamento", valor: 700, data: "2026-12-28" }),
    ],
    receitasFuturas: [],
    semData: [],
  });
  assert.equal(r.primeiroDiaNegativo?.data, "2026-12-28");
  assert.equal(r.primeiroDiaNegativo?.causador?.descricao, "Financiamento");
  assert.equal(r.primeiroDiaNegativo?.saldoApos, -300);
  assert.equal(r.possoGastarHoje, -300);
});

it("atrasado pesa hoje e aparece marcado", () => {
  const r = projetarFluxo({
    hoje: HOJE,
    saldoAtual: 500,
    vencimentos: [venc({ valor: 16.9, data: "2026-12-05" })],
    receitasFuturas: [],
    semData: [],
  });
  assert.equal(r.proximosVencimentos[0].atrasado, true);
  assert.equal(r.proximosVencimentos[0].dataEfetiva, HOJE);
  assert.equal(r.proximosVencimentos[0].saldoApos, 483.1);
  assert.equal(r.possoGastarHoje, 483.1);
});

it("sem data fica fora da projeção, com total à parte", () => {
  const r = projetarFluxo({
    hoje: HOJE,
    saldoAtual: 1000,
    vencimentos: [],
    receitasFuturas: [],
    semData: [{ id: "divida:1", descricao: "Renegociação", valor: 475.37, detalhe: null, href: "/dividas" }],
  });
  assert.equal(r.possoGastarHoje, 1000);
  assert.equal(r.foraDaProjecao.total, 475.37);
  assert.equal(r.foraDaProjecao.itens.length, 1);
});

it("saldo já negativo: primeiro dia é hoje, sem causador", () => {
  const r = projetarFluxo({
    hoje: HOJE,
    saldoAtual: -250,
    vencimentos: [venc({ valor: 100, data: "2026-12-20" })],
    receitasFuturas: [],
    semData: [],
  });
  assert.equal(r.primeiroDiaNegativo?.data, HOJE);
  assert.equal(r.primeiroDiaNegativo?.causador, null);
  assert.equal(r.possoGastarHoje, -350);
});

it("sem vencimentos, posso gastar é o saldo atual", () => {
  const r = projetarFluxo({
    hoje: HOJE,
    saldoAtual: 1234.56,
    vencimentos: [],
    receitasFuturas: [],
    semData: [],
  });
  assert.equal(r.possoGastarHoje, 1234.56);
  assert.equal(r.primeiroDiaNegativo, null);
  assert.equal(r.horizontes[2].saldoProjetado, 1234.56);
  assert.equal(r.horizontes[2].menorSaldo, 1234.56);
});
