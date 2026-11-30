"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Textarea } from "@/components/ui/Textarea";
import { atualizarDivida, type DividaDto } from "@/features/dividas/api";
import { formatarMoeda } from "@/lib/format";

export function DividaSaldoModal({ divida, onClose, onSalvo }: { divida: DividaDto; onClose: () => void; onSalvo: () => void }) {
  const [saldo, setSaldo] = useState(String(divida.valorAtual));
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const novo = Number(saldo.replace(",", "."));
  const diferenca = Math.round((novo - divida.valorAtual) * 100) / 100;

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (!saldo.trim() || !Number.isFinite(novo) || novo < 0) { setErro("Informe um saldo válido, igual ou maior que zero."); return; }
    setSalvando(true); setErro(null);
    try {
      const resposta = await atualizarDivida(divida.id, { valorAtual: novo, saldoEsperado: divida.valorAtual, motivoAtualizacao: motivo.trim() || undefined });
      if (!resposta.sucesso) {
        if (resposta.erro?.codigo === "CONFLITO") onSalvo();
        setErro(resposta.erro?.mensagem ?? "Não foi possível atualizar."); return;
      }
      onSalvo(); onClose();
    } catch { setErro("Falha de conexão. Tente novamente."); }
    finally { setSalvando(false); }
  }

  return <Modal open onClose={() => { if (!salvando) onClose(); }} title="Atualizar saldo da dívida" size="lg" footer={<>
    <Button variant="secondary" onClick={onClose} disabled={salvando}>Cancelar</Button>
    <Button type="submit" form="atualizar-saldo-divida" loading={salvando}>Salvar saldo</Button>
  </>}>
    <form id="atualizar-saldo-divida" onSubmit={salvar} className="flex flex-col gap-4">
      <p className="text-sm text-graphite-600"><strong>{divida.descricao}</strong> · Saldo registrado: {formatarMoeda(divida.valorAtual)}</p>
      <FormField label="Novo saldo devedor (R$)" type="number" min="0" max="9999999999.99" step="0.01" value={saldo} onChange={e => setSaldo(e.target.value)} disabled={salvando} required />
      {saldo.trim() && Number.isFinite(novo) && novo >= 0 && <p className={`text-sm ${diferenca > 0 ? "text-danger-600" : "text-success-600"}`}>
        {diferenca < 0 ? `Redução de ${formatarMoeda(-diferenca)} desde o último saldo.` : diferenca > 0 ? `Aumento de ${formatarMoeda(diferenca)} desde o último saldo.` : "O saldo permanece igual."}
        {novo === 0 && " A dívida será marcada como quitada."}
        {novo > 0 && divida.status === "QUITADA" && " A dívida voltará a ficar ativa."}
      </p>}
      <Textarea label="Motivo da atualização (opcional)" placeholder="Ex.: pagamento, juros ou desconto negociado" value={motivo} maxLength={500} onChange={e => setMotivo(e.target.value)} disabled={salvando} />
      <p className="text-xs text-graphite-500">Informe o saldo que consta no credor. Esta atualização registra a evolução da dívida, mas não cria uma despesa. Registre o pagamento em Despesas se desejar incluí-lo no fluxo de caixa.</p>
      {erro && <p role="alert" className="text-sm text-danger-600">{erro}</p>}
    </form>
    <section className="mt-6 border-t border-graphite-100 pt-4" aria-label="Histórico do saldo">
      <h3 className="text-sm font-semibold text-graphite-900">Últimos 10 registros de saldo</h3>
      <p className="mt-1 text-xs text-graphite-500">Do mais recente para o mais antigo. O acompanhamento não reconstrói pagamentos anteriores ao primeiro saldo registrado.</p>
      <ol className="mt-3 divide-y divide-graphite-100">
        {divida.historico.map(item => <li key={item.id} className="py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><time dateTime={item.createdAt} className="text-graphite-500">{new Date(item.createdAt).toLocaleString("pt-BR")}</time><strong>{formatarMoeda(item.saldoAtual)}</strong></div>
          <p className="text-xs text-graphite-500">{item.saldoAnterior === null ? "Saldo inicial do acompanhamento" : `${item.tipo === "QUITACAO" ? "Pagamento" : "Atualização"}: de ${formatarMoeda(item.saldoAnterior)} para ${formatarMoeda(item.saldoAtual)}`}</p>
          {item.observacao && <p className="mt-1 break-words text-xs text-graphite-600">{item.observacao}</p>}
        </li>)}
      </ol>
    </section>
  </Modal>;
}
