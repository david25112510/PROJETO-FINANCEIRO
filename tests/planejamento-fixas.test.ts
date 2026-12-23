import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";
import { deslocarMes, valorFixoNoMes } from "@/services/despesasFixas/projecaoFixa";

it("reajuste anual: início, aniversário, centavos e virada de ano", () => {
  const regra = { valorPrevisto: 99.99, reajustePercentual: 5.5, primeiroReajusteMes: "2027-03" };
  assert.equal(valorFixoNoMes(regra, "2027-02"), 99.99);
  assert.equal(valorFixoNoMes(regra, "2027-03"), 105.49);
  assert.equal(valorFixoNoMes(regra, "2028-02"), 105.49);
  assert.equal(valorFixoNoMes(regra, "2028-03"), 111.29);
  assert.equal(valorFixoNoMes({ ...regra, reajustePercentual: 0 }, "2029-03"), 99.99);
  assert.equal(deslocarMes("2026-12", 1), "2027-01");
});

it("previsão: isolamento, reajuste, pagamento histórico e pausa", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { despesaFixaService: service } = await import("@/services/despesasFixas/despesaFixaService");
  const { dataHojeBrasil, calcularSaldoAtual } = await import("@/services/financeiro/saldoService");
  const user = await prisma.user.create({ data: { name: "Planejamento teste", email: randomUUID() + "@example.test", passwordHash: "test-only" } });
  const hoje = dataHojeBrasil();
  const mes = hoje.toISOString().slice(0, 7);
  try {
    const categoria = await prisma.categoria.create({ data: { userId: user.id, tipo: "DESPESA", nome: "Serviços" } });
    const cadastro = { descricao: "Internet anual", categoriaId: categoria.id, valorPrevisto: 100, inicioMes: mes, diaVencimento: hoje.getUTCDate(), reajustePercentual: 10, primeiroReajusteMes: mes };
    await assert.rejects(service.criar(user.id, { ...cadastro, primeiroReajusteMes: null }), /primeiro mês/);
    const fixa = await service.criar(user.id, cadastro);
    assert.equal((await service.prever(user.id)).meses.length, 12);
    assert.equal((await service.prever(user.id)).total, 1320);
    assert.equal((await service.prever("outro-inexistente")).total, 0);
    assert.equal(await calcularSaldoAtual(user.id), 0);
    await service.pagar(fixa.id, user.id, { competencia: mes, valor: 109, formaPagamento: "PIX", data: hoje });
    await service.atualizar(fixa.id, user.id, { valorPrevisto: 200 });
    const previsao = await service.prever(user.id);
    assert.deepEqual(previsao.meses[0], { competencia: mes, previsto: 110, pago: 109, pendente: 0 });
    assert.equal(previsao.meses[1].previsto, 220);
    assert.equal(await calcularSaldoAtual(user.id), -109);
    await service.atualizar(fixa.id, user.id, { ativo: false });
    assert.equal((await service.prever(user.id)).total, 110);
  } finally {
    await prisma.pagamentoDespesaFixa.deleteMany({ where: { despesaFixa: { userId: user.id } } });
    await prisma.auditLog.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
