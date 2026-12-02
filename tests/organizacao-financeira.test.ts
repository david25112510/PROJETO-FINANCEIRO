import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";
import { limites503020, sugerirGrupo } from "@/services/organizacao/orcamento";

it("50-30-20: divisão exata em centavos, zero e sugestões conservadoras", () => {
  assert.deepEqual(limites503020(400000), { NECESSIDADES: 200000, DESEJOS: 120000, PRIORIDADES: 80000 });
  assert.deepEqual(limites503020(0), { NECESSIDADES: 0, DESEJOS: 0, PRIORIDADES: 0 });
  for (const renda of [1, 3, 101, 100001]) assert.equal(Object.values(limites503020(renda)).reduce((s, v) => s + v, 0), renda);
  assert.equal(sugerirGrupo("Saúde"), "NECESSIDADES");
  assert.equal(sugerirGrupo("Restaurantes"), "DESEJOS");
  assert.equal(sugerirGrupo("Investimentos"), "PRIORIDADES");
  assert.equal(sugerirGrupo("Diversos"), "SEM_GRUPO");
});

it("organização: classificação, previsão, renda recebida, cartão sem duplicação e isolamento", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { organizacaoService: service } = await import("@/services/organizacao/organizacaoService");
  const { despesaFixaService } = await import("@/services/despesasFixas/despesaFixaService");
  const { dataHojeBrasil, calcularSaldoAtual } = await import("@/services/financeiro/saldoService");
  const user = await prisma.user.create({ data: { name: "Organização teste", email: randomUUID() + "@example.test", passwordHash: "test-only" } });
  try {
    const hoje = dataHojeBrasil(); const mes = hoje.toISOString().slice(0, 7);
    const categoria = await prisma.categoria.create({ data: { userId: user.id, tipo: "DESPESA", nome: "Moradia" } });
    const lazer = await prisma.categoria.create({ data: { userId: user.id, tipo: "DESPESA", nome: "Lazer" } });
    await prisma.receita.create({ data: { userId: user.id, descricao: "Recebida", valor: 4000, data: hoje } });
    const futuro = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1, 1));
    await prisma.receita.create({ data: { userId: user.id, descricao: "Futura", valor: 1000, data: futuro } });
    const despesa = await prisma.despesa.create({ data: { userId: user.id, categoriaId: categoria.id, descricao: "Moradia", valor: 1000, data: hoje } });
    await prisma.despesa.create({ data: { userId: user.id, descricao: "Não classificado", valor: 50, data: hoje } });
    await despesaFixaService.criar(user.id, { descricao: "Condomínio", categoriaId: categoria.id, valorPrevisto: 200, diaVencimento: hoje.getUTCDate(), inicioMes: mes });
    const cartao = await prisma.cartao.create({ data: { userId: user.id, nome: "Teste", bandeira: "VISA", limite: 5000, diaFechamento: 20, diaVencimento: 25 } });
    const fatura = await prisma.fatura.create({ data: { cartaoId: cartao.id, mesReferencia: hoje.getUTCMonth() + 1, anoReferencia: hoje.getUTCFullYear(), dataFechamento: hoje, dataVencimento: hoje, valorPago: 100 } });
    await prisma.compra.create({ data: { userId: user.id, cartaoId: cartao.id, faturaId: fatura.id, categoriaId: lazer.id, descricao: "Lazer crédito", valor: 100, data: hoje } });
    await prisma.pagamentoFatura.create({ data: { faturaId: fatura.id, chave: randomUUID(), valor: 100 } });
    const fin = await prisma.financiamento.create({ data: { userId: user.id, descricao: "Contrato", valorTotal: 500, taxaJurosMensal: 0, numeroParcelas: 2, sistemaAmortizacao: "PRICE", dataContratacao: new Date("2020-01-01"), valorParcelaContratada: 250, parcelasContrato: { create: { numero: 1, valor: 250, vencimento: hoje } } } });
    const p = await service.painel(user.id, mes);
    assert.equal(p.renda, 4000); assert.equal(p.semClassificacao, 50);
    assert.equal(p.totalComprometido, 1600);
    assert.equal(p.grupos[0].limite, 2000); assert.equal(p.grupos[0].realizado, 1000); assert.equal(p.grupos[0].previsto, 200); assert.equal(p.grupos[0].restante, 800);
    assert.equal(p.grupos[1].realizado, 100); assert.equal(p.grupos[2].previsto, 250);
    const saldo = await calcularSaldoAtual(user.id);
    await service.classificar(user.id, { tipo: "CATEGORIA", id: categoria.id, grupo: "DESEJOS" });
    assert.equal((await service.painel(user.id, mes)).grupos[1].comprometido, 1300);
    await service.classificar(user.id, { tipo: "DESPESA", id: despesa.id, grupo: "NECESSIDADES" });
    assert.equal((await service.painel(user.id, mes)).grupos[0].realizado, 1000);
    await service.classificar(user.id, { tipo: "FINANCIAMENTO", id: fin.id, grupo: "NECESSIDADES" });
    assert.equal((await service.painel(user.id, mes)).grupos[0].previsto, 250);
    assert.equal(await calcularSaldoAtual(user.id), saldo);
    await assert.rejects(service.classificar("outro", { tipo: "DESPESA", id: despesa.id, grupo: "DESEJOS" }), /não encontrado/);
    assert.equal((await service.painel("outro", mes)).totalComprometido, 0);
    const pFuturo = await service.painel(user.id, futuro.toISOString().slice(0, 7));
    assert.equal(pFuturo.renda, 0); assert.equal(pFuturo.receitasFuturas, 1000);
  } finally {
    await prisma.pagamentoFatura.deleteMany({ where: { fatura: { cartao: { userId: user.id } } } });
    await prisma.auditLog.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
