"use client";

import { IndicatorCard } from "@/components/ui/IndicatorCard";
import { useDashboardIndicadores } from "@/features/dashboard/hooks/useDashboardIndicadores";
import { formatarMoeda, formatarPercentual } from "@/lib/format";
import { SaudeFinanceiraChart } from "./SaudeFinanceiraChart";
import Link from "next/link";
import { IconCartoes, IconReceitas, IconDespesas, IconMetas, IconDashboard } from "@/components/ui/icons";

export function IndicadoresGrid() {
  const { estado, dados } = useDashboardIndicadores();

  const saldoZerado =
    estado === "sucesso" && dados?.saldoMes === 0 && dados?.receitasMes === 0 && dados?.despesasMes === 0;
  const estadoCard = saldoZerado ? "vazio" : estado === "sucesso" ? "sucesso" : estado;
  const taxaPoupanca =
    dados && dados.receitasMes > 0 ? ((dados.receitasMes - dados.despesasMes) / dados.receitasMes) * 100 : null;

  return (
    <>
    <IndicatorCard destaque icon={<IconCartoes className="size-5" />} titulo="Saldo atual disponível" estado={estado} valor={dados ? formatarMoeda(dados.saldoAtual) : undefined}
      descricao="Receitas e despesas até hoje, descontando os pagamentos de fatura registrados. Compras no crédito saem do saldo ao pagar a fatura."
      tom={dados && dados.saldoAtual < 0 ? "critico" : "neutro"} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <IndicatorCard
        icon={<IconDashboard className="size-4" />}
        titulo="Saldo do mês"
        estado={estadoCard}
        valor={dados ? formatarMoeda(dados.saldoMes) : undefined}
        descricao={
          dados?.variacaoSaldoPercentual !== null && dados?.variacaoSaldoPercentual !== undefined
            ? `${formatarPercentual(dados.variacaoSaldoPercentual)} vs. mês anterior`
            : undefined
        }
        tom={dados && dados.saldoMes < 0 ? "critico" : dados && dados.saldoMes > 0 ? "sucesso" : "neutro"}
        mensagemVazio="Nenhum lançamento este mês ainda"
      />
      <IndicatorCard
        icon={<IconReceitas className="size-4" />}
        titulo="Receitas do mês"
        estado={estadoCard}
        valor={dados ? formatarMoeda(dados.receitasMes) : undefined}
        tom="sucesso"
        mensagemVazio="Nenhuma receita este mês ainda"
      />
      <IndicatorCard
        icon={<IconDespesas className="size-4" />}
        titulo="Despesas do mês"
        estado={estadoCard}
        valor={dados ? formatarMoeda(dados.despesasMes) : undefined}
        tom={dados && dados.despesasMes > 0 ? "atencao" : "neutro"}
        mensagemVazio="Nenhuma despesa este mês ainda"
      />
      <IndicatorCard
        icon={<IconMetas className="size-4" />}
        titulo="Taxa de poupança"
        estado={estadoCard}
        valor={taxaPoupanca !== null ? formatarPercentual(taxaPoupanca) : undefined}
        descricao="Receitas menos despesas"
        tom={
          taxaPoupanca !== null && taxaPoupanca < 0
            ? "critico"
            : taxaPoupanca !== null && taxaPoupanca < 15
              ? "atencao"
              : "sucesso"
        }
        mensagemVazio="Sem base para cálculo ainda"
      />
    </div>
    {estado === "sucesso" && dados && <SaudeFinanceiraChart dados={dados.saudeFinanceira} />}
    {estado === "sucesso" && dados && <section className="rounded-3xl border border-[#4a3a1a] bg-[#241a0c] p-5 text-[#e8dcc0] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Suas contas do mês</h2><p className="mt-1 text-sm text-[#d6c39a]">Planejamento do mês · só desconta do saldo ao registrar o pagamento.</p></div><Link href="/despesas-fixas" className="rounded-xl border border-graphite-200 bg-surface px-4 py-2 text-sm font-semibold text-aqua-600">Ver contas →</Link></div>
      <dl className="mt-5 grid gap-4 sm:grid-cols-3">
        <div><dt className="text-xs text-[#d6c39a]">Total previsto</dt><dd className="mt-1 text-2xl font-semibold">{formatarMoeda(dados.despesasFixas.previsto)}</dd></div>
        <div><dt className="text-xs text-[#d6c39a]">Já pago</dt><dd className="mt-1 text-2xl font-semibold text-[#34d399]">{formatarMoeda(dados.despesasFixas.pago)}</dd></div>
        <div><dt className="text-xs text-[#d6c39a]">Ainda previsto a pagar</dt><dd className="mt-1 text-2xl font-semibold text-[#fbbf24]">{formatarMoeda(dados.despesasFixas.pendente)}</dd></div>
      </dl>
      <p className="mt-4 border-t border-[#4a3a1a] pt-3 text-xs text-[#d6c39a]">{dados.despesasFixas.quantidade ? `${dados.despesasFixas.atrasadas} conta(s) atrasada(s). Saldo após as fixas pendentes: ${formatarMoeda(dados.saldoAtual - dados.despesasFixas.pendente)}.` : "Cadastre aluguel, internet, serviços e assinaturas para começar a previsão."}</p>
    </section>}
    {estado === "carregando" && <div aria-label="Carregando saúde financeira" className="h-80 animate-pulse rounded-xl bg-graphite-50" />}
    {estado === "erro" && <p role="alert" className="text-sm text-danger-600">Não foi possível carregar o gráfico de saúde financeira. Atualize a página para tentar novamente.</p>}
    </>
  );
}
