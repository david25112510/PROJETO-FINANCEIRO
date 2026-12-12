"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ApiResponse } from "@/lib/api-response";
import { formatarMoeda } from "@/lib/format";
import type { CalendarioMes } from "@/services/calendario/calendarioService";
import { ItemVencimentoLinha } from "@/features/calendario/CalendarioPage";

/**
 * Faixa de alertas no dashboard: vencimentos atrasados e dos próximos
 * 3 dias. Some quando não há nada vencendo (e em caso de erro, para
 * não poluir a tela inicial).
 */
export function AlertaVencimentos() {
  const [dados, setDados] = useState<CalendarioMes | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/v1/calendario")
      .then(async (res) => {
        const body: ApiResponse<CalendarioMes> = await res.json();
        if (ativo && body.sucesso && body.dados) setDados(body.dados);
      })
      .catch(() => {});
    return () => { ativo = false; };
  }, []);

  if (!dados || dados.alertas.length === 0) return null;

  const atrasados = dados.alertas.filter((a) => a.status === "ATRASADO");
  const totalAtrasado = atrasados.reduce((s, a) => s + a.valor, 0);

  return (
    <section aria-label="Alertas de vencimento" className="rounded-2xl border border-warning-500 bg-warning-50 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          ⚠️ {atrasados.length > 0
            ? `${atrasados.length} vencimento${atrasados.length > 1 ? "s" : ""} atrasado${atrasados.length > 1 ? "s" : ""} (${formatarMoeda(totalAtrasado)})`
            : "Vencimentos chegando"}
          {dados.alertas.length > atrasados.length
            ? ` e ${dados.alertas.length - atrasados.length} vencendo em até 3 dias`
            : ""}
        </h2>
        <Link href="/calendario" className="text-sm font-medium text-navy-700 underline underline-offset-2">
          Ver calendário completo
        </Link>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {dados.alertas.slice(0, 5).map((item) => (
          <ItemVencimentoLinha key={item.id} item={item} />
        ))}
      </ul>
      {dados.alertas.length > 5 && (
        <p className="mt-2 text-sm text-graphite-600">
          E mais {dados.alertas.length - 5} no <Link href="/calendario" className="underline underline-offset-2">calendário</Link>.
        </p>
      )}
    </section>
  );
}
