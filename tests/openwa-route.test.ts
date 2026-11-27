import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { it } from "node:test";

it("webhook HTTP recusa eventos não autenticados e aceita probe sem acessar banco", async () => {
  const previous = { ...process.env };
  try {
    process.env.DATABASE_URL ||= "postgresql://unused:unused@localhost:5432/unused";
    process.env.WHATSAPP_PROVIDER = "openwa";
    process.env.OPENWA_BASE_URL = "https://gateway.example/api";
    process.env.OPENWA_API_KEY = "test-key";
    process.env.OPENWA_SESSION_ID = "session";
    process.env.OPENWA_WEBHOOK_SECRET = "x".repeat(64);
    const { POST } = await import("@/app/api/v1/whatsapp/openwa/route");
    const request = (body: string, signed = true) => new Request("http://localhost/api/v1/whatsapp/openwa", {
      method: "POST", body,
      headers: signed ? { "X-OpenWA-Signature": `sha256=${createHmac("sha256", process.env.OPENWA_WEBHOOK_SECRET!).update(body).digest("hex")}` } : {},
    });
    const probe = JSON.stringify({ event: "test", sessionId: "session", data: {} });
    assert.equal((await POST(request(probe))).status, 200);
    assert.equal((await POST(request(probe, false))).status, 403);
    assert.equal((await POST(request(probe.replace('"session"', '"other"')))).status, 400);
    assert.equal((await POST(request("{"))).status, 400);
    assert.equal((await POST(request("a".repeat(65537)))).status, 413);
    delete process.env.OPENWA_API_KEY;
    assert.equal((await POST(request(probe))).status, 503);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
