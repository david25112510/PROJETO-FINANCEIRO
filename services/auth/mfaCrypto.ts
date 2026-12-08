import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key() {
  const hex = process.env.MFA_ENCRYPTION_KEY;
  if (!hex || !/^[a-f0-9]{64}$/i.test(hex)) throw new Error("Configure MFA_ENCRYPTION_KEY com 32 bytes aleatórios em hexadecimal.");
  return Buffer.from(hex, "hex");
}
export function encryptMfa(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from("FinanceOps:MFA:v1"));
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return ["enc", "v1", iv.toString("hex"), cipher.getAuthTag().toString("hex"), data.toString("hex")].join(":");
}
export function decryptMfa(value: string): string {
  const parts = value.split(":");
  if (parts.length !== 5 || parts[0] !== "enc" || parts[1] !== "v1" || !/^[a-f0-9]{24}$/.test(parts[2]) || !/^[a-f0-9]{32}$/.test(parts[3]) || !/^(?:[a-f0-9]{2})+$/.test(parts[4])) throw new Error("Segredo MFA precisa de migração ou está inválido.");
  const cipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(parts[2], "hex"));
  cipher.setAAD(Buffer.from("FinanceOps:MFA:v1"));
  cipher.setAuthTag(Buffer.from(parts[3], "hex"));
  return Buffer.concat([cipher.update(Buffer.from(parts[4], "hex")), cipher.final()]).toString("utf8");
}
// Códigos aleatórios de 80 bits; hash com domínio e usuário para impedir intercâmbio.
export function hashBackup(userId: string, code: string): string {
  return "sha256:" + createHash("sha256").update(JSON.stringify(["FinanceOps:backup:v1", userId, code.trim().toLowerCase()])).digest("hex");
}
