"use client";
import { FormEvent, useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { criarCategoria, type CategoriaDto } from "@/features/lancamentos/api";
import { apiFixas, hojeBrasil, type ItemFixo } from "./api";
import { listarCartoes, type CartaoDto } from "@/features/cartoes/api";
import { formatarMoeda } from "@/lib/format";

export function CadastroFixaModal({ item, sugestao, categorias, onCategoria, onClose, onSalvo }: {
  item: ItemFixo | null; sugestao?: string; categorias: CategoriaDto[];
  onCategoria: (c: CategoriaDto) => void; onClose: () => void; onSalvo: () => void;
}) {
  const [descricao, setDescricao] = useState(item?.cadastro.descricao ?? sugestao ?? "");
  const [valor, setValor] = useState(item ? String(item.cadastro.valorPrevisto) : "");
  const [dia, setDia] = useState(String(item?.cadastro.diaVencimento ?? 10));
  const [inicio, setInicio] = useState(item?.cadastro.inicioMes ?? hojeBrasil().slice(0, 7));
  const [categoria, setCategoria] = useState(item?.cadastro.categoriaId ?? "");
  const [observacoes, setObservacoes] = useState(item?.cadastro.observacoes ?? "");
  const [percentual, setPercentual] = useState(String(item?.cadastro.reajustePercentual ?? 0));
  const [primeiroReajuste, setPrimeiroReajuste] = useState(item?.cadastro.primeiroReajusteMes ?? "");
  const [lembrete, setLembrete] = useState(item?.cadastro.lembreteWhatsapp ?? false);
  const [dias, setDias] = useState(String(item?.cadastro.lembreteDias ?? 3));
  const [novaCategoria, setNovaCategoria] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState("");
  async function adicionarCategoria() {
    setCriando(true); setErro("");
    try {
      const r = await criarCategoria(novaCategoria.trim(), "DESPESA");
      if (!r.sucesso || !r.dados) throw new Error(r.erro?.mensagem ?? "Não foi possível criar a categoria.");
      onCategoria(r.dados); setCategoria(r.dados.id); setNovaCategoria("");
    } catch (e) { setErro(e instanceof Error ? e.message : "Falha de conexão."); }
    finally { setCriando(false); }
  }
  async function salvar(e: FormEvent) {
    e.preventDefault(); setErro("");
    if (!categoria) { setErro("Selecione ou crie uma categoria."); return; }
    setSalvando(true);
    try {
      await apiFixas(item ? "/" + item.id : "", item ? "PATCH" : "POST", { descricao, categoriaId: categoria, valorPrevisto: Number(valor.replace(",", ".")), diaVencimento: Number(dia), inicioMes: inicio, observacoes, reajustePercentual: Number(percentual), primeiroReajusteMes: Number(percentual) > 0 ? primeiroReajuste : null, lembreteWhatsapp: lembrete, lembreteDias: Number(dias) });
      onSalvo(); onClose();
    } catch (e) { setErro(e instanceof Error ? e.message : "Falha de conexão."); }
    finally { setSalvando(false); }
  }
  return <Modal open onClose={salvando ? () => {} : onClose} title={item ? "Editar despesa fixa" : "Nova despesa fixa"} size="lg"
    footer={<><Button variant="secondary" onClick={onClose} disabled={salvando}>Cancelar</Button><Button type="submit" form="cadastro-fixa" loading={salvando} disabled={criando}>Salvar previsão</Button></>}>
    <form id="cadastro-fixa" onSubmit={salvar} className="flex flex-col gap-4">
      {erro && <p role="alert" className="rounded-lg bg-danger-50 p-3 text-sm text-danger-600">{erro}</p>}
      <p className="text-sm text-graphite-500">Repetição mensal. A previsão não reduz seu saldo; a saída é registrada ao pagar. Alterações preservam os pagamentos já registrados.</p>
      <FormField label="Nome da despesa" value={descricao} onChange={e => setDescricao(e.target.value)} required maxLength={120} disabled={salvando} placeholder="Ex.: aluguel, internet, escola" />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Valor mensal previsto (R$)" type="number" min="0.01" step="0.01" required value={valor} onChange={e => setValor(e.target.value)} disabled={salvando} />
        <FormField label="Dia do vencimento" type="number" min="1" max="31" required value={dia} onChange={e => setDia(e.target.value)} disabled={salvando} />
      </div>
      <Select label="Categoria" value={categoria} onChange={e => setCategoria(e.target.value)} disabled={salvando}><option value="">Selecione</option>{categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</Select>
      <div className="flex flex-wrap items-end gap-2"><FormField className="flex-1" label="Criar categoria" value={novaCategoria} onChange={e => setNovaCategoria(e.target.value)} disabled={criando || salvando} placeholder="Ex.: Moradia" /><Button type="button" variant="secondary" onClick={adicionarCategoria} loading={criando} disabled={salvando || !novaCategoria.trim()}>Adicionar</Button></div>
      <FormField label="Prever a partir de" type="month" required value={inicio} onChange={e => setInicio(e.target.value)} disabled={salvando} />
      <fieldset className="space-y-3 rounded-xl border border-graphite-200 p-4">
        <legend className="px-1 text-sm font-semibold">Reajuste anual</legend>
        <div className="grid gap-3 sm:grid-cols-2"><FormField label="Percentual ao ano (%)" type="number" min="0" max="100" step="0.01" required value={percentual} onChange={e => setPercentual(e.target.value)} disabled={salvando} />
        {Number(percentual) > 0 && <FormField label="Primeiro reajuste" type="month" min={inicio} required value={primeiroReajuste} onChange={e => setPrimeiroReajuste(e.target.value)} disabled={salvando} />}</div>
        <p className="text-xs text-graphite-500">O valor mensal informado é a base antes do primeiro reajuste. O percentual se repete a cada 12 meses, sobre o valor reajustado. Use 0 para desativar. É uma taxa definida por você, sem consulta automática a índices.</p>
      </fieldset>
      <fieldset className="space-y-3 rounded-xl border border-graphite-200 p-4">
        <legend className="px-1 text-sm font-semibold">Lembrete pelo WhatsApp</legend>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lembrete} onChange={e => setLembrete(e.target.checked)} disabled={salvando} />Receber lembrete desta despesa</label>
        {lembrete && <Select label="Antecedência" value={dias} onChange={e => setDias(e.target.value)} disabled={salvando}>{Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{i === 0 ? "No vencimento" : i + " dia(s) antes"}</option>)}</Select>}
        <p className="text-xs text-graphite-500">Uma tentativa por mês, pela manhã (Brasília). Vincule e verifique seu número na página WhatsApp. O computador com OpenWA e o túnel precisam estar ligados. Contas já pagas ou pausadas não recebem novos lembretes.</p>
      </fieldset>
      <Textarea label="Observações" value={observacoes} maxLength={500} onChange={e => setObservacoes(e.target.value)} disabled={salvando} placeholder="Ex.: reajuste anual em janeiro" />
      <p className="text-xs text-graphite-500">Vencimentos no dia 29, 30 ou 31 são ajustados ao último dia dos meses mais curtos.</p>
    </form>
  </Modal>;
}

