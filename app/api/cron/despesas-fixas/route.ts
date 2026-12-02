import { timingSafeEqual } from "node:crypto";
import { enviarLembretesFixas } from "@/services/despesasFixas/lembreteFixaService";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const recebido = Buffer.from(req.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return Response.json({ erro: "Não autorizado." }, { status: 401 });
  const resultado = await enviarLembretesFixas();
  return Response.json(resultado, { status: resultado.configurado && !resultado.falhas ? 200 : 503 });
}
