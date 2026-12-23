"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { IndicatorCard } from "@/components/ui/IndicatorCard";
import type { ApiResponse } from "@/lib/api-response";
import { formatarData, formatarMoeda } from "@/lib/format";
import type { CalendarioMes } from "@/services/calendario/calendarioService";
import { ROTULOS_TIPO, type ItemVencimento, type StatusVencimento } from "@/services/calendario/vencimentos";

const ROTULOS_STATUS: Record<StatusVencimento, string> = {
  PAGO: "Pago",
  ATRASADO: "Atrasado",
  VENCE_EM_BREVE: "Vence em breve",
  PENDENTE: "A vencer",
  SEM_DATA: "Sem dia definido",
};

const CORES_STATUS: Record<StatusVencimento, string> = {
  PAGO: "bg-success-50 text-success-600",
  ATRASADO: "bg-danger-50 text-danger-600",
  VENCE_EM_BREVE: "bg-warning-50 text-warning-600",
  PENDENTE: "bg-navy-50 text-navy-600",
  SEM_DATA: "bg-graphite-100 text-graphite-600",
};

function hojeBrasil() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function deslocarMes(mes: string, distancia: number) {
  const [ano, numero] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, numero - 1 + distancia, 1)).toISOString().slice(0, 7);
}

function rotuloPrazo(item: ItemVencimento) {
  if (item.diasParaVencer === null) return null;
  if (item.status === "PAGO") return null;
  if (item.diasParaVencer < 0) return `há ${Math.abs(item.diasParaVencer)} dia${item.diasParaVencer === -1 ? "" : "s"}`;
  if (item.diasParaVencer === 0) return "vence hoje";
  if (item.diasParaVencer === 1) return "vence amanhã";
  return `em ${item.diasParaVencer} dias`;
}

export function ItemVencimentoLinha({ item }: { item: ItemVencimento }) {
  const prazo = rotuloPrazo(item);
  return (
    <li className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${item.status === "ATRASADO" ? "border-danger-500 bg-danger-50" : item.status === "VENCE_EM_BREVE" ? "border-warning-500 bg-warning-50" : "border-graphite-200 bg-surface"}`}>
      <div className="min-w-0">
        <Link href={item.href} className="font-medium text-navy-700 underline-offset-2 hover:underline">
          {item.descricao}
        </Link>
        <p className="mt-0.5 text-xs text-graphite-500">
          {ROTULOS_TIPO[item.tipo]}
          {item.data ? ` · ${formatarData(item.data)}` : ""}
          {item.estimado ? " (estimado)" : ""}
          {prazo ? ` · ${prazo}` : ""}
          {item.detalhe ? ` · ${item.detalhe}` : ""}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <span className="font-semibold">{formatarMoeda(item.valor)}</span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${CORES_STATUS[item.status]}`}>
          {ROTULOS_STATUS[item.status]}
        </span>
      </div>
    </li>
  );
}

