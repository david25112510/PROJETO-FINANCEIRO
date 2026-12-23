import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";
import { gerarDatasRecorrencia } from "@/services/financeiro/recorrenciaService";

it("recorrências mantêm a âncora após meses curtos e anos bissextos", () => {
  const dias = (data: Date, frequencia: Parameters<typeof gerarDatasRecorrencia>[1], n: number) =>
    gerarDatasRecorrencia(data, frequencia, n).map(d => [d.getFullYear(), d.getMonth() + 1, d.getDate()]);
  assert.deepEqual(dias(new Date(2027, 0, 31), "MENSAL", 4), [[2027,1,31],[2027,2,28],[2027,3,31],[2027,4,30]]);
  assert.deepEqual(dias(new Date(2028, 1, 29), "ANUAL", 5).map(d => d[2]), [29,28,28,28,29]);
  assert.deepEqual(dias(new Date(2026, 11, 31), "BIMESTRAL", 3), [[2026,12,31],[2027,2,28],[2027,4,30]]);
  assert.deepEqual(dias(new Date(2027, 0, 31), "TRIMESTRAL", 3).map(d => d[2]), [31,30,31]);
  assert.deepEqual(dias(new Date(2027, 7, 31), "SEMESTRAL", 3).map(d => d[2]), [31,29,31]);
  assert.deepEqual(dias(new Date(2026, 11, 28), "SEMANAL", 3), [[2026,12,28],[2027,1,4],[2027,1,11]]);
  assert.equal(gerarDatasRecorrencia(new Date(2027, 0, 31), "MENSAL").length, 12);
});

it("schemas financeiros recusam frações de centavo, excesso e valores não finitos", async () => {
  process.env.DATABASE_URL ??= "postgresql://unused:unused@localhost:5432/financeops_test";
  const { criarReceitaSchema, atualizarReceitaSchema } = await import("@/services/financeiro/receitaService");
  const { criarDespesaSchema, atualizarDespesaSchema } = await import("@/services/financeiro/despesaService");
  const { criarMetaSchema, atualizarMetaSchema } = await import("@/services/metas/metaService");
  const { criarCartaoSchema } = await import("@/services/cartoes/cartaoService");
  const { criarFinanciamentoSchema } = await import("@/services/financiamentos/financiamentoService");
  const { valorPositivoSchema, valorMonetarioSchema } = await import("@/lib/money");
  for (const valor of [0.001, 1.234, 1e10, Infinity, NaN, -1]) {
    assert.equal(valorPositivoSchema.safeParse(valor).success, false);
    for (const schema of [criarReceitaSchema, criarDespesaSchema]) {
      assert.equal(schema.safeParse({ descricao: "Teste", valor, data: "2026-12-01" }).success, false);
    }
    for (const schema of [atualizarReceitaSchema, atualizarDespesaSchema]) assert.equal(schema.safeParse({ valor }).success, false);
    assert.equal(criarMetaSchema.safeParse({ nome: "Teste", valorAlvo: 100, valorAtual: valor, dataAlvo: "2028-01-01" }).success, false);
    assert.equal(atualizarMetaSchema.safeParse({ valorAlvo: valor }).success, false);
    assert.equal(criarCartaoSchema.safeParse({ nome: "Teste", limite: valor, diaFechamento: 10, diaVencimento: 20 }).success, false);
    assert.equal(criarFinanciamentoSchema.safeParse({ descricao: "Teste", valorTotal: valor, taxaJurosMensal: 1, numeroParcelas: 12, sistemaAmortizacao: "PRICE", dataContratacao: "2026-12-01" }).success, false);
  }
  for (const valor of [0.01, 19.99, 9999999999.99]) assert.equal(valorPositivoSchema.safeParse(valor).success, true);
  assert.equal(valorMonetarioSchema.safeParse(0).success, true);
  assert.equal(valorPositivoSchema.safeParse(0).success, false);
});

it("metas: criação concluída, reabertura, redução e edição concorrente com aporte", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { metaService } = await import("@/services/metas/metaService");
  const user = await prisma.user.create({ data: { email: randomUUID()+"@test.local", name: "Metas", passwordHash: "test" } });
  try {
    const meta = await metaService.criar(user.id, { nome: "Reserva", valorAlvo: 100, valorAtual: 100, dataAlvo: new Date("2028-01-01") });
    assert.equal(meta.status, "CONCLUIDA");
    assert.ok(meta.dataConclusao);
    const reaberta = await metaService.atualizar(meta.id, user.id, { valorAlvo: 200 });
    assert.equal(reaberta.status, "EM_ANDAMENTO");
    assert.equal(reaberta.dataConclusao, null);
    await metaService.aportar(meta.id, user.id, { valor: 10 });
    assert.equal((await metaService.atualizar(meta.id, user.id, { valorAlvo: 110 })).status, "CONCLUIDA");
    await assert.rejects(metaService.atualizar(meta.id, "outro", { valorAlvo: 1 }));
    await metaService.atualizar(meta.id, user.id, { valorAlvo: 1000 });
    await Promise.all([metaService.aportar(meta.id, user.id, { valor: 20 }), metaService.atualizar(meta.id, user.id, { valorAlvo: 130 })]);
    const final = await prisma.meta.findUniqueOrThrow({ where: { id: meta.id } });
    assert.equal(Number(final.valorAtual), 130);
    assert.equal(final.status, "CONCLUIDA");
    assert.ok(final.dataConclusao);
    assert.equal(await prisma.auditLog.count({ where: { userId: user.id, entity: "Meta" } }), 7);
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