export function PagarFixaModal({ item, mes, saldo, onClose, onSalvo }: { item: ItemFixo; mes: string; saldo: number; onClose: () => void; onSalvo: () => void }) {
  const [valor, setValor] = useState(String(item.valorPrevisto));
  const [data, setData] = useState(hojeBrasil());
  const [forma, setForma] = useState("PIX");
  const [cartoes, setCartoes] = useState<CartaoDto[]>([]);
  const [cartaoId, setCartaoId] = useState("");
  const [carregandoCartoes, setCarregandoCartoes] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let ativo = true;
    listarCartoes().then(r => {
      if (!ativo) return;
      if (!r.sucesso || !r.dados) throw new Error(r.erro?.mensagem ?? "Não foi possível carregar cartões.");
      setCartoes(r.dados.filter(c => c.ativo));
    }).catch(e => { if (ativo) setErro(e.message); }).finally(() => { if (ativo) setCarregandoCartoes(false); });
    return () => { ativo = false; };
  }, []);
  async function pagar(e: FormEvent) {
    e.preventDefault(); setErro(""); setSalvando(true);
    try { await apiFixas("/" + item.id + "/pagar", "POST", { competencia: mes, valor: Number(valor.replace(",", ".")), data, formaPagamento: forma, ...(forma === "CREDITO" ? { cartaoId } : {}) }); onSalvo(); onClose(); }
    catch (e) { setErro(e instanceof Error ? e.message : "Falha de conexão."); }
    finally { setSalvando(false); }
  }
  const depois = forma === "CREDITO" ? saldo : saldo - (Number(valor.replace(",", ".")) || 0);
  return <Modal open title="Pagar despesa fixa" onClose={salvando ? () => {} : onClose}
    footer={<><Button variant="secondary" disabled={salvando} onClick={onClose}>Cancelar</Button><Button form="pagar-fixa" type="submit" loading={salvando} disabled={forma === "CREDITO" && (carregandoCartoes || !cartaoId)}>Registrar pagamento</Button></>}>
    <form id="pagar-fixa" onSubmit={pagar} className="flex flex-col gap-4">
      {erro && <p role="alert" className="text-sm text-danger-600">{erro}</p>}
      <p className="font-semibold">{item.descricao} · {mes.split("-").reverse().join("/")}</p>
      <p className="text-sm text-graphite-500">Previsto: {formatarMoeda(item.valorPrevisto)}. Informe o valor realmente pago. {forma === "CREDITO" ? "O valor será lançado na fatura atual do cartão escolhido. O saldo em conta só será reduzido ao pagar a fatura." : "Este registro desconta do saldo, mas não efetua transferência bancária."}</p>
      <FormField label="Valor pago (R$)" type="number" min="0.01" step="0.01" required value={valor} onChange={e => setValor(e.target.value)} disabled={salvando} />
      <FormField label="Data do pagamento" type="date" max={hojeBrasil()} required value={data} onChange={e => setData(e.target.value)} disabled={salvando} />
      <Select label="Forma de pagamento" value={forma} onChange={e => setForma(e.target.value)} disabled={salvando}><option value="PIX">Pix</option><option value="DEBITO">Débito</option><option value="DINHEIRO">Dinheiro</option><option value="CREDITO">Crédito</option></Select>
      {forma === "CREDITO" && <><Select label="Cartão de crédito" value={cartaoId} onChange={e => setCartaoId(e.target.value)} disabled={salvando || carregandoCartoes} required><option value="">{carregandoCartoes ? "Carregando cartões…" : "Selecione o cartão"}</option>{cartoes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</Select><p className="text-sm text-graphite-500">A fatura é determinada pelo ciclo atual de fechamento do cartão, mesmo para um pagamento registrado com data anterior.</p>{!carregandoCartoes && !cartoes.length && <p role="alert" className="text-sm text-danger-600">Cadastre ou ative um cartão na página Cartões para usar crédito.</p>}</>}
      <div className="rounded-xl bg-graphite-50 p-4 text-sm">Saldo atual: {formatarMoeda(saldo)}<br /><strong>Após o pagamento: {formatarMoeda(depois)}</strong>{depois < 0 && <p className="mt-2 text-danger-600">O saldo ficará negativo. Confira suas receitas cadastradas.</p>}</div>
    </form>
  </Modal>;
}
