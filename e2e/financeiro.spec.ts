import { test, expect } from "@playwright/test";
import { randomUUID, createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/prisma";

test.afterAll(async () => { await prisma.$disconnect(); });
test.beforeEach(async () => {
  // Somente os buckets deste navegador, no banco local dedicado, entre cenários.
  const keys = ["cadastro:desconhecido", "login:desconhecido"];
  await prisma.rateLimitBucket.deleteMany({ where: { chave: { in: keys.map(key => createHash("sha256").update(key).digest("hex")) } } });
});

test("cadastro, login, foco modal, lançamento, pagamento e estorno sem WhatsApp", async ({ page }) => {
  const email = `e2e-${randomUUID()}@example.test`;
  const password = "TesteLocalSeguro123!";
  const mailbox = path.resolve("test-results/mailbox", encodeURIComponent(email) + ".json");
  let userId: string | undefined;
  try {
    await page.goto("/criar-conta");
    await page.getByLabel("Nome", { exact: true }).fill("Teste navegador");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByLabel("Confirmar senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Criar conta", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Conta criada");
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    userId = user.id;
    expect(user.emailVerifiedAt).toBeNull();
    await page.goto("/login");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /Confirme seu e-mail/ })).toBeVisible();
    // Link real com transporte falso: nenhum e-mail sai do ambiente de teste.
    const message = JSON.parse(fs.readFileSync(mailbox, "utf8"));
    const confirmationUrl = message.text.match(/http:\/\/localhost:3107\/confirmar-email\?token=[A-Za-z0-9_-]+/)[0];
    await page.goto(confirmationUrl);
    await page.getByRole("button", { name: "Confirmar e-mail", exact: true }).click();
    await expect(page.getByText(/E-mail confirmado/i)).toBeVisible();
    await page.goto("/login");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("link", { name: "WhatsApp", exact: true })).toHaveCount(0);
    for (const route of ["/api/v1/whatsapp/status", "/api/v1/whatsapp/openwa", "/api/v1/whatsapp/webhook", "/api/cron/despesas-fixas"]) {
      expect((await page.request.get(route)).status()).toBe(404);
    }
    expect((await page.request.post("/api/v1/whatsapp/openwa", { data: {} })).status()).toBe(404);
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    const tokenResponse = await page.request.post("/api/v1/auth/tokens", { data: { nome: "Agente E2E" } });
    expect(tokenResponse.status()).toBe(201);
    const token = (await tokenResponse.json()).dados;
    const agentHeaders = { Authorization: `Bearer ${token.token}` };
    const agentExpense = await page.request.post("/api/v1/despesas", { headers: agentHeaders, data: { descricao: "Agente E2E", valor: 1, data: hoje } });
    expect(agentExpense.status()).toBe(201);
    const expenseId = (await agentExpense.json()).dados[0].id;
    expect((await page.request.delete(`/api/v1/despesas/${expenseId}`, { headers: agentHeaders })).ok()).toBeTruthy();
    expect((await page.request.delete(`/api/v1/auth/tokens/${token.id}`)).ok()).toBeTruthy();
    expect((await page.request.get("/api/v1/dashboard", { headers: agentHeaders })).status()).toBe(401);
    const receita = await page.request.post("/api/v1/receitas", { data: { descricao: "Receita E2E", valor: 500, data: hoje } });
    expect(receita.ok()).toBeTruthy();
    await page.goto("/metas");
    const abrir = page.getByRole("button", { name: "Nova meta", exact: true });
    await abrir.click();
    const dialog = page.getByRole("dialog", { name: "Nova meta", exact: true });
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press(i < 20 ? "Tab" : "Shift+Tab");
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBeTruthy();
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(abrir).toBeFocused();
    await page.goto("/despesas-fixas");
    await page.getByRole("button", { name: "+ Nova despesa fixa", exact: true }).click();
    const cadastro = page.getByRole("dialog", { name: "Nova despesa fixa", exact: true });
    await cadastro.getByLabel("Nome da despesa", { exact: true }).fill("Internet E2E");
    await cadastro.getByLabel("Valor mensal previsto (R$)", { exact: true }).fill("100");
    await cadastro.getByLabel("Criar categoria", { exact: true }).fill("Serviços E2E");
    await cadastro.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(cadastro.getByLabel("Categoria", { exact: true })).not.toHaveValue("");
    await expect(cadastro.getByText(/WhatsApp|lembrete/i)).toHaveCount(0);
    await cadastro.getByRole("button", { name: "Salvar previsão", exact: true }).click();
    await expect(cadastro).toHaveCount(0);
    const conta = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Internet E2E", exact: true }) });
    await conta.getByRole("button", { name: "Pagar despesa", exact: true }).click();
    const pagamento = page.getByRole("dialog");
    await pagamento.getByRole("button", { name: /Registrar pagamento/i }).click();
    await expect(pagamento).toHaveCount(0);
    await expect(conta.getByRole("button", { name: "Estornar pagamento", exact: true })).toBeVisible();
    let dashboard = await (await page.request.get("/api/v1/dashboard")).json();
    expect(dashboard.dados.saldoAtual).toBe(400);
    await conta.getByRole("button", { name: "Estornar pagamento", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(conta.getByRole("button", { name: "Pagar despesa", exact: true })).toBeVisible();
    dashboard = await (await page.request.get("/api/v1/dashboard")).json();
    expect(dashboard.dados.saldoAtual).toBe(500);
    await page.goto("/despesas");
    await page.getByRole("main").getByRole("button", { name: "Novo lançamento", exact: true }).click();
    await page.getByRole("dialog").getByLabel("Repetição", { exact: true }).selectOption("recorrente");
    await expect(page.getByRole("dialog").getByText(/12 ocorrências/)).toBeVisible();
  } finally {
    if (fs.existsSync(mailbox)) fs.unlinkSync(mailbox);
    if (!userId) userId = (await prisma.user.findUnique({ where: { email } }))?.id;
    if (userId) {
      await prisma.pagamentoDespesaFixa.deleteMany({ where: { despesaFixa: { userId } } });
      await prisma.user.delete({ where: { id: userId } });
    }
  }
});
