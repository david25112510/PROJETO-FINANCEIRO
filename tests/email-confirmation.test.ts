import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { it } from "node:test";

it("confirmação de e-mail: hash SHA-256 e validade de 24h", async () => {
  process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/financeops_test";
  const { hashTokenConfirmacao, DURACAO_TOKEN_CONFIRMACAO_MS } = await import(
    "@/services/auth/emailConfirmationService"
  );
  assert.equal(DURACAO_TOKEN_CONFIRMACAO_MS, 24 * 60 * 60 * 1000);
  assert.equal(
    hashTokenConfirmacao("token-de-teste"),
    createHash("sha256").update("token-de-teste").digest("hex"),
  );
  assert.notEqual(hashTokenConfirmacao("token-de-teste"), "token-de-teste");
});

it(
  "confirmação de e-mail: cadastro nasce não verificado, login bloqueia e token é de uso único",
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test");
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    const { prisma } = await import("@/lib/prisma");
    const { userService } = await import("@/services/auth/userService");
    const { authService } = await import("@/services/auth/authService");
    const { emailConfirmationService, hashTokenConfirmacao } = await import(
      "@/services/auth/emailConfirmationService"
    );
    const { emailConfirmationTokenRepository } = await import(
      "@/repositories/emailConfirmationTokenRepository"
    );

    const originalFetch = globalThis.fetch;
    const oldPolicy = process.env.REQUIRE_EMAIL_CONFIRMATION;
    const oldKey = process.env.RESEND_API_KEY;
    const oldFrom = process.env.EMAIL_FROM;
    const email = `${randomUUID()}@example.test`;
    const senha = "SenhaForte123";
    const user = await userService.createUser({ name: "Teste confirmação", email, password: senha }, null);
    try {
      assert.equal(user.emailVerifiedAt, null);
      delete process.env.REQUIRE_EMAIL_CONFIRMATION;
      const automatico = await authService.login(email, senha, {});
      assert.equal(automatico.requerTotp, false);
      if (automatico.requerTotp) throw new Error("Sessão esperada");
      assert.ok(await authService.validateSession(automatico.token));
      process.env.REQUIRE_EMAIL_CONFIRMATION = "true";
      assert.equal(await authService.validateSession(automatico.token), null);
      await assert.rejects(
        authService.login(email, senha, {}),
        (error: unknown) => (error as { codigo?: string }).codigo === "EMAIL_NAO_CONFIRMADO",
      );

      const token = randomUUID();
      await emailConfirmationTokenRepository.createForUser({
        userId: user.id,
        tokenHash: hashTokenConfirmacao(token),
        expiresAt: new Date(Date.now() + 60_000),
      });
      // Apenas o hash fica persistido.
      const stored = await prisma.emailConfirmationToken.findFirst({ where: { userId: user.id } });
      assert.equal(stored?.tokenHash, hashTokenConfirmacao(token));
      assert.notEqual(stored?.tokenHash, token);

      delete process.env.RESEND_API_KEY;
      delete process.env.EMAIL_FROM;
      assert.equal(emailConfirmationService.configurado(), false);
      assert.equal(await emailConfirmationService.solicitarParaUsuario(user, "https://example.test"), false);
      process.env.RESEND_API_KEY = "fake-test-only";
      process.env.EMAIL_FROM = "test@example.test";
      assert.equal(emailConfirmationService.configurado(), true);

      // Both provider and transport failures must preserve the old valid link.
      globalThis.fetch = async () => new Response(null, { status: 503 });
      assert.equal(await emailConfirmationService.solicitarParaUsuario(user, "https://example.test"), false);
      assert.equal(await prisma.emailConfirmationToken.count({ where: { userId: user.id } }), 1);
      assert.ok(await prisma.emailConfirmationToken.findUnique({ where: { tokenHash: hashTokenConfirmacao(token) } }));
      globalThis.fetch = async () => { throw new Error("Simulated mail timeout"); };
      assert.equal(await emailConfirmationService.solicitarParaUsuario(user, "https://example.test"), false);
      assert.equal(await prisma.emailConfirmationToken.count({ where: { userId: user.id } }), 1);
      assert.equal(await emailConfirmationService.reenviar(email, "https://example.test"), true);
      assert.equal(await emailConfirmationService.reenviar("unknown@example.test", "https://example.test"), true);

      globalThis.fetch = async () => new Response("{}", { status: 200 });
      assert.equal(await emailConfirmationService.solicitarParaUsuario(user, "https://example.test"), true);
      assert.equal(await prisma.emailConfirmationToken.count({ where: { userId: user.id } }), 2);
      // Either delivered link works; confirming invalidates all sibling tokens.
      await emailConfirmationService.confirmar(token, "127.0.0.1");
      assert.equal(await prisma.emailConfirmationToken.count({ where: { userId: user.id } }), 0);
      const confirmado = await prisma.user.findUnique({ where: { id: user.id } });
      assert.ok(confirmado?.emailVerifiedAt);
      assert.equal(
        await prisma.auditLog.count({ where: { userId: user.id, action: "EMAIL_CONFIRMADO" } }),
        1,
      );

      // Uso único: o mesmo link não confirma de novo.
      await assert.rejects(emailConfirmationService.confirmar(token), /inválido ou expirado/);

      const login = await authService.login(email, senha, {});
      assert.equal(login.requerTotp, false);
    } finally {
      if (oldPolicy === undefined) delete process.env.REQUIRE_EMAIL_CONFIRMATION; else process.env.REQUIRE_EMAIL_CONFIRMATION = oldPolicy;
      globalThis.fetch = originalFetch;
      if (oldKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = oldKey;
      if (oldFrom === undefined) delete process.env.EMAIL_FROM; else process.env.EMAIL_FROM = oldFrom;
      await prisma.auditLog.deleteMany({ where: { userId: user.id } });
      await prisma.user.deleteMany({ where: { id: user.id } });
      await prisma.$disconnect();
    }
  },
);
