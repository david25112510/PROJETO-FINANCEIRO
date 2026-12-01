"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { DataTable, type Coluna } from "@/components/ui/DataTable";
import { IconPlus } from "@/components/ui/icons";
import type { EstadoComponente } from "@/components/ui/IndicatorCard";
import { CartaoFormModal } from "./CartaoFormModal";
import { IndicatorCard } from "@/components/ui/IndicatorCard";
import { CompraFormModal } from "@/features/cartoes/components/CompraFormModal";
import { PagamentoFaturaModal } from "@/features/cartoes/components/PagamentoFaturaModal";
import {
  buscarCompraEdicao,
  listarComprasCartao,
  type CompraResumoDto,
  type CompraEdicaoDto,
  buscarCartao,
  buscarFatura,
  excluirCompra,
  listarFaturas,
  type CartaoDto,
  type CompraDto,
  type FaturaComComprasDto,
  type FaturaDto,
  type StatusFatura,
} from "@/features/cartoes/api";
import { formatarData, formatarMoeda } from "@/lib/format";

const ROTULO_STATUS: Record<StatusFatura, string> = {
  ABERTA: "Aberta",
  FECHADA: "Fechada",
  PAGA_PARCIAL: "Paga parcialmente",
  PAGA: "Paga",
};

const COR_STATUS: Record<StatusFatura, string> = {
  ABERTA: "bg-graphite-100 text-graphite-600",
  FECHADA: "bg-warning-50 text-warning-600",
  PAGA_PARCIAL: "bg-warning-50 text-warning-600",
  PAGA: "bg-success-50 text-success-600",
};

