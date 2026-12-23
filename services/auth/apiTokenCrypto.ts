import { createHash, randomBytes, timingSafeEqual } from "crypto";

export const API_TOKEN_PREFIX = "fops_";

export function gerarApiToken(): string {
  return API_TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function prefixoApiToken(token: string): string {
  return token.slice(0, API_TOKEN_PREFIX.length + 6);
}

export function formatoApiTokenValido(token: string): boolean {
  return token.startsWith(API_TOKEN_PREFIX) && token.length >= API_TOKEN_PREFIX.length + 32;
}

type RegistroApiToken = {
  tokenHash: string;
  revogadoEm: Date | null;
};

/** Confere formato, hash (tempo constante) e revogação de um token apresentado. */
export function apiTokenConfere(token: string, registro: RegistroApiToken | null): boolean {
  if (!registro || registro.revogadoEm) return false;
  if (!formatoApiTokenValido(token)) return false;
  const apresentado = Buffer.from(hashApiToken(token), "hex");
  const esperado = Buffer.from(registro.tokenHash, "hex");
  return apresentado.length === esperado.length && timingSafeEqual(apresentado, esperado);
}
