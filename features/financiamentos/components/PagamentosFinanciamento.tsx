"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";
import { formatarMoeda, formatarData } from "@/lib/format";
import type { ApiResponse } from "@/lib/api-response";
import type { pagamentoFinanciamentoService } from "@/services/financiamentos/pagamentoFinanciamentoService";
import type { ParcelaAmortizacaoDto } from "../api";

type Previa = Awaited<ReturnType<typeof pagamentoFinanciamentoService.previa>>;
type Painel = Awaited<ReturnType<typeof pagamentoFinanciamentoService.listar>>;
const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
async function requisitar<T>(id: string, method = "GET", body?: unknown, numero?: number) {
  const r = await fetch(`/api/v1/financiamentos/${id}/pagamentos${numero ? "?numero=" + numero : ""}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const resultado: ApiResponse<T> = await r.json();
  if (!resultado.sucesso) throw new Error(resultado.erro?.mensagem ?? "Não foi possível atualizar o pagamento.");
  return resultado.dados as T;
}

export function PagamentosFinanciamento({ id, parcelas, quitado, contratacao, onAtualizar }: { id: string; parcelas: ParcelaAmortizacaoDto[]; quitado: boolean; contratacao: string; onAtualizar: () => void }) {
  const [dados, setDados] = useState<Painel | null>(null);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [aberto, setAberto] = useState(false);
  const [numero, setNumero] = useState(1);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hoje());
  const [forma, setForma] = useState("PIX");
  const [salvando, setSalvando] = useState(false);
  const [estorno, setEstorno] = useState<number | null>(null);
  const [aviso, setAviso] = useState("");
  const [manual, setManual] = useState(false);
  const [previa, setPrevia] = useState<{ chave: string; dados?: Previa; erro?: string } | null>(null);
  const [recalcular, setRecalcular] = useState(0);
  const chavePrevia = `${id}:${numero}:${data}:${recalcular}`;
  const calculo = previa?.chave === chavePrevia ? previa.dados : undefined;
  const erroCalculo = previa?.chave === chavePrevia ? previa.erro : undefined;
  const automatico = !manual && Boolean(calculo?.configurado);
  const valorFinal = automatico ? calculo!.total : Number(valor);
  useEffect(() => {
    if (!aberto) return;
    let ativo = true;
    fetch(`/api/v1/financiamentos/${id}/pagamentos/previa?numero=${numero}&data=${encodeURIComponent(data)}`)
      .then(r => r.json() as Promise<ApiResponse<Previa>>)
      .then(r => { if (!r.sucesso || !r.dados) throw new Error(r.erro?.mensagem ?? "Falha no cálculo."); if (ativo) setPrevia({ chave: chavePrevia, dados: r.dados }); })
      .catch(e => { if (ativo) setPrevia({ chave: chavePrevia, erro: e.message }); });
    return () => { ativo = false; };
  }, [aberto, id, numero, data, chavePrevia]);
  useEffect(() => {
    let ativo = true;
    requisitar<Painel>(id).then(r => { if (ativo) { setDados(r); setErro(""); } }).catch(e => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [id, tentativa]);
  const pendentes = parcelas.filter(p => p.numero > (dados?.historicoPago ?? 0) && !dados?.pagamentos.some(pg => pg.numero === p.numero));
  function escolher(n: number) { setManual(false); setNumero(n); setValor(String(parcelas.find(p => p.numero === n)?.valorParcela ?? "")); }
  function abrir() { escolher(pendentes[0].numero); setData(hoje()); setErro(""); setAviso(""); setAberto(true); }
  async function pagar(e: FormEvent) {
    e.preventDefault(); if (!manual && !calculo) return; setSalvando(true); setErro("");
    try {
      await requisitar(id, "POST", { numero, valor: valorFinal, data, formaPagamento: forma, usarValorCalculado: automatico });
      setAberto(false); setAviso("Parcela paga. A saída foi registrada e o saldo atualizado."); onAtualizar();
      setTentativa(t => t + 1);
    } catch (e) { setErro(e instanceof Error ? e.message : "Falha de conexão."); }
    finally { setSalvando(false); }
  }
  async function estornar() {
    if (!estorno) return;
    setSalvando(true); setErro("");
    try { await requisitar(id, "DELETE", undefined, estorno); setEstorno(null); onAtualizar(); setTentativa(t => t + 1); }
    catch (e) { setErro(e instanceof Error ? e.message : "Falha de conexão."); }
    finally { setSalvando(false); }
  }
  const saldoDepois = (dados?.saldoAtual ?? 0) - (valorFinal || 0);
  return <section className="rounded-2xl border border-graphite-200 bg-surface p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Pagamento de parcelas</h2><p className="mt-1 text-sm text-graphite-500">Registre o valor integral pago e acompanhe seu progresso.</p></div><Button disabled={!dados || !pendentes.length || quitado || Boolean(erro)} onClick={abrir}>Pagar parcela</Button></div>
    {erro && !aberto && !estorno && <p role="alert" className="mt-3 text-sm text-danger-600">{erro} <button className="underline" onClick={() => setTentativa(t => t + 1)}>Tentar novamente</button></p>}
    {aviso && <p role="status" className="mt-3 text-sm text-success-600">{aviso}</p>}
    {!dados ? <p className="mt-4 text-sm">Carregando pagamentos…</p> : <>
      <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-graphite-50 p-4"><p className="text-xs text-graphite-500">Parcelas registradas como pagas</p><strong>{dados.pagos} de {parcelas.length}</strong></div><div className="rounded-xl bg-graphite-50 p-4"><p className="text-xs text-graphite-500">Saídas registradas no sistema</p><strong>{formatarMoeda(dados.totalPago)}</strong></div><div className="rounded-xl bg-navy-900 p-4 text-white"><p className="text-xs">Saldo disponível atual</p><strong>{formatarMoeda(dados.saldoAtual)}</strong></div></div>
      {dados.historicoPago > 0 && <p className="mt-3 rounded-lg bg-aqua-500/10 p-3 text-sm">Parcelas 1 a {dados.historicoPago} já pagas, conforme histórico informado. A importação não criou débitos retroativos. Saídas que já estavam registradas foram preservadas e não são contadas como parcelas adicionais.</p>}
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-graphite-100" role="progressbar" aria-label="Parcelas pagas" aria-valuenow={dados.pagos} aria-valuemin={0} aria-valuemax={parcelas.length}><div className="h-full bg-aqua-500" style={{ width: `${dados.pagos / parcelas.length * 100}%` }} /></div>
      {quitado && <p className="mt-3 text-sm text-success-600">Financiamento quitado.{dados.restantes > 0 ? " Quitação informada anteriormente; não foram criadas saídas retroativas." : " Todas as parcelas foram registradas."}</p>}
      <p className="mt-3 text-xs text-graphite-500">O pagamento entra em Despesas e reduz o saldo e o resultado do mês da data informada. Não há transferência bancária. Se já lançou essa parcela como despesa, não a registre novamente aqui.</p>
      {dados.pagamentos.length > 0 && <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Histórico de pagamentos do financiamento</caption><thead><tr className="border-b border-graphite-200"><th className="py-2">Parcela</th><th>Data</th><th>Valor pago</th><th>Ação</th></tr></thead><tbody>{dados.pagamentos.map(p => <tr key={p.numero} className="border-b border-graphite-100"><td className="py-3">{p.numero}/{parcelas.length} · Paga</td><td>{formatarData(p.data)}</td><td>{formatarMoeda(p.valor)}</td><td><button onClick={() => { setErro(""); setEstorno(p.numero); }} className="text-danger-600 underline">Estornar</button></td></tr>)}</tbody></table></div>}
    </>}
    {aberto && <Modal open title="Pagar parcela do financiamento" onClose={salvando ? () => {} : () => setAberto(false)} footer={<><Button variant="secondary" disabled={salvando} onClick={() => setAberto(false)}>Cancelar</Button><Button form="pagar-financiamento" type="submit" loading={salvando} disabled={!manual && !calculo}>Confirmar pagamento</Button></>}>
      <form id="pagar-financiamento" onSubmit={pagar} className="flex flex-col gap-4">
        {erro && <p role="alert" className="text-sm text-danger-600">{erro}</p>}
        <Select label="Parcela a pagar" value={numero} onChange={e => escolher(Number(e.target.value))} disabled={salvando}>{pendentes.map(p => <option key={p.numero} value={p.numero}>Parcela {p.numero}/{parcelas.length} — {formatarMoeda(p.valorParcela)}{p.vencimento ? " · " + formatarData(p.vencimento) : ""}</option>)}</Select>
        {!calculo && !erroCalculo && <p role="status" className="text-sm text-graphite-500">Calculando valor para a data selecionada…</p>}
        {erroCalculo && <p role="alert" className="text-sm text-danger-600">{erroCalculo} <button type="button" className="underline" onClick={() => setRecalcular(r => r + 1)}>Recalcular</button></p>}
        {calculo?.configurado && <div className="rounded-xl bg-navy-50 p-4 text-sm" aria-live="polite"><p className="font-semibold">{calculo.diasAtraso ? calculo.diasAtraso + " dias de atraso" : "Pagamento sem atraso"}</p><dl className="mt-2 space-y-1"><div className="flex justify-between"><dt>Valor original</dt><dd>{formatarMoeda(calculo.valorOriginal)}</dd></div><div className="flex justify-between"><dt>Multa única</dt><dd>{formatarMoeda(calculo.multa)}</dd></div><div className="flex justify-between"><dt>Juros ({calculo.jurosPor30Dias}% por 30 dias)</dt><dd>{formatarMoeda(calculo.juros)}</dd></div><div className="flex justify-between border-t border-navy-200 pt-2 font-semibold"><dt>Total estimado</dt><dd>{formatarMoeda(calculo.total)}</dd></div></dl><p className="mt-2 text-xs text-graphite-500">Juros simples proporcionais aos dias corridos. Fonte: {calculo.fonte}. Confira o boleto atualizado do banco; o cálculo pode diferir por critérios bancários, descontos ou outros encargos.</p></div>}
        {calculo && !calculo.configurado && <p className="text-xs text-graphite-500">Sem vencimento ou regra de atraso cadastrados para esta parcela. Informe o valor do boleto.</p>}
        {(calculo?.configurado || erroCalculo) && <label className="flex gap-2 text-sm"><input type="checkbox" checked={manual} onChange={e => { setManual(e.target.checked); if (calculo) setValor(String(calculo.total)); }} disabled={salvando} />Informar o valor do boleto atualizado manualmente</label>}
        <FormField label="Valor integral pago (R$)" type="number" min="0.01" max="9999999999.99" step="0.01" required value={automatico ? String(calculo!.total) : valor} onChange={e => setValor(e.target.value)} readOnly={automatico || (!manual && !calculo)} disabled={salvando} />
        <p className="text-xs text-graphite-500">O valor sugerido usa o carnê cadastrado, quando disponível, ou a simulação. Ajuste conforme o boleto atualizado, incluindo encargos ou descontos. Este registro marca a parcela inteira como paga, sem recalcular o contrato ou simular amortização antecipada.</p>
        <FormField label="Data do pagamento" type="date" min={contratacao.slice(0, 10)} max={hoje()} required value={data} onChange={e => setData(e.target.value)} disabled={salvando} />
        <Select label="Forma de pagamento" value={forma} onChange={e => setForma(e.target.value)} disabled={salvando}><option value="PIX">Pix</option><option value="DEBITO">Débito</option><option value="DINHEIRO">Dinheiro</option></Select>
        <div className="rounded-xl bg-graphite-50 p-4 text-sm">Saldo atual: {formatarMoeda(dados?.saldoAtual ?? 0)}<br /><strong>Após pagar: {!manual && !calculo ? "calculando…" : formatarMoeda(saldoDepois)}</strong>{saldoDepois < 0 && <p className="mt-2 text-danger-600">O saldo ficará negativo.</p>}</div>
      </form>
    </Modal>}
    {estorno && <Modal open title={`Estornar parcela ${estorno}`} onClose={salvando ? () => {} : () => setEstorno(null)} footer={<><Button variant="secondary" disabled={salvando} onClick={() => setEstorno(null)}>Cancelar</Button><Button onClick={estornar} loading={salvando}>Estornar pagamento</Button></>}><p className="text-sm">A saída será removida e o valor voltará ao saldo. A parcela ficará pendente, exceto se já fizer parte do histórico pago importado, que será mantido. Não há movimentação bancária.</p>{erro && <p role="alert" className="mt-3 text-danger-600">{erro}</p>}</Modal>}
  </section>;
}
