import assert from "node:assert/strict";
import { it } from "node:test";
import {
  classificarVencimento,
  competenciasDaJanela,
  diasEntre,
  filtrarAlertas,
  janelaDoMes,
  montarItem,
  ordenarItens,
  resumirItens,
  somarDias,
  type ItemVencimento,
} from "@/services/calendario/vencimentos";

const HOJE = "2026-12-11";

function item(parcial: Partial<ItemVencimento>): ItemVencimento {
  return montarItem({
    id: parcial.id ?? "x",
    tipo: parcial.tipo ?? "DESPESA_FIXA",
    descricao: parcial.descricao ?? "Conta",
    valor: parcial.valor ?? 100,
    data: parcial.data === undefined ? HOJE : parcial.data,
    estimado: parcial.estimado ?? false,
    detalhe: parcial.detalhe ?? null,
    href: parcial.href ?? "/calendario",
  }, HOJE, parcial.status === "PAGO");
}

it("classificação: atrasado, hoje, em 3 dias, pendente, pago e sem data", () => {
  assert.deepEqual(classificarVencimento("2026-12-10", HOJE, false), { status: "ATRASADO", diasParaVencer: -1 });
  assert.deepEqual(classificarVencimento("2026-12-11", HOJE, false), { status: "VENCE_EM_BREVE", diasParaVencer: 0 });
  assert.deepEqual(classificarVencimento("2026-12-14", HOJE, false), { status: "VENCE_EM_BREVE", diasParaVencer: 3 });
  assert.deepEqual(classificarVencimento("2026-12-15", HOJE, false), { status: "PENDENTE", diasParaVencer: 4 });
  assert.equal(classificarVencimento("2026-12-01", HOJE, true).status, "PAGO");
  assert.deepEqual(classificarVencimento(null, HOJE, false), { status: "SEM_DATA", diasParaVencer: null });
});

it("virada de mês e de ano nas janelas e competências", () => {
  assert.deepEqual(janelaDoMes("2026-12"), { inicio: "2026-12-01", fim: "2026-12-31" });
  assert.deepEqual(janelaDoMes("2027-02"), { inicio: "2027-02-01", fim: "2027-02-28" });
  assert.deepEqual(janelaDoMes("2028-02"), { inicio: "2028-02-01", fim: "2028-02-29" });
  assert.equal(somarDias("2026-12-30", 3), "2027-01-02");
  assert.equal(somarDias("2027-01-01", -1), "2026-12-31");
  assert.equal(diasEntre("2026-12-31", "2027-01-01"), 1);
  assert.deepEqual(competenciasDaJanela("2026-11-15", "2027-01-10"), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(competenciasDaJanela("2026-12-01", "2026-12-31"), ["2026-12"]);
});

it("resumo soma em centavos e separa pago, aberto e atrasado", () => {
  const itens = [
    item({ id: "a", valor: 100.1, data: "2026-12-01", status: "PAGO" }),
    item({ id: "b", valor: 200.2, data: "2026-12-05" }),
    item({ id: "c", valor: 50, data: "2026-12-13" }),
    item({ id: "d", valor: 70, data: "2026-12-20" }),
  ];
  const resumo = resumirItens(itens);
  assert.equal(resumo.totalMes, 420.3);
  assert.equal(resumo.totalPago, 100.1);
  assert.equal(resumo.totalAberto, 320.2);
  assert.equal(resumo.totalAtrasado, 200.2);
  assert.equal(resumo.atrasados, 1);
  assert.equal(resumo.vencemEmBreve, 1);
});

it("alertas só incluem atrasados e vencendo em até 3 dias, ordenados por data", () => {
  const itens = [
    item({ id: "pendente", data: "2026-12-25" }),
    item({ id: "breve", data: "2026-12-13" }),
    item({ id: "atrasado", data: "2026-12-02" }),
    item({ id: "pago-atrasado", data: "2026-12-01", status: "PAGO" }),
    item({ id: "sem-data", data: null }),
  ];
  assert.deepEqual(filtrarAlertas(itens).map((i) => i.id), ["atrasado", "breve"]);
});

it("ordenação coloca sem data por último e maior valor primeiro no mesmo dia", () => {
  const itens = [
    item({ id: "sem-data", data: null }),
    item({ id: "menor", data: "2026-12-20", valor: 10 }),
    item({ id: "maior", data: "2026-12-20", valor: 90 }),
    item({ id: "antes", data: "2026-12-12", valor: 1 }),
  ];
  assert.deepEqual(ordenarItens(itens).map((i) => i.id), ["antes", "maior", "menor", "sem-data"]);
});
