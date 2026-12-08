"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { IndicatorCard } from "@/components/ui/IndicatorCard";
import { listarCategorias, type CategoriaDto } from "@/features/lancamentos/api";
import { formatarData, formatarMoeda } from "@/lib/format";
import { apiFixas, hojeBrasil, type PainelFixas, type ItemFixo } from "./api";
import { CadastroFixaModal, PagarFixaModal } from "./FixaModais";

import { PrevisaoFixas } from "./PrevisaoFixas";

const ROTULOS: Record<string, string> = { PAGA: "Paga", PENDENTE: "A vencer", ATRASADA: "Atrasada", PAUSADA: "Pausada", FUTURA: "Ainda não iniciada" };
const CORES: Record<string, string> = { PAGA: "bg-success-50 text-success-600", ATRASADA: "bg-danger-50 text-danger-600", PENDENTE: "bg-navy-50 text-navy-600", PAUSADA: "bg-graphite-100 text-graphite-600", FUTURA: "bg-graphite-100 text-graphite-600" };
const SUGESTOES = ["Aluguel", "Condomínio", "Internet", "Energia", "Água", "Escola", "Plano de saúde", "Assinaturas"];

export function DespesasFixasPage() {
  const [mes, setMes] = useState(hojeBrasil().slice(0, 7));
  const [dados, setDados] = useState<PainelFixas | null>(null);
  const [estado, setEstado] = useState<"carregando" | "sucesso" | "erro">("carregando");
  const [refresh, setRefresh] = useState(0);
  const [categorias, setCategorias] = useState<CategoriaDto[]>([]);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [situacao, setSituacao] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [cadastro, setCadastro] = useState<{ item: ItemFixo | null; sugestao?: string } | null>(null);
  const [pagando, setPagando] = useState<ItemFixo | null>(null);
  const [confirmacao, setConfirmacao] = useState<{ item: ItemFixo; tipo: "pausar" | "estornar" } | null>(null);

  useEffect(() => {
    let ativo = true;
    listarCategorias("DESPESA").then(r => { if (ativo && r.sucesso && r.dados) setCategorias(r.dados); else if (ativo) setErro("Não foi possível carregar as categorias."); }).catch(() => { if (ativo) setErro("Falha ao carregar as categorias."); });
    return () => { ativo = false; };
  }, []);
  useEffect(() => {
    let ativo = true;
    apiFixas<PainelFixas>("?mes=" + mes).then(r => { if (ativo) { setDados(r); setEstado("sucesso"); } }).catch(e => { if (ativo) { setEstado("erro"); setErro(e.message); } });
    return () => { ativo = false; };
  }, [mes, refresh]);
  function recarregar(mensagem: string) { setAviso(mensagem); setErro(""); setEstado("carregando"); setRefresh(r => r + 1); }
  function mudarMes(valor: string) {
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(valor)) return;
    if (valor === mes) { recarregar(""); return; }
    setAviso(""); setErro(""); setEstado("carregando"); setMes(valor);
  }
  async function confirmar() {
    if (!confirmacao) return;
    setSalvando(true); setErro("");
    try {
      const { item, tipo } = confirmacao;
      if (tipo === "estornar") await apiFixas("/" + item.id + "/pagar?mes=" + mes, "DELETE");
      else await apiFixas("/" + item.id, "PATCH", { ativo: !item.cadastro.ativo });
      setConfirmacao(null); recarregar(tipo === "estornar" ? "Pagamento estornado. O saldo e a previsão foram atualizados." : "Situação da despesa atualizada.");
    } catch (e) { setErro(e instanceof Error ? e.message : "Falha de conexão."); }
    finally { setSalvando(false); }
  }
  const itens = dados?.itens.filter(i => (!categoria || i.categoria?.id === categoria) && (!situacao || i.status === situacao) && i.descricao.toLocaleLowerCase("pt-BR").includes(busca.toLocaleLowerCase("pt-BR"))) ?? [];
  const porCategoria = new Map<string, { nome: string; valor: number }>();
  for (const i of dados?.itens ?? []) {
    if (["PAUSADA", "FUTURA"].includes(i.status)) continue;
    const chave = i.categoria?.id ?? "sem";
    const anterior = porCategoria.get(chave);
    porCategoria.set(chave, { nome: i.categoria?.nome ?? "Sem categoria", valor: (anterior?.valor ?? 0) + i.valorPrevisto });
  }
  return <div className="flex flex-col gap-6">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-aqua-600">Planejamento mensal</p><h1 className="mt-1 text-2xl font-semibold">Despesas fixas</h1><p className="mt-1 text-sm text-graphite-500">Organize o previsto, acompanhe vencimentos e registre os pagamentos.</p></div>
      <Button onClick={() => setCadastro({ item: null })}>+ Nova despesa fixa</Button>
    </header>
    <div className="flex flex-wrap items-end gap-3">
      <FormField label="Mês de referência" type="month" value={mes} onChange={e => mudarMes(e.target.value)} />
      <Button variant="secondary" onClick={() => mudarMes(hojeBrasil().slice(0, 7))}>Mês atual</Button>
      <Link className="mb-2 text-sm text-navy-600 underline" href="/despesas">Ver todas as saídas</Link>
    </div>
    {erro && <p role="alert" className="rounded-xl bg-danger-50 p-4 text-sm text-danger-600">{erro} <button className="underline" onClick={() => recarregar("")}>Tentar novamente</button></p>}
    {aviso && <p role="status" className="rounded-xl bg-success-50 p-3 text-sm text-success-600">{aviso}</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <IndicatorCard titulo="Fixo previsto no mês" estado={estado} valor={dados ? formatarMoeda(dados.resumo.previsto) : undefined} descricao="Previsão total, incluindo as já pagas" />
      <IndicatorCard titulo="Pago no mês de referência" estado={estado} valor={dados ? formatarMoeda(dados.resumo.pago) : undefined} tom="sucesso" descricao="Valor efetivamente registrado" />
      <IndicatorCard titulo="Ainda previsto a pagar" estado={estado} valor={dados ? formatarMoeda(dados.resumo.pendente) : undefined} tom="atencao" descricao="Ainda não descontado do saldo" />
      <IndicatorCard titulo="Despesas atrasadas" estado={estado} valor={String(dados?.resumo.atrasadas ?? 0)} tom={dados?.resumo.atrasadas ? "critico" : "neutro"} />
    </div>
    {estado === "sucesso" && dados && <div className="flex flex-wrap justify-between gap-3 rounded-2xl bg-navy-900 p-5 text-white">
      <p className="text-sm">Saldo disponível <strong className="ml-2 text-lg">{formatarMoeda(dados.saldoAtual)}</strong></p>
      <p className="text-sm">Após as fixas pendentes deste mês <strong className="ml-2 text-lg">{formatarMoeda(dados.saldoAtual - dados.resumo.pendente)}</strong></p>
    </div>}
    <section className="rounded-2xl border border-graphite-200 bg-surface p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Buscar despesa" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Nome da conta…" />
        <Select label="Categoria" value={categoria} onChange={e => setCategoria(e.target.value)}><option value="">Todas</option>{categorias.map(c => <option value={c.id} key={c.id}>{c.nome}</option>)}</Select>
        <Select label="Situação" value={situacao} onChange={e => setSituacao(e.target.value)}><option value="">Todas</option>{Object.entries(ROTULOS).map(([v, r]) => <option value={v} key={v}>{r}</option>)}</Select>
      </div>
      {estado === "carregando" && <div className="mt-5 h-40 animate-pulse rounded-xl bg-graphite-50" aria-label="Carregando despesas fixas" />}
      {estado === "sucesso" && <div className="mt-5 grid gap-3 xl:grid-cols-2">
        {itens.map(item => {
          const emBreve = item.status === "PENDENTE" && new Date(item.vencimento + "T00:00:00Z").getTime() - new Date(hojeBrasil() + "T00:00:00Z").getTime() <= 7 * 86400000;
          return <article key={item.id} className="rounded-xl border border-graphite-200 p-4">
            <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{item.descricao}</h2><p className="mt-1 text-xs text-graphite-500">{item.categoria?.nome ?? "Sem categoria"} · Vence {formatarData(item.vencimento)}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${CORES[item.status]}`}>{ROTULOS[item.status]}</span></div>
            <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm"><p>Previsto <strong>{formatarMoeda(item.valorPrevisto)}</strong></p>{item.pagamento && <p className="text-success-600">Pago <strong>{formatarMoeda(item.pagamento.valor)}</strong> em {formatarData(item.pagamento.data)}</p>}</div>
            {item.pagamento?.formaPagamento === "CREDITO" && <p className="mt-2 text-xs text-graphite-500">Crédito · {item.pagamento.cartaoNome} · lançado na fatura</p>}
            {item.pagamento && item.pagamento.valor !== item.valorPrevisto && <p className="mt-2 text-xs text-graphite-500">{formatarMoeda(Math.abs(item.pagamento.valor - item.valorPrevisto))} {item.pagamento.valor > item.valorPrevisto ? "acima" : "abaixo"} do previsto.</p>}
            {item.cadastro.reajustePercentual > 0 && <p className="mt-2 text-xs text-graphite-500">Reajuste anual: {item.cadastro.reajustePercentual}% · primeiro em {item.cadastro.primeiroReajusteMes?.split("-").reverse().join("/")}</p>}
            {item.cadastro.lembreteWhatsapp && <p className="mt-2 text-xs text-graphite-500">WhatsApp: {item.lembrete?.status === "ENVIADO" ? "lembrete enviado neste mês" : item.lembrete ? "envio sem confirmação; confira a conexão. Não haverá repetição automática neste mês." : item.cadastro.lembreteDias === 0 ? "lembrete no vencimento" : "lembrete " + item.cadastro.lembreteDias + " dia(s) antes"}</p>}
            {emBreve && <p className="mt-2 text-xs font-medium text-warning-600">Vencimento nos próximos 7 dias</p>}
            {item.status === "FUTURA" && <p className="mt-2 text-xs text-graphite-500">Previsão começa em {item.cadastro.inicioMes.split("-").reverse().join("/")}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {["PENDENTE", "ATRASADA"].includes(item.status) && <Button onClick={() => setPagando(item)}>Pagar despesa</Button>}
              <Button variant="secondary" onClick={() => setCadastro({ item })}>Editar</Button>
              <button className="px-2 text-sm text-graphite-500 underline" onClick={() => setConfirmacao({ item, tipo: "pausar" })}>{item.cadastro.ativo ? "Pausar" : "Reativar"}</button>
              {item.pagamento && <button className="px-2 text-sm text-danger-600 underline" onClick={() => setConfirmacao({ item, tipo: "estornar" })}>Estornar pagamento</button>}
            </div>
          </article>;
        })}
        {!itens.length && <p className="py-8 text-sm text-graphite-500">Nenhuma despesa para estes filtros. Cadastre uma despesa fixa ou ajuste a seleção.</p>}
      </div>}
    </section>
    <PrevisaoFixas key={refresh} refresh={refresh} />
    <p className="text-sm text-graphite-500">Para receber lembretes, <Link className="text-navy-600 underline" href="/whatsapp">vincule e verifique seu WhatsApp</Link>, depois ative o envio em cada despesa.</p>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-graphite-200 bg-surface p-5"><h2 className="font-semibold">Previsão por categoria</h2><div className="mt-4 space-y-3">{[...porCategoria.entries()].map(([id, c]) => <div key={id}><div className="flex justify-between gap-2 text-sm"><span>{c.nome}</span><strong>{formatarMoeda(c.valor)}</strong></div><div className="mt-1 h-2 rounded-full bg-graphite-100"><div className="h-2 rounded-full bg-aqua-500" style={{ width: `${dados?.resumo.previsto ? c.valor / dados.resumo.previsto * 100 : 0}%` }} /></div></div>)}</div></section>
      <section className="rounded-2xl border border-aqua-500/20 bg-aqua-500/5 p-5"><h2 className="font-semibold">Sugestões para organizar suas contas</h2><p className="mt-2 text-sm text-graphite-600">Comece por moradia, serviços, educação, saúde e assinaturas. Para água e energia, use uma estimativa e ajuste o valor ao pagar.</p><div className="mt-3 flex flex-wrap gap-2">{SUGESTOES.map(s => <button key={s} onClick={() => setCadastro({ item: null, sugestao: s })} className="rounded-full border border-graphite-200 bg-surface px-3 py-1.5 text-xs hover:border-aqua-500">+ {s}</button>)}</div><p className="mt-3 text-xs text-graphite-500">Dica: configure o reajuste anual ao editar a despesa e revise assinaturas periodicamente. Se já lançou uma conta como despesa, não a pague novamente aqui.</p></section>
    </div>
    {cadastro && <CadastroFixaModal item={cadastro.item} sugestao={cadastro.sugestao} categorias={categorias} onCategoria={c => setCategorias(a => [...a, c])} onClose={() => setCadastro(null)} onSalvo={() => recarregar("Previsão salva. Pagamentos anteriores foram preservados.")} />}
    {pagando && dados && <PagarFixaModal item={pagando} mes={mes} saldo={dados.saldoAtual} onClose={() => setPagando(null)} onSalvo={() => recarregar("Pagamento registrado. O saldo ou a fatura do cartão foi atualizado.")} />}
    {confirmacao && <Modal open title={confirmacao.tipo === "estornar" ? "Estornar pagamento" : confirmacao.item.cadastro.ativo ? "Pausar despesa fixa" : "Reativar despesa fixa"} onClose={salvando ? () => {} : () => setConfirmacao(null)}
      footer={<><Button variant="secondary" disabled={salvando} onClick={() => setConfirmacao(null)}>Cancelar</Button><Button loading={salvando} onClick={confirmar}>Confirmar</Button></>}>
      <p className="text-sm text-graphite-600">{confirmacao.tipo === "estornar" ? "O lançamento será removido do saldo ou da fatura e a despesa ficará pendente novamente. Despesas de faturas com pagamentos registrados não podem ser estornadas por este fluxo. Não há movimentação bancária." : confirmacao.item.cadastro.ativo ? "Esta despesa sairá das previsões ainda não pagas. O histórico de pagamentos será mantido. Você poderá reativá-la depois." : "A despesa voltará às previsões mensais a partir do mês inicial cadastrado."}</p>
      {erro && <p role="alert" className="mt-3 text-danger-600">{erro}</p>}
    </Modal>}
  </div>;
}