export function CalendarioPage() {
  const [mes, setMes] = useState(hojeBrasil().slice(0, 7));
  const [dados, setDados] = useState<CalendarioMes | null>(null);
  const [estado, setEstado] = useState<"carregando" | "sucesso" | "erro">("carregando");

  useEffect(() => {
    let ativo = true;
    fetch(`/api/v1/calendario?mes=${mes}`)
      .then(async (res) => {
        const body: ApiResponse<CalendarioMes> = await res.json();
        if (!ativo) return;
        if (!body.sucesso || !body.dados) { setEstado("erro"); return; }
        setDados(body.dados);
        setEstado("sucesso");
      })
      .catch(() => { if (ativo) setEstado("erro"); });
    return () => { ativo = false; };
  }, [mes]);

  const trocarMes = (novoMes: string) => { setEstado("carregando"); setMes(novoMes); };

  const porDia = useMemo(() => {
    const grupos = new Map<string, ItemVencimento[]>();
    for (const item of dados?.itens ?? []) {
      if (!item.data) continue;
      grupos.set(item.data, [...(grupos.get(item.data) ?? []), item]);
    }
    return [...grupos.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [dados]);

  const nomeMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${mes}-01T00:00:00Z`));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-aqua-600">Planejamento mensal</p>
        <h1 className="mt-1 text-2xl font-semibold">Calendário de vencimentos</h1>
        <p className="mt-1 text-sm text-graphite-500">
          Despesas fixas, faturas, financiamentos e despesas futuras em um lugar só, para nada vencer sem você ver.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <Button variant="secondary" onClick={() => trocarMes(deslocarMes(mes, -1))}>← Mês anterior</Button>
        <FormField label="Mês de referência" type="month" value={mes}
          onChange={(e) => { if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(e.target.value)) trocarMes(e.target.value); }} />
        <Button variant="secondary" onClick={() => trocarMes(deslocarMes(mes, 1))}>Próximo mês →</Button>
        <Button variant="secondary" onClick={() => trocarMes(hojeBrasil().slice(0, 7))}>Mês atual</Button>
      </div>

      {estado === "carregando" && <p className="text-sm text-graphite-500">Carregando vencimentos…</p>}
      {estado === "erro" && <p className="text-sm text-danger-600">Não foi possível carregar o calendário. Tente novamente.</p>}

      {estado === "sucesso" && dados && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <IndicatorCard titulo="Total a vencer no mês" estado="sucesso" valor={formatarMoeda(dados.resumo.totalAberto)} descricao="Sem contar o que já foi pago" />
            <IndicatorCard titulo="Já pago no mês" estado="sucesso" tom="sucesso" valor={formatarMoeda(dados.resumo.totalPago)} />
            <IndicatorCard titulo="Atrasado no mês" estado="sucesso" tom={dados.resumo.totalAtrasado > 0 ? "critico" : "neutro"} valor={formatarMoeda(dados.resumo.totalAtrasado)} />
            <IndicatorCard titulo="Vencendo em até 3 dias" estado="sucesso" tom="atencao" valor={String(dados.alertas.filter((a) => a.status === "VENCE_EM_BREVE").length)} />
          </div>

          {dados.alertas.length > 0 && (
            <section aria-label="Alertas de vencimento">
              <h2 className="mb-3 text-lg font-semibold">⚠️ Precisa de atenção</h2>
              <ul className="flex flex-col gap-2">
                {dados.alertas.map((item) => <ItemVencimentoLinha key={item.id} item={item} />)}
              </ul>
            </section>
          )}

          <section aria-label={`Vencimentos de ${nomeMes}`}>
            <h2 className="mb-3 text-lg font-semibold capitalize">{nomeMes}</h2>
            {porDia.length === 0 && (
              <p className="text-sm text-graphite-500">Nenhum vencimento neste mês.</p>
            )}
            <div className="flex flex-col gap-5">
              {porDia.map(([dia, itens]) => (
                <div key={dia}>
                  <h3 className="mb-2 text-sm font-semibold text-graphite-600">
                    {new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "UTC" })
                      .format(new Date(`${dia}T00:00:00Z`))}
                    {dia === dados.hoje ? " · hoje" : ""}
                  </h3>
                  <ul className="flex flex-col gap-2">
                    {itens.map((item) => <ItemVencimentoLinha key={item.id} item={item} />)}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {dados.semData.length > 0 && (
            <section aria-label="Parcelas sem dia de vencimento definido">
              <h2 className="mb-1 text-lg font-semibold">Sem dia de vencimento definido</h2>
              <p className="mb-3 text-sm text-graphite-500">
                Estas dívidas têm parcela, mas nenhum dia de vencimento cadastrado — por isso não entram no calendário nem nos alertas.
              </p>
              <ul className="flex flex-col gap-2">
                {dados.semData.map((item) => <ItemVencimentoLinha key={item.id} item={item} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
