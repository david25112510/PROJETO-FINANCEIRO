// Transporte de e-mail falso carregado APENAS pelo servidor de testes E2E.
/* eslint-disable @typescript-eslint/no-require-imports -- Preload CommonJS do Node (--require), executado antes do Next.js. */
const fs = require("node:fs");
const path = require("node:path");
const database = new URL(process.env.DATABASE_URL);
if (!["127.0.0.1", "localhost"].includes(database.hostname) || database.pathname !== "/financeops_test"
    || process.env.RESEND_API_KEY !== "e2e-fake-key-never-sent") {
  throw new Error("Transporte E2E exige banco local isolado e chave falsa.");
}
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url ?? String(input);
  if (url === "https://api.resend.com/emails") {
    const message = JSON.parse(init.body);
    const mailbox = path.resolve("test-results/mailbox");
    fs.mkdirSync(mailbox, { recursive: true });
    fs.writeFileSync(path.join(mailbox, encodeURIComponent(message.to[0]) + ".json"), JSON.stringify(message));
    return Response.json({ id: "local-test-message" });
  }
  return originalFetch(input, init);
};
