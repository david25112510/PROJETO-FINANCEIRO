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

    const email = `${randomUUID()}@example.test`;
    const senha = "SenhaForte123";
    const user = await userService.createUser({ name: "Teste confirmação", email, password: senha }, null);
    try {
      assert.equal(user.emailVerifiedAt, null);
      await assert.rejects(
        authService.login(email, senha, {}),
        (error: unknown) => (error as { codigo?: string }).codigo === "EMAIL_NAO_CONFIRMADO",
      );

      const token = randomUUID();
      await emailConfirmationTokenRepository.replaceForUser({
        userId: user.id,
        tokenHash: hashTokenConfirmacao(token),
        expiresAt: new Date(Date.now() + 60_000),
      });
      // Apenas o hash fica persistido.
      const stored = await prisma.emailConfirmationToken.findFirst({ where: { userId: user.id } });
      assert.equal(stored?.tokenHash, hashTokenConfirmacao(token));
      assert.notEqual(stored?.tokenHash, token);

      await emailConfirmationService.confirmar(token, "127.0.0.1");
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
      await prisma.auditLog.deleteMany({ where: { userId: user.id } });
      await prisma.user.deleteMany({ where: { id: user.id } });
      await prisma.$disconnect();
    }
  },
);
