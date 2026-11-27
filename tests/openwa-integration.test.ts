import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";

it("OpenWA: concorrência, rollback e retry de resposta em PostgreSQL", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/financeops_test", "Use somente o banco local financeops_test.");
  process.env.DATABASE_URL = url.toString();
  const { prisma } = await import("@/lib/prisma");
  const { processarMensagemOpenWA } = await import("@/services/whatsapp/openwaInboxService");
  const user = await prisma.user.create({ data: { name: "Teste OpenWA", email: `${randomUUID()}@example.test`, passwordHash: "test-only" } });
  const numero = `5511${Date.now().toString().slice(-9)}`;
  const chave = randomUUID();
  const rollbackChave = randomUUID();
  let enviados = 0;
  let falharEnvio = true;
  const provider = { nome: "teste", async enviarMensagem() { if (falharEnvio) throw new Error("offline"); enviados++; } };
  try {
    await prisma.telefoneWhatsapp.create({ data: { userId: user.id, numero: `+${numero}`, verificado: true } });
    const mensagem = { chave, numero, texto: "gastei 50 no mercado" };
    // A resposta pode falhar depois do commit. Todas as entregas concorrentes devem gerar só uma despesa.
    const resultados = await Promise.allSettled(Array.from({ length: 4 }, () => processarMensagemOpenWA(mensagem, provider)));
    assert.ok(resultados.every((r) => r.status === "rejected"));
    assert.equal(await prisma.despesa.count({ where: { userId: user.id } }), 1);
    assert.equal(await prisma.auditLog.count({ where: { userId: user.id, action: "CREATE" } }), 1);
    assert.equal(await prisma.mensagemWhatsapp.count({ where: { userId: user.id } }), 1);
    falharEnvio = false;
    await processarMensagemOpenWA(mensagem, provider);
    await processarMensagemOpenWA(mensagem, provider);
    assert.equal(enviados, 1);
    assert.equal(await prisma.despesa.count({ where: { userId: user.id } }), 1);
    assert.ok((await prisma.eventoOpenWA.findUniqueOrThrow({ where: { chave } })).respostaEnviadaEm);

    // Falha após o INSERT financeiro: transação e recibo precisam ser revertidos juntos.
    const dbFalha = prisma.$extends({ query: { auditLog: { async create() { throw new Error("auditoria indisponível"); } } } });
    await assert.rejects(processarMensagemOpenWA({ ...mensagem, chave: rollbackChave }, provider, dbFalha as unknown as typeof prisma), /auditoria indisponível/);
    assert.equal(await prisma.eventoOpenWA.count({ where: { chave: rollbackChave } }), 0);
    assert.equal(await prisma.despesa.count({ where: { userId: user.id } }), 1);
    await processarMensagemOpenWA({ ...mensagem, chave: rollbackChave }, provider);
    assert.equal(await prisma.despesa.count({ where: { userId: user.id } }), 2);
  } finally {
    await prisma.auditLog.deleteMany({ where: { userId: user.id } });
    await prisma.mensagemWhatsapp.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
});
