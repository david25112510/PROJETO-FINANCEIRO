import type { ApiResponse } from "@/lib/api-response";
import type { despesaFixaService } from "@/services/despesasFixas/despesaFixaService";
export type PainelFixas = Awaited<ReturnType<typeof despesaFixaService.listar>>;
export type ItemFixo = PainelFixas["itens"][number];
export function hojeBrasil() { return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); }
export async function apiFixas<T>(caminho: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch("/api/v1/despesas-fixas" + caminho, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const resposta: ApiResponse<T> = await r.json();
  if (!resposta.sucesso) throw new Error(resposta.erro?.mensagem ?? "Não foi possível concluir a operação.");
  return resposta.dados as T;
}
