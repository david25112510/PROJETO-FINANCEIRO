"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ApiResponse } from "@/lib/api-response";
import { formatarMoeda } from "@/lib/format";
import type { ProjecaoFluxo } from "@/services/projecao/possoGastar";

/**
 * Resumo "Posso gastar?" no dashboard: quanto dá para gastar hoje sem
 * ficar negativo nos próximos 30 dias. Some em caso de erro.
 */
export function PossoGastarResumo() {
  const [dados, setDados] = useState<ProjecaoFluxo | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/v1/projecao")
      .then(async (res) => {
        const body: ApiResponse<ProjecaoFluxo> = await res.json();
        if (ativo && body.sucesso && body.dados) setDados(body.dados);
      })
      .catch(() => {});
    return () => { ativo = false; };
  }, []);

  if (!dados) return null;
  const negativo = dados.possoGastarHoje < 0;

  return (
    <section
      aria-label="Posso gastar"
      className={`rounded-2xl border p-5 ${negativo ? "border-danger-500 bg-danger-50" : "border-[#d8eadf] bg-[#eff8f2]"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          {negativo
            ? `💸 Faltam ${formatarMoeda(Math.abs(dados.possoGastarHoje))} para cobrir os próximos 30 dias`
            : `💸 Você pode gastar até ${formatarMoeda(dados.possoGastarHoje)} sem ficar negativo nos próximos 30 dias`}
        </h2>
        <Link href="/posso-gastar" className="text-sm font-medium text-navy-700 underline underline-offset-2">
          Ver projeção completa
        </Link>
      </div>
    </section>
  );
}
