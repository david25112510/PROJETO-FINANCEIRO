"use client";

import { FormEvent, useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Button } from "@/components/ui/Button";
import { criarCompra, atualizarCompra, type CompraEdicaoDto } from "@/features/cartoes/api";
import { criarCategoria, listarCategorias, type CategoriaDto } from "@/features/lancamentos/api";

type Props = {
  open: boolean;
  onClose: () => void;
  cartaoId: string;
  onSalvo: () => void;
  editando?: CompraEdicaoDto | null;
};

function hoje(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CompraFormModal({ open, onClose, cartaoId, onSalvo, editando }: Props) {
  const [existente, setExistente] = useState(Boolean(editando));
  const [pagas, setPagas] = useState(String(editando?.parcelasPagasAntes ?? 0));
  const bloqueado = Boolean(editando?.possuiPagamentos);
  const [primeiraFatura, setPrimeiraFatura] = useState(editando?.primeiraFatura ?? hoje().slice(0, 7));
  const [categorias, setCategorias] = useState<CategoriaDto[]>([]);
  const [descricao, setDescricao] = useState(editando?.descricao ?? "");
  const [valor, setValor] = useState(editando ? String(editando.valor) : "");
  const [data, setData] = useState(editando?.data ?? hoje());
  const [categoriaId, setCategoriaId] = useState(editando?.categoriaId ?? "");
  const [observacoes, setObservacoes] = useState(editando?.observacoes ?? "");
  const [parcelado, setParcelado] = useState(Boolean(editando?.totalParcelas));
  const [totalParcelas, setTotalParcelas] = useState(String(editando?.totalParcelas ?? 2));
  const [novaCategoria, setNovaCategoria] = useState("");
  const [criandoCategoria, setCriandoCategoria] = useState(false);

  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelado = false;

    async function carregar() {
      const resposta = await listarCategorias("DESPESA");
      if (!cancelado && resposta.sucesso && resposta.dados) setCategorias(resposta.dados);
    }

    carregar();
    return () => {
      cancelado = true;
    };
  }, [open]);

  async function handleCriarCategoria() {
    if (!novaCategoria.trim()) return;
    setCriandoCategoria(true);
    try {
      const resposta = await criarCategoria(novaCategoria.trim(), "DESPESA");
      if (resposta.sucesso && resposta.dados) {
        setCategorias((prev) => [...prev, resposta.dados!]);
        setCategoriaId(resposta.dados.id);
        setNovaCategoria("");
      } else {
        setErroGeral(resposta.erro?.mensagem ?? "Não foi possível criar a categoria.");
      }
    } finally {
      setCriandoCategoria(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErroGeral(null);

    const novosErros: Record<string, string> = {};
    if (!descricao.trim()) novosErros.descricao = "Informe a descrição.";
    const valorNumerico = Number(valor.replace(",", "."));
    if (!valor || Number.isNaN(valorNumerico) || valorNumerico <= 0) {
      novosErros.valor = "Informe um valor maior que zero.";
    }
    if (!data) novosErros.data = "Informe a data.";
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;

    setSalvando(true);
    try {
      const valores = {
        parcelasPagasAntes: existente ? Number(pagas) : 0,
        primeiraFatura: existente ? primeiraFatura : undefined,
        categoriaId: categoriaId || null,
        descricao: descricao.trim(),
        valor: valorNumerico,
        data,
        observacoes: observacoes.trim() || undefined,
        totalParcelas: parcelado ? Number(totalParcelas) : undefined,
      };
      const resposta = editando ? await atualizarCompra(editando.id, cartaoId, valores) : await criarCompra(cartaoId, valores);

      if (!resposta.sucesso) {
        setErroGeral(resposta.erro?.mensagem ?? "Não foi possível salvar.");
        return;
      }

      onSalvo();
      onClose();
    } catch {
      setErroGeral("Falha de conexão. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editando ? "Editar compra e parcelas" : "Cadastrar compra no cartão"}
      size="lg"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="submit" form="form-compra" loading={salvando}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="form-compra" onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {erroGeral && (
          <p role="alert" className="rounded-lg bg-danger-50 px-3.5 py-2.5 text-sm text-danger-600">
            {erroGeral}
          </p>
        )}

        {!editando && <Select label="O que deseja cadastrar?" value={existente ? "existente" : "nova"} onChange={e => setExistente(e.target.value === "existente")} disabled={salvando}>
          <option value="nova">Nova compra</option><option value="existente">Compra já realizada</option>
        </Select>}
        {bloqueado && <p className="text-sm text-graphite-600">Esta compra já tem pagamentos registrados. Você pode corrigir descrição, categoria e observações. Os valores e parcelas ficam preservados para manter seu histórico.</p>}
        {existente && <>
          <p className="text-sm text-graphite-600">Informe o valor TOTAL original da compra, o número total de parcelas e quantas já estavam pagas antes do cadastro. Apenas o restante ocupará o limite. Não cadastre novamente uma compra que já aparece no cartão.</p>
          <FormField label="Próxima fatura a pagar — mês de fechamento" type="month" value={primeiraFatura} onChange={e => setPrimeiraFatura(e.target.value)} disabled={salvando || bloqueado} />
        </>}
        <FormField
          label="Descrição"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          error={erros.descricao}
          disabled={salvando}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            label="Valor total original da compra (R$)"
            type="number"
            step="0.01"
            min="0"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            error={erros.valor}
            disabled={salvando || bloqueado}
          />
          <FormField
            label="Data da compra"
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            error={erros.data}
            disabled={salvando || bloqueado}
          />
        </div>

        <Select label="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} disabled={salvando}>
          <option value="">Sem categoria</option>
          {categorias.map((categoria) => (
            <option key={categoria.id} value={categoria.id}>
              {categoria.nome}
            </option>
          ))}
        </Select>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <FormField
            label="Nova categoria"
            value={novaCategoria}
            onChange={(e) => setNovaCategoria(e.target.value)}
            disabled={salvando || criandoCategoria}
            placeholder="Ex.: Mercado, Assinaturas..."
            className="flex-1"
          />
          <Button
            type="button"
            variant="secondary"
            onClick={handleCriarCategoria}
            loading={criandoCategoria}
            disabled={salvando || !novaCategoria.trim()}
          >
            Adicionar
          </Button>
        </div>

        <label className="flex items-center gap-2 text-sm text-graphite-700">
          <input
            type="checkbox"
            checked={parcelado}
            onChange={(e) => { setParcelado(e.target.checked); setPagas("0"); }}
            disabled={salvando || bloqueado}
            className="h-4 w-4 rounded border-graphite-300"
          />
          Compra parcelada
        </label>

        {parcelado && (
          <FormField
            label="Número total de parcelas"
            type="number"
            min="2"
            max="60"
            value={totalParcelas}
            onChange={(e) => setTotalParcelas(e.target.value)}
            disabled={salvando || bloqueado}
          />
        )}

        {existente && <FormField label="Parcelas já pagas antes do cadastro" type="number" min="0" max={parcelado ? totalParcelas : "1"} value={pagas} onChange={e => setPagas(e.target.value)} disabled={salvando || bloqueado} />}
        <p className="text-sm text-graphite-600">Parcelas a cadastrar: {Math.max(0, (parcelado ? Number(totalParcelas) : 1) - (existente ? Number(pagas) : 0))}. {editando && "Ao salvar, todas as parcelas desta compra serão atualizadas."}</p>
        <Textarea label="Observações" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} disabled={salvando} />
      </form>
    </Modal>
  );
}