function nomeMes(mes: number): string {
  return new Date(2000, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
}

export function CartaoDetalhe({ cartaoId }: { cartaoId: string }) {
  const [modalCartaoAberto, setModalCartaoAberto] = useState(false);
  const [chaveModalCartao, setChaveModalCartao] = useState(0);
  const [erroCartao, setErroCartao] = useState(false);
  const [aba, setAba] = useState<"compras" | "faturas">("compras");
  const [compras, setCompras] = useState<CompraResumoDto[]>([]);
  const [estadoCompras, setEstadoCompras] = useState<EstadoComponente>("carregando");
  const [compraEditando, setCompraEditando] = useState<CompraEdicaoDto | null>(null);
  const [cartao, setCartao] = useState<CartaoDto | null>(null);
  const [faturas, setFaturas] = useState<FaturaDto[]>([]);
  const [estadoFaturas, setEstadoFaturas] = useState<EstadoComponente>("carregando");
  const [faturaSelecionadaId, setFaturaSelecionadaId] = useState<string | null>(null);
  const [faturaDetalhe, setFaturaDetalhe] = useState<FaturaComComprasDto | null>(null);
  const [estadoDetalhe, setEstadoDetalhe] = useState<EstadoComponente>("vazio");

  const [modalCompraAberto, setModalCompraAberto] = useState(false);
  const [modalPagamentoAberto, setModalPagamentoAberto] = useState(false);
  const [chaveModalCompra, setChaveModalCompra] = useState(0);
  const [chaveModalPagamento, setChaveModalPagamento] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  function recarregar() {
    setRefreshKey((k) => k + 1);
  }

  useEffect(() => {
    let ativo = true;
    listarComprasCartao(cartaoId).then(r => {
      if (!ativo) return;
      if (!r.sucesso || !r.dados) { setEstadoCompras("erro"); return; }
      setCompras(r.dados);
      setEstadoCompras(r.dados.length ? "sucesso" : "vazio");
    }).catch(() => { if (ativo) setEstadoCompras("erro"); });
    return () => { ativo = false; };
  }, [cartaoId, refreshKey]);

  function abrirModalCompra() {
    setCompraEditando(null);
    setChaveModalCompra((k) => k + 1);
    setModalCompraAberto(true);
  }

  function abrirModalPagamento() {
    setChaveModalPagamento((k) => k + 1);
    setModalPagamentoAberto(true);
  }

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      try {
        const resposta = await buscarCartao(cartaoId);
        if (cancelado) return;
        if (resposta.sucesso && resposta.dados) { setCartao(resposta.dados); setErroCartao(false); }
        else setErroCartao(true);
      } catch { if (!cancelado) setErroCartao(true); }
    }

    carregar();
    return () => {
      cancelado = true;
    };
  }, [cartaoId, refreshKey]);

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      setEstadoFaturas("carregando");
      try {
        const resposta = await listarFaturas(cartaoId);
        if (cancelado) return;
        if (!resposta.sucesso || !resposta.dados) {
          setEstadoFaturas("erro");
          return;
        }
        setFaturas(resposta.dados);
        setEstadoFaturas(resposta.dados.length === 0 ? "vazio" : "sucesso");
        if (resposta.dados.length === 0) {
          setFaturaDetalhe(null);
          setEstadoDetalhe("vazio");
        }
        const pendentes = resposta.dados.filter(f => f.valorTotal > f.valorPago).sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));
        setFaturaSelecionadaId((atual) => atual ?? pendentes[0]?.id ?? resposta.dados![0]?.id ?? null);
      } catch {
        if (!cancelado) setEstadoFaturas("erro");
      }
    }

    carregar();
    return () => {
      cancelado = true;
    };
  }, [cartaoId, refreshKey]);

  useEffect(() => {
    if (!faturaSelecionadaId) return;
    const faturaId = faturaSelecionadaId;
    let cancelado = false;

    async function carregar() {
      setEstadoDetalhe("carregando");
      try {
        const resposta = await buscarFatura(faturaId);
        if (cancelado) return;
        if (!resposta.sucesso || !resposta.dados) {
          setEstadoDetalhe("erro");
          return;
        }
        setFaturaDetalhe(resposta.dados);
        setEstadoDetalhe(resposta.dados.compras.length === 0 ? "vazio" : "sucesso");
      } catch {
        if (!cancelado) setEstadoDetalhe("erro");
      }
    }

    carregar();
    return () => {
      cancelado = true;
    };
  }, [faturaSelecionadaId, refreshKey]);

  async function handleEditarCompra(compra: { id: string }) {
    setErroAcao(null);
    try {
      const resposta = await buscarCompraEdicao(compra.id);
      if (!resposta.sucesso || !resposta.dados) { setErroAcao(resposta.erro?.mensagem ?? "Não foi possível abrir a compra."); return; }
      setCompraEditando(resposta.dados);
      setChaveModalCompra(k => k + 1);
      setModalCompraAberto(true);
    } catch { setErroAcao("Falha de conexão. Tente novamente."); }
  }

  async function handleExcluirCompra(compra: CompraDto) {
    setErroAcao(null);
    try {
      const resposta = await excluirCompra(compra.id);
      if (!resposta.sucesso) {
        setErroAcao(resposta.erro?.mensagem ?? "Não foi possível excluir a compra.");
        return;
      }
      recarregar();
    } catch {
      setErroAcao("Falha de conexão. Tente novamente.");
    }
  }

  const colunasCompras: Coluna<CompraDto>[] = [
    { chave: "data", cabecalho: "Data", renderizar: (c) => formatarData(c.data), className: "whitespace-nowrap" },
    {
      chave: "descricao",
      cabecalho: "Descrição",
      renderizar: (c) => (
        <div className="flex flex-col">
          <span>{c.descricao}</span>
          {c.totalParcelas && (
            <span className="text-xs text-graphite-400">
              Parcela {c.parcelaAtual}/{c.totalParcelas} · {c.parcelasRestantes ?? "—"} restantes
            </span>
          )}
        </div>
      ),
    },
    { chave: "categoria", cabecalho: "Categoria", renderizar: (c) => c.categoria?.nome ?? "—" },
    { chave: "valor", cabecalho: "Valor", className: "text-right whitespace-nowrap", renderizar: (c) => formatarMoeda(c.valor) },
    {
      chave: "acoes",
      cabecalho: "",
      className: "text-right whitespace-nowrap",
      renderizar: (c) => (
        <div className="flex justify-end gap-3"><button type="button" onClick={() => handleEditarCompra(c)} className="text-sm text-navy-600 hover:underline">Editar compra / parcelas</button>
        <button type="button" onClick={() => handleExcluirCompra(c)} className="text-sm text-danger-600 hover:underline">
          Excluir parcela
        </button></div>
      ),
    },
  ];

  const proximas = [...faturas].filter(f => f.valorTotal > f.valorPago).sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));
  const proxima = proximas[0];
  const escala = Math.max(1, ...proximas.slice(0, 6).map(f => f.valorTotal - f.valorPago));
  const parcelasRestantes = compras.reduce((s, c) => s + c.parcelasRestantes, 0);
  const estadoCartao = erroCartao ? "erro" : cartao ? "sucesso" : "carregando";
  const podePagar = faturaDetalhe && faturaDetalhe.valorTotal > faturaDetalhe.valorPago;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/cartoes" className="text-sm text-navy-600 hover:underline">
            ← Cartões
          </Link>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-aqua-600">Dashboard do cartão</p>
          <h1 className="mt-1 text-2xl font-semibold text-graphite-900">{cartao?.nome ?? "Cartão"}</h1>
          {cartao && (
            <p className="mt-1 text-sm text-graphite-500">
              Limite {formatarMoeda(cartao.limite)} · Usado {formatarMoeda(cartao.limiteUsado)} · Fecha dia{" "}
              {cartao.diaFechamento}, vence dia {cartao.diaVencimento}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!cartao} onClick={() => { setChaveModalCartao(k => k + 1); setModalCartaoAberto(true); }}>Editar limite e dados</Button>
          <Button onClick={abrirModalCompra} disabled={!cartao?.ativo}><IconPlus className="size-4" />Lançar gasto</Button>
          <Button variant="secondary" onClick={() => setAba("faturas")}>Pagar / consultar faturas</Button>
        </div>
      </div>

      {erroAcao && (
        <p role="alert" className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-600">
          {erroAcao}
        </p>
      )}

      {erroCartao && <p role="alert" className="text-danger-600">Não foi possível carregar este cartão. <button className="underline" onClick={recarregar}>Tentar novamente</button></p>}
      {cartao && !cartao.ativo && <p className="rounded-xl bg-warning-50 p-4 text-sm">Cartão inativo. Edite os dados para reativar novas compras. Faturas e histórico continuam disponíveis.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <IndicatorCard titulo="Limite total" estado={estadoCartao} valor={cartao ? formatarMoeda(cartao.limite) : undefined} />
        <IndicatorCard titulo="Limite utilizado" estado={estadoCartao} valor={cartao ? formatarMoeda(cartao.limiteUsado) : undefined} descricao={cartao ? `${Math.round(cartao.percentualUsado * 100)}% do limite` : undefined} />
        <IndicatorCard titulo="Limite disponível" estado={estadoCartao} valor={cartao ? formatarMoeda(cartao.limiteDisponivel) : undefined} tom={cartao && cartao.limiteDisponivel < 0 ? "critico" : "sucesso"} />
        <IndicatorCard titulo="Parcelas restantes" estado={estadoCompras === "vazio" ? "sucesso" : estadoCompras} valor={String(parcelasRestantes)} descricao="Em todas as compras deste cartão" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-graphite-200 bg-surface p-5">
          <h2 className="font-semibold">Próxima fatura a pagar</h2>
          {estadoFaturas === "carregando" ? <p className="mt-3 text-sm">Carregando faturas…</p> : estadoFaturas === "erro" ? <p role="alert">Não foi possível carregar as faturas.</p> : proxima ? <>
            <p className="mt-4 text-3xl font-semibold">{formatarMoeda(proxima.valorTotal - proxima.valorPago)}</p>
            <p className="mt-2 text-sm text-graphite-500">Vence em {formatarData(proxima.dataVencimento)} · {nomeMes(proxima.mesReferencia)} de {proxima.anoReferencia}</p>
            <Button className="mt-4" onClick={() => { setFaturaSelecionadaId(proxima.id); setAba("faturas"); }}>Abrir fatura para pagar</Button>
          </> : <p className="mt-4 text-sm text-graphite-500">Nenhuma fatura pendente. Lance suas compras para acompanhar o cartão.</p>}
        </section>
        <section className="rounded-2xl border border-graphite-200 bg-surface p-5">
          <h2 className="font-semibold">Compromissos nas próximas faturas</h2>
          <p className="mt-1 text-xs text-graphite-500">Saldo ainda a pagar por mês de fechamento</p>
          <div className="mt-4 flex flex-col gap-3">
            {proximas.slice(0, 6).map(f => <button key={f.id} className="text-left" onClick={() => { setFaturaSelecionadaId(f.id); setAba("faturas"); }}>
              <span className="flex justify-between gap-2 text-xs"><span>{nomeMes(f.mesReferencia)} {f.anoReferencia}</span><span>{formatarMoeda(f.valorTotal - f.valorPago)}</span></span>
              <span className="mt-1 block h-2 rounded-full bg-graphite-100"><span className="block h-2 rounded-full bg-aqua-500" style={{ width: `${(f.valorTotal - f.valorPago) / escala * 100}%` }} /></span>
            </button>)}
            {estadoFaturas === "sucesso" && !proximas.length && <p className="text-sm text-graphite-500">Todas as faturas estão pagas.</p>}
            {estadoFaturas === "vazio" && <p className="text-sm text-graphite-500">Ainda não há compras cadastradas.</p>}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Seções do cartão">
        <Button variant={aba === "compras" ? "primary" : "secondary"} aria-pressed={aba === "compras"} onClick={() => setAba("compras")}>Compras e parcelas</Button>
        <Button variant={aba === "faturas" ? "primary" : "secondary"} aria-pressed={aba === "faturas"} onClick={() => setAba("faturas")}>Faturas e pagamentos</Button>
      </div>

      <section hidden={aba !== "compras"} className={aba === "compras" ? "flex flex-col gap-3" : "hidden"}>
        <h2 className="text-lg font-semibold">Todas as compras do cartão</h2>
        <p className="text-sm text-graphite-500">Edite a compra para atualizar suas parcelas. Uma parcela deixa de contar como restante quando sua fatura é totalmente paga.</p>
        <DataTable<CompraResumoDto> linhas={compras} chaveLinha={c => c.id} estado={estadoCompras}
          mensagemVazio="Cadastre suas compras atuais e antigas para atualizar o limite e as faturas."
          pagina={1} totalPaginas={1} onMudarPagina={() => {}}
          colunas={[
            { chave: "descricao", cabecalho: "Compra", renderizar: c => c.descricao },
            { chave: "valor", cabecalho: "Valor original", renderizar: c => formatarMoeda(c.valorOriginal) },
            { chave: "parcelas", cabecalho: "Parcelas", renderizar: c => `${c.totalParcelas} no total · ${c.parcelasRestantes} restantes` },
            { chave: "pagas", cabecalho: "Pagas antes do cadastro", renderizar: c => String(c.parcelasPagasAntes) },
            { chave: "acoes", cabecalho: "", renderizar: c => <button type="button" className="text-sm text-navy-600 hover:underline" onClick={() => handleEditarCompra(c)}>Editar compra / parcelas</button> },
          ]} />
      </section>

      <div hidden={aba !== "faturas"} className={aba === "faturas" ? "grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]" : "hidden"}>
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-graphite-700">Faturas</h2>
          {estadoFaturas === "carregando" &&
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg border border-graphite-200 bg-graphite-50" />
            ))}
          {estadoFaturas === "vazio" && <p className="text-sm text-graphite-400">Nenhuma fatura ainda.</p>}
          {estadoFaturas === "erro" && (
            <p role="alert" className="text-sm text-danger-600">
              Não foi possível carregar as faturas.
            </p>
          )}
          {estadoFaturas === "sucesso" &&
            faturas.map((fatura) => (
              <button
                key={fatura.id}
                type="button"
                onClick={() => setFaturaSelecionadaId(fatura.id)}
                className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                  fatura.id === faturaSelecionadaId
                    ? "border-navy-500 bg-navy-50"
                    : "border-graphite-200 bg-surface hover:bg-graphite-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium capitalize text-graphite-800">
                    {nomeMes(fatura.mesReferencia)} {fatura.anoReferencia}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${COR_STATUS[fatura.status]}`}>
                    {ROTULO_STATUS[fatura.status]}
                  </span>
                </div>
                <span className="text-sm text-graphite-600">{formatarMoeda(fatura.valorTotal)}</span>
                <span className="text-xs text-graphite-400">Vence em {formatarData(fatura.dataVencimento)}</span>
              </button>
            ))}
        </div>

        <div className="flex flex-col gap-3">
          {faturaDetalhe && (
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-graphite-700">
                Compras — {nomeMes(faturaDetalhe.mesReferencia)} {faturaDetalhe.anoReferencia}
              </h2>
              {podePagar && (
                <Button variant="secondary" onClick={abrirModalPagamento}>
                  Pagar fatura
                </Button>
              )}
            </div>
          )}

          {faturaDetalhe && <div className="text-sm text-graphite-600">Pago: {formatarMoeda(faturaDetalhe.valorPago)} · Falta pagar: {formatarMoeda(faturaDetalhe.valorTotal - faturaDetalhe.valorPago)}
            <ul>{faturaDetalhe.pagamentos?.map(p => <li key={p.id}>Pagamento em {formatarData(p.createdAt)}: {formatarMoeda(p.valor)}</li>)}</ul>
          </div>}
          <DataTable
            colunas={colunasCompras}
            linhas={faturaDetalhe?.compras ?? []}
            chaveLinha={(c) => c.id}
            estado={estadoDetalhe}
            mensagemVazio="Nenhuma compra nesta fatura."
            pagina={1}
            totalPaginas={1}
            onMudarPagina={() => {}}
          />
        </div>
      </div>

      <CartaoFormModal key={chaveModalCartao} open={modalCartaoAberto} onClose={() => setModalCartaoAberto(false)} cartaoEditando={cartao} onSalvo={recarregar} />
      <CompraFormModal
        key={chaveModalCompra}
        open={modalCompraAberto}
        onClose={() => setModalCompraAberto(false)}
        cartaoId={cartaoId}
        editando={compraEditando}
        onSalvo={recarregar}
      />

      <PagamentoFaturaModal
        key={chaveModalPagamento}
        open={modalPagamentoAberto}
        onClose={() => setModalPagamentoAberto(false)}
        fatura={faturaDetalhe}
        onSalvo={recarregar}
      />
    </div>
  );
}
