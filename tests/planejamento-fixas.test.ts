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

it("previsão e lembretes: isolamento, histórico, concorrência, falha incerta e opt-in", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { despesaFixaService: service } = await import("@/services/despesasFixas/despesaFixaService");
  const { enviarLembretesFixas } = await import("@/services/despesasFixas/lembreteFixaService");
  const { dataHojeBrasil, calcularSaldoAtual } = await import("@/services/financeiro/saldoService");
  const user = await prisma.user.create({ data: { name: "Planejamento teste", email: randomUUID() + "@example.test", passwordHash: "test-only" } });
  const hoje = dataHojeBrasil();
  const mes = hoje.toISOString().slice(0, 7);
  const mensagens: string[] = [];
  const provedor = { nome: "Fake", async enviarMensagem(_numero: string, texto: string) { mensagens.push(texto); } };
  try {
    const categoria = await prisma.categoria.create({ data: { userId: user.id, tipo: "DESPESA", nome: "Serviços" } });
    const cadastro = { descricao: "Internet anual", categoriaId: categoria.id, valorPrevisto: 100, inicioMes: mes, diaVencimento: hoje.getUTCDate(), reajustePercentual: 10, primeiroReajusteMes: mes, lembreteWhatsapp: true, lembreteDias: 3 };
    await assert.rejects(service.criar(user.id, { ...cadastro, primeiroReajusteMes: null }), /primeiro mês/);
    await assert.rejects(service.criar(user.id, { ...cadastro, lembreteDias: 8 }));
    const fixa = await service.criar(user.id, cadastro);
    assert.equal((await service.prever(user.id)).meses.length, 12);
    assert.equal((await service.prever(user.id)).total, 1320);
    assert.equal((await service.prever("outro-inexistente")).total, 0);
    assert.equal(await calcularSaldoAtual(user.id), 0);
    await enviarLembretesFixas(hoje, provedor);
    assert.equal(mensagens.length, 0);
    await prisma.telefoneWhatsapp.create({ data: { userId: user.id, numero: "test-" + randomUUID(), verificado: false } });
    await enviarLembretesFixas(hoje, provedor);
    assert.equal(mensagens.length, 0);
    await prisma.telefoneWhatsapp.update({ where: { userId: user.id }, data: { verificado: true } });
    await Promise.all([enviarLembretesFixas(hoje, provedor), enviarLembretesFixas(hoje, provedor)]);
    assert.equal(mensagens.length, 1);
    assert.match(mensagens[0], /110,00/);
    await enviarLembretesFixas(hoje, provedor);
    assert.equal(mensagens.length, 1);
    assert.equal((await service.listar(user.id, mes)).itens[0].lembrete?.status, "ENVIADO");
    await service.pagar(fixa.id, user.id, { competencia: mes, valor: 109, formaPagamento: "PIX", data: hoje });
    await service.atualizar(fixa.id, user.id, { valorPrevisto: 200 });
    const previsao = await service.prever(user.id);
    assert.deepEqual(previsao.meses[0], { competencia: mes, previsto: 110, pago: 109, pendente: 0 });
    assert.equal(previsao.meses[1].previsto, 220);
    assert.equal(await calcularSaldoAtual(user.id), -109);
    await service.atualizar(fixa.id, user.id, { ativo: false });
    assert.equal((await service.prever(user.id)).total, 110);
    const falha = await service.criar(user.id, { ...cadastro, descricao: "Provedor indisponível" });
    let tentativas = 0;
    const indisponivel = { nome: "Falha", async enviarMensagem() { tentativas++; throw new Error("timeout"); } };
    await enviarLembretesFixas(hoje, indisponivel);
    await enviarLembretesFixas(hoje, indisponivel);
    assert.equal(tentativas, 1);
    assert.equal((await prisma.lembreteDespesaFixa.findFirstOrThrow({ where: { despesaFixaId: falha.id } })).status, "NAO_CONFIRMADO");
    await service.atualizar(falha.id, user.id, { ativo: false });
    const virada = await service.criar(user.id, { ...cadastro, descricao: "Virada de mês", diaVencimento: 1, inicioMes: "2027-01", primeiroReajusteMes: "2027-01" });
    await enviarLembretesFixas(new Date("2026-12-29T00:00:00Z"), provedor);
    assert.equal((await prisma.lembreteDespesaFixa.findFirstOrThrow({ where: { despesaFixaId: virada.id } })).competencia, "2027-01");
    await service.atualizar(virada.id, user.id, { lembreteWhatsapp: false });
    await service.criar(user.id, { ...cadastro, descricao: "Sem consentimento", lembreteWhatsapp: false });
    const paga = await service.criar(user.id, { ...cadastro, descricao: "Já paga" });
    await service.pagar(paga.id, user.id, { competencia: mes, valor: 110, formaPagamento: "PIX", data: hoje });
    const antes = mensagens.length;
    await enviarLembretesFixas(hoje, provedor);
    assert.equal(mensagens.length, antes);
    const { GET } = await import("@/app/api/cron/despesas-fixas/route");
    const anterior = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      assert.equal((await GET(new Request("https://test/api/cron/despesas-fixas", { headers: { authorization: "Bearer undefined" } }))).status, 401);
      process.env.CRON_SECRET = "test-only-secret";
      assert.equal((await GET(new Request("https://test/api/cron/despesas-fixas", { headers: { authorization: "Bearer incorrect" } }))).status, 401);
    } finally { if (anterior === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = anterior; }
  } finally {
    await prisma.pagamentoDespesaFixa.deleteMany({ where: { despesaFixa: { userId: user.id } } });
    await prisma.auditLog.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
