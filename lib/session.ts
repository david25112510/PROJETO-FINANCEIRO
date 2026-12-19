import "server-only";
import { cookies, headers } from "next/headers";
import { authService, type SafeUser, type RequestMeta } from "@/services/auth/authService";
import { apiTokenService } from "@/services/auth/apiTokenService";
import { SESSION_COOKIE_NAME } from "@/lib/constants";

export async function getRequestMeta(): Promise<RequestMeta> {
  const headersList = await headers();
  return {
    userAgent: headersList.get("user-agent"),
    ipAddress: process.env.VERCEL === "1"
      ? (headersList.get("x-vercel-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ?? null)
      : process.env.TRUST_PROXY_HEADERS === "true" ? (headersList.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ?? null) : null,
  };
}

/**
 * Lê o cookie de sessão e valida contra o banco (via authService).
 * Usado em Server Components e nas rotas de API — fonte de verdade da autenticação,
 * complementando a checagem leve feita no middleware.
 */
export async function getCurrentUser(): Promise<SafeUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return authService.validateSession(token);
}

/**
 * Sessão do navegador OU token pessoal de API (Authorization: Bearer fops_...).
 * Usado SOMENTE nas rotas de lançamento/consulta do agente (despesas,
 * receitas, categorias — incluindo criar categoria —, cartões e excluir despesa por id). Rotas de conta, senha, 2FA e gestão de
 * tokens continuam usando getCurrentUser() — token não gerencia a conta.
 * Se um Bearer for apresentado e for inválido, não há fallback para a sessão.
 */
export async function getCurrentUserOrApiToken(): Promise<SafeUser | null> {
  const headersList = await headers();
  const authorization = headersList.get("authorization");
  if (authorization) {
    const [scheme, token] = authorization.split(" ");
    if (scheme?.toLowerCase() !== "bearer" || !token) return null;
    return apiTokenService.autenticar(token.trim());
  }
  return getCurrentUser();
}
