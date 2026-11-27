import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { extrairMensagemOpenWA, verificarAssinaturaOpenWA } from "@/services/whatsapp/openwaWebhook";
import { criarProvedorOpenWA } from "@/services/whatsapp/openwaProvider";
import { executarComandoOpenWA } from "@/services/whatsapp/openwaCommandService";
import type { Prisma } from "@prisma/client";

const phone = "5511999999999";
const secret = "a".repeat(64);
function evento(overrides = {}) {
  return { event: "message.received", sessionId: "financeops", data: { id: "msg-1", from: `${phone}@c.us`, chatId: `${phone}@c.us`, body: "gastei 50 no mercado", type: "text", kind: "individual", fromMe: false, isGroup: false, ...overrides } };
}

describe("contrato OpenWA", () => {
  it("valida HMAC sobre o corpo exato e rejeita adulteração/assinatura ausente", () => {
    const body = JSON.stringify(evento());
    const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    assert.equal(verificarAssinaturaOpenWA(body, signature, secret), true);
    assert.equal(verificarAssinaturaOpenWA(body + " ", signature, secret), false);
    assert.equal(verificarAssinaturaOpenWA(body, null, secret), false);
    assert.equal(verificarAssinaturaOpenWA(body, "sha256=abc", secret), false);
    assert.equal(verificarAssinaturaOpenWA(body, signature, ""), false);
  });
  it("preserva chave entre reentregas e separa sessões e mensagens", () => {
    const a = extrairMensagemOpenWA(evento(), "financeops")!;
    const b = extrairMensagemOpenWA({ ...evento(), deliveryId: "outro" }, "financeops")!;
    assert.equal(a.chave, b.chave);
    assert.notEqual(a.chave, extrairMensagemOpenWA(evento({ id: "msg-2" }), "financeops")!.chave);
    assert.notEqual(a.chave, extrairMensagemOpenWA({ ...evento(), sessionId: "outra" }, "outra")!.chave);
    assert.equal(a.numero, phone);
    assert.throws(() => extrairMensagemOpenWA(evento(), "outra"));
  });
  it("ignora ecos, grupos, mídia, canais e eventos de status", () => {
    for (const override of [{ fromMe: true }, { isGroup: true }, { type: "image" }, { kind: "channel" }, { isStatusBroadcast: true }, { from: "123@g.us" }, { chatId: "123@g.us" }]) {
      assert.equal(extrairMensagemOpenWA(evento(override), "financeops"), null);
    }
    assert.equal(extrairMensagemOpenWA({ ...evento(), event: "test", data: {} }, "financeops"), null);
    assert.throws(() => extrairMensagemOpenWA(evento({ fromMe: undefined }), "financeops"));
  });
  it("não confunde @lid com telefone e aceita somente resolução explícita", () => {
    const lid = { from: "123456789@lid", chatId: "123456789@lid", isLidSender: true };
    assert.equal(extrairMensagemOpenWA(evento(lid), "financeops"), null);
    assert.equal(extrairMensagemOpenWA(evento({ ...lid, senderPhone: phone }), "financeops")!.numero, phone);
  });
  it("envia ao endpoint da sessão com chave no header e telefone normalizado", async () => {
    const provider = criarProvedorOpenWA({ baseUrl: "https://gateway.example/api", apiKey: "key", sessionId: "session/id", webhookSecret: secret }, async (url, options) => {
      assert.equal(url, "https://gateway.example/api/sessions/session%2Fid/messages/send-text");
      assert.equal(new Headers(options?.headers).get("X-API-Key"), "key");
      assert.deepEqual(JSON.parse(options?.body as string), { chatId: `${phone}@c.us`, text: "ok" });
      assert.equal(options?.redirect, "error");
      return new Response("{}", { status: 200 });
    });
    await provider.enviarMensagem("+55 (11) 99999-9999", "ok");
  });
  it("propaga falha de envio para permitir retry, sem incluir corpo ou credenciais", async () => {
    const provider = criarProvedorOpenWA({ baseUrl: "https://gateway.example/api", apiKey: "secret", sessionId: "session", webhookSecret: secret }, async () => new Response("sensitive", { status: 503 }));
    await assert.rejects(provider.enviarMensagem(phone, "ok"), { message: "OpenWA respondeu HTTP 503." });
  });
});

function transacaoFake(telefones: unknown[]) {
  const writes: { tabela: string; data: Record<string, unknown> }[] = [];
  const create = (tabela: string) => async ({ data }: { data: Record<string, unknown> }) => { writes.push({ tabela, data }); return { id: "created" }; };
  const tx = {
    telefoneWhatsapp: { findMany: async () => telefones, updateMany: async () => ({ count: 0 }) },
    receita: { create: create("receita") }, despesa: { create: create("despesa") },
    auditLog: { create: create("audit") }, mensagemWhatsapp: { create: create("historico") },
  } as unknown as Prisma.TransactionClient;
  return { tx, writes };
}

describe("comandos OpenWA", () => {
  it("não executa nem responde para número desconhecido ou vínculo ambíguo", async () => {
    for (const records of [[], [{ userId: "a" }, { userId: "b" }]]) {
      const { tx, writes } = transacaoFake(records);
      assert.equal((await executarComandoOpenWA(tx, { chave: "key", numero: phone, texto: "gastei 50 no mercado" })).resposta, null);
      assert.equal(writes.length, 0);
    }
  });
  it("grava despesa e auditoria somente para o dono do telefone verificado", async () => {
    const { tx, writes } = transacaoFake([{ userId: "owner", verificado: true }]);
    const result = await executarComandoOpenWA(tx, { chave: "key", numero: phone, texto: "gastei 50 no mercado" });
    assert.equal(result.userId, "owner");
    assert.equal(writes[0].tabela, "despesa");
    assert.equal(writes[0].data.valor, 50);
    assert.ok(writes.every((write) => write.data.userId === "owner"));
    assert.equal(writes[1].tabela, "audit");
  });
  it("recusa valores ambíguos e negativos sem criar lançamentos", async () => {
    for (const texto of ["gastei 1.000,00 no mercado", "gastei -50 no mercado", "gastei 12,345 no mercado", "recebi 10000000000 de salário"]) {
      const { tx, writes } = transacaoFake([{ userId: "owner", verificado: true }]);
      await executarComandoOpenWA(tx, { chave: "key", numero: phone, texto });
      assert.ok(writes.every((write) => write.tabela === "historico"));
    }
  });
  it("não executa comando financeiro enquanto o vínculo não estiver confirmado", async () => {
    const { tx, writes } = transacaoFake([{ id: "phone", userId: "owner", verificado: false }]);
    const result = await executarComandoOpenWA(tx, { chave: "key", numero: phone, texto: "gastei 50 no mercado" });
    assert.match(result.resposta!, /Código inválido/);
    assert.ok(writes.every((write) => write.tabela === "historico"));
  });
});
