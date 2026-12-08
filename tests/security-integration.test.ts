import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { it } from "node:test";
import { generate } from "otplib";

it("correções de segurança e crédito em despesas fixas — PostgreSQL isolado", { skip: !process.env.TEST_DATABASE_URL }, async t => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
  process.env.DATABASE_URL = url.toString();
  process.env.MFA_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  process.env.SESSION_SECRET = "test-only-security-integration-secret-123456";
  const { prisma } = await import("@/lib/prisma");
  const { authService } = await import("@/services/auth/authService");
  const { authTransactionRepository: authRepo } = await import("@/repositories/authTransactionRepository");
  const { userRepository } = await import("@/repositories/userRepository");
  const { passwordResetTokenRepository: resetRepo } = await import("@/repositories/passwordResetTokenRepository");
  const { encryptMfa, decryptMfa, hashBackup } = await import("@/services/auth/mfaCrypto");
  const { totpService } = await import("@/services/auth/totpService");
  const { sessionTokenService } = await import("@/services/auth/sessionTokenService");
  const { despesaFixaService: fixas } = await import("@/services/despesasFixas/despesaFixaService");
  const { compraService } = await import("@/services/cartoes/compraService");
  const { calcularSaldoAtual, dataHojeBrasil } = await import("@/services/financeiro/saldoService");
  const { determinarCiclo } = await import("@/services/cartoes/faturaCicloService");
  const { importacaoService } = await import("@/services/importacao/importacaoService");
  const { metaService } = await import("@/services/metas/metaService");
  const { filtroRelatorioSchema } = await import("@/services/relatorios/relatorioService");
  const { distributedRateLimiter } = await import("@/lib/distributedRateLimit");
  const user = await prisma.user.create({ data: { name: "Security test", email: randomUUID() + "@example.test", passwordHash: "hash-before-reset" } });
  const other = await prisma.user.create({ data: { name: "Other", email: randomUUID() + "@example.test", passwordHash: "test-only" } });
  const pending = () => prisma.loginPendente.create({ data: { userId: user.id, expiresAt: new Date(Date.now() + 300000) } });
  try {
    await t.test("MFA criptografado, antirreplay e backup consumidos apenas uma vez", async () => {
      const secret = totpService.gerarSegredo(), ciphertext = encryptMfa(secret);
      assert.notEqual(ciphertext, secret); assert.equal(decryptMfa(ciphertext), secret);
      assert.throws(() => decryptMfa(ciphertext.slice(0, -2) + (ciphertext.endsWith("00") ? "01" : "00")));
      assert.throws(() => decryptMfa(secret));
      const backup = totpService.gerarCodigosBackup()[0];
      await prisma.user.update({ where: { id: user.id }, data: { totpSecret: ciphertext, totpAtivado: true, codigosBackup: [hashBackup(user.id, backup)] } });
      const p = await pending();
      const code = await generate({ secret });
      const r = await Promise.allSettled(Array.from({ length: 8 }, () => authService.verificarTotpLogin(p.id, code, {})));
      assert.equal(r.filter(x => x.status === "fulfilled").length, 1);
      const another = await pending();
      await assert.rejects(authService.verificarTotpLogin(another.id, code, {}));
      const b = await pending(), b2 = await pending();
      const br = await Promise.allSettled([authService.verificarTotpLogin(b.id, backup, {}), authService.verificarTotpLogin(b2.id, backup, {})]);
      assert.equal(br.filter(x => x.status === "fulfilled").length, 1);
      assert.deepEqual((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).codigosBackup, []);
      assert.equal(await prisma.session.count({ where: { userId: user.id } }), 2);
    });
    await t.test("reset revoga desafios e impede autenticação/troca em voo com hash antigo", async () => {
      const stale = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      await pending();
      await resetRepo.create({ userId: user.id, tokenHash: "test-reset-" + user.id, expiresAt: new Date(Date.now() + 60000) });
      assert.equal(await resetRepo.resetPassword("test-reset-" + user.id, "hash-after-reset"), user.id);
      assert.equal(await prisma.loginPendente.count({ where: { userId: user.id } }), 0);
      assert.equal(await prisma.session.count({ where: { userId: user.id, revokedAt: null } }), 0);
      await assert.rejects(authRepo.iniciar(stale, {}));
      await assert.rejects(userRepository.atualizarSenha(user.id, "bad-overwrite", stale.passwordHash));
      await assert.rejects(userRepository.desativarTotp(user.id, stale.passwordHash));
    });
    await t.test("troca de senha preserva só sessão atual e impede corrida de ativação MFA", async () => {
      const current = sessionTokenService.hash(randomUUID());
      await prisma.session.createMany({ data: [current, randomUUID()].map(tokenHash => ({ userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 60000) })) });
      await pending();
      await userRepository.atualizarSenha(user.id, "hash-changed", "hash-after-reset", current);
      assert.equal(await prisma.session.count({ where: { userId: user.id, revokedAt: null } }), 1);
      assert.equal(await prisma.loginPendente.count({ where: { userId: user.id } }), 0);
      await userRepository.desativarTotp(user.id, "hash-changed");
      const saved = await userRepository.salvarSegredoTotpPendente(user.id, totpService.gerarSegredo());
      const confirmed = await Promise.allSettled([userRepository.ativarTotp(user.id, saved.totpSecret!, ["backup-one"]), userRepository.ativarTotp(user.id, saved.totpSecret!, ["backup-two"])]);
      assert.equal(confirmed.filter(r => r.status === "fulfilled").length, 1);
      await assert.rejects(userRepository.salvarSegredoTotpPendente(user.id, totpService.gerarSegredo()));
    });
    await t.test("migração de MFA protege dados legados e é idempotente", async () => {
      const secret = totpService.gerarSegredo(), backup = "old-backup";
      await prisma.user.update({ where: { id: user.id }, data: { totpSecret: secret, codigosBackup: [backup] } });
      const run = () => promisify(execFile)(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/migrate-mfa.ts"], { env: { ...process.env, DIRECT_URL: url.toString() }, timeout: 60000 });
      await run();
      const first = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      assert.equal(decryptMfa(first.totpSecret!), secret);
      assert.deepEqual(first.codigosBackup, [hashBackup(user.id, backup)]);
      await run();
      const second = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      assert.equal(first.totpSecret, second.totpSecret);
      assert.deepEqual(first.codigosBackup, second.codigosBackup);
    });
    await t.test("limites compartilhados e intervalos extremos rejeitados", async () => {
      const key = "security-test:" + randomUUID();
      const results = await Promise.all(Array.from({ length: 12 }, () => distributedRateLimiter.tentar(key, 3, 60000)));
      assert.equal(results.filter(r => r.permitido).length, 3);
      for (const dates of [["1900-01-01", "2099-12-31"], ["2026-02-01", "2026-01-01"], ["2026-01-01", "+275000-01-01"]]) assert.equal(filtroRelatorioSchema.safeParse({ dataInicio: dates[0], dataFim: dates[1] }).success, false);
      assert.equal(filtroRelatorioSchema.safeParse({ dataInicio: "2026-01-01", dataFim: "2026-12-31" }).success, true);
      assert.equal(filtroRelatorioSchema.safeParse({ dataInicio: "2026-01-01", dataFim: "2026-12-31", compararDataInicio: "1900-01-01", compararDataFim: "2099-01-01" }).success, false);
    });
    await t.test("aporte concorrente preserva soma e isolamento", async () => {
      const meta = await prisma.meta.create({ data: { userId: user.id, nome: "Teste", valorAlvo: 1000, valorAtual: 0, dataAlvo: new Date("2028-01-01") } });
      await Promise.all([metaService.aportar(meta.id, user.id, { valor: 10 }), metaService.aportar(meta.id, user.id, { valor: 20 })]);
      assert.equal(Number((await prisma.meta.findUniqueOrThrow({ where: { id: meta.id } })).valorAtual), 30);
      await assert.rejects(metaService.aportar(meta.id, other.id, { valor: 5 }));
    });
    await t.test("importação atômica: tipos distintos, linhas iguais, concorrência e ambiguidade legada", async () => {
      const csv = "data;descricao;valor;tipo\n2026-01-01;Teste import;10;RECEITA\n2026-01-01;Teste import;10;DESPESA\n2026-01-01;Teste import;10;DESPESA";
      const results = await Promise.all([importacaoService.importar(user.id, "teste.csv", csv), importacaoService.importar(user.id, "teste.csv", csv)]);
      assert.equal(results.reduce((s,r) => s + r.totalImportados, 0), 3);
      assert.equal(results.reduce((s,r) => s + r.totalDuplicados, 0), 3);
      const before = await prisma.receita.count({ where: { userId: user.id } });
      await prisma.despesa.create({ data: { userId: user.id, descricao: "Legada", valor: 20, data: new Date(2026, 0, 2) } });
      const legacy = "data;descricao;valor;tipo\n2026-01-02;Nova rollback;30;RECEITA\n2026-01-02;Legada;20;DESPESA";
      await assert.rejects(importacaoService.importar(user.id, "legado.csv", legacy), /sem identificador/);
      assert.equal(await prisma.receita.count({ where: { userId: user.id } }), before);
      await assert.rejects(importacaoService.importar(user.id, "invalid.csv", "data;descricao;valor\n2026-02-31;Erro;10"));
    });
    await t.test("webhook Meta assinado não repete lançamento e rejeita assinatura adulterada", async () => {
      const beforeEnv = { provider: process.env.WHATSAPP_PROVIDER, secret: process.env.WHATSAPP_APP_SECRET };
      process.env.WHATSAPP_PROVIDER = "meta";
      process.env.WHATSAPP_APP_SECRET = randomBytes(32).toString("hex");
      const { NextRequest } = await import("next/server");
      const { POST } = await import("@/app/api/v1/whatsapp/webhook/route");
      const numero = "55119" + String(randomBytes(4).readUInt32BE() % 100000000).padStart(8, "0");
      await prisma.telefoneWhatsapp.create({ data: { userId: user.id, numero, verificado: true, ativo: true } });
      const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: randomUUID(), from: numero, type: "text", text: { body: "gastei 9,90 em assinatura webhook" } }] } }] }] });
      const request = (signed: boolean) => new NextRequest("http://localhost/api/v1/whatsapp/webhook", { method: "POST", body, headers: { "x-hub-signature-256": signed ? "sha256=" + createHmac("sha256", process.env.WHATSAPP_APP_SECRET!).update(body).digest("hex") : "sha256=invalid" } });
      const before = await prisma.despesa.count({ where: { userId: user.id } });
      try {
        assert.equal((await POST(request(false))).status, 403);
        const results = await Promise.all([POST(request(true)), POST(request(true)), POST(request(true))]);
        assert.ok(results.every(r => r.status === 200));
        assert.equal(await prisma.despesa.count({ where: { userId: user.id } }), before + 1);
      } finally {
        if (beforeEnv.provider === undefined) delete process.env.WHATSAPP_PROVIDER; else process.env.WHATSAPP_PROVIDER = beforeEnv.provider;
        if (beforeEnv.secret === undefined) delete process.env.WHATSAPP_APP_SECRET; else process.env.WHATSAPP_APP_SECRET = beforeEnv.secret;
      }
    });
    await t.test("crédito em fixa cria uma compra na fatura atual, preserva caixa e estorna", async () => {
      const categoria = await prisma.categoria.create({ data: { userId: user.id, tipo: "DESPESA", nome: "Assinaturas" } });
      const cartao = await prisma.cartao.create({ data: { userId: user.id, nome: "Crédito", limite: 2000, diaFechamento: 1, diaVencimento: 10 } });
      const privado = await prisma.cartao.create({ data: { userId: other.id, nome: "Privado", limite: 2000, diaFechamento: 1, diaVencimento: 10 } });
      const hoje = dataHojeBrasil(), mes = hoje.toISOString().slice(0, 7);
      const fixa = await fixas.criar(user.id, { descricao: "Streaming", categoriaId: categoria.id, valorPrevisto: 29.9, diaVencimento: 5, inicioMes: mes });
      const input = { competencia: mes, valor: 29.9, formaPagamento: "CREDITO" as const, cartaoId: cartao.id, data: hoje };
      const saldo = await calcularSaldoAtual(user.id);
      await assert.rejects(fixas.pagar(fixa.id, user.id, { ...input, cartaoId: privado.id }));
      await assert.rejects(fixas.pagar(fixa.id, other.id, input));
      await assert.rejects(fixas.pagar(fixa.id, user.id, { ...input, cartaoId: undefined }));
      await Promise.all([fixas.pagar(fixa.id, user.id, input), fixas.pagar(fixa.id, user.id, input)]);
      assert.equal(await calcularSaldoAtual(user.id), saldo);
      assert.equal(await prisma.compra.count({ where: { userId: user.id } }), 1);
      const p = await prisma.pagamentoDespesaFixa.findUniqueOrThrow({ where: { despesaFixaId_competencia: { despesaFixaId: fixa.id, competencia: mes } }, include: { compra: { include: { fatura: true } } } });
      assert.equal(p.despesaId, null);
      assert.equal(Number(p.compra!.fatura.valorTotal), 29.9);
      assert.equal(p.compra!.fatura.mesReferencia, determinarCiclo(hoje, 1, 10).mesReferencia);
      assert.equal((await fixas.listar(user.id, mes)).itens[0].descricao, "Streaming");
      await assert.rejects(compraService.excluir(p.compraId!, user.id), /Despesas fixas/);
      await assert.rejects(fixas.pagar(fixa.id, user.id, { ...input, formaPagamento: "PIX", cartaoId: undefined }));
      await prisma.fatura.update({ where: { id: p.compra!.faturaId }, data: { valorPago: 1 } });
      await assert.rejects(fixas.estornar(fixa.id, user.id, mes), /pagamentos/);
      await prisma.fatura.update({ where: { id: p.compra!.faturaId }, data: { valorPago: 0 } });
      await fixas.estornar(fixa.id, user.id, mes);
      assert.equal(await calcularSaldoAtual(user.id), saldo);
      assert.equal(Number((await prisma.fatura.findUniqueOrThrow({ where: { id: p.compra!.faturaId } })).valorTotal), 0);
      assert.equal((await fixas.listar(user.id, mes)).resumo.pendente, 29.9);
    });
  } finally {
    await prisma.pagamentoDespesaFixa.deleteMany({ where: { despesaFixa: { userId: user.id } } });
    await prisma.user.deleteMany({ where: { id: { in: [user.id, other.id] } } });
    await prisma.$disconnect();
  }
});
