/**
 * Motor puro da projeção de fluxo de caixa ("Posso gastar?").
 * Sem acesso a banco: recebe saldo atual, vencimentos não pagos e receitas
 * futuras já lançadas, e projeta o saldo dia a dia em centavos inteiros.
 * Datas são strings ISO (YYYY-MM-DD). Vencimento atrasado entra como hoje:
 * ele já deveria ter sido pago, então pesa no saldo imediatamente.
 */

export type VencimentoProjecao = {
  id: string;
  descricao: string;
  valor: number;
  /** YYYY-MM-DD (pode estar no passado = atrasado). */
  data: string;
  href?: string;
};

export type ReceitaProjecao = {
  id: string;
  descricao: string;
  valor: number;
  data: string;
};

export type ItemForaDaProjecao = {
  id: string;
  descricao: string;
  valor: number;
  detalhe: string | null;
  href: string;
};

export type EventoProjetado = {
  id: string;
  tipo: "VENCIMENTO" | "RECEITA";
  descricao: string;
  valor: number;
  /** Data original do vencimento/receita. */
  data: string;
  /** Data em que pesa na projeção (atrasado = hoje). */
  dataEfetiva: string;
  atrasado: boolean;
  saldoApos: number;
  href: string | null;
};

export type HorizonteProjecao = {
  dias: number;
  ate: string;
  totalVencer: number;
  totalReceitas: number;
  saldoProjetado: number;
  menorSaldo: number;
  dataMenorSaldo: string;
};

export type ProjecaoFluxo = {
  hoje: string;
  saldoAtual: number;
  /**
   * Quanto dá para gastar hoje sem o saldo projetado ficar negativo em
   * nenhum dia dos próximos 30 dias: é o menor saldo projetado do período.
   * Sem receitas futuras no caminho, equivale a saldo atual menos tudo que
   * vence em 30 dias. Pode ser negativo (faltam X para cobrir o período).
   */
  possoGastarHoje: number;
  horizontes: HorizonteProjecao[];
  primeiroDiaNegativo: {
    data: string;
    /** Vencimento que derrubou o saldo; null se já começa negativo. */
    causador: { id: string; descricao: string; valor: number } | null;
    saldoApos: number;
  } | null;
  proximosVencimentos: EventoProjetado[];
  foraDaProjecao: { itens: ItemForaDaProjecao[]; total: number };
};

const DIA_MS = 24 * 60 * 60 * 1000;
const centavos = (valor: number) => Math.round(valor * 100);
const reais = (cent: number) => cent / 100;

export function somarDiasIso(iso: string, dias: number): string {
  return new Date(new Date(`${iso}T00:00:00Z`).getTime() + dias * DIA_MS)
    .toISOString()
    .slice(0, 10);
}

export function projetarFluxo(entrada: {
  hoje: string;
  saldoAtual: number;
  vencimentos: VencimentoProjecao[];
  receitasFuturas: ReceitaProjecao[];
  semData: ItemForaDaProjecao[];
}): ProjecaoFluxo {
  const { hoje } = entrada;
  const limite90 = somarDiasIso(hoje, 90);
  const saldoInicialCent = centavos(entrada.saldoAtual);

  type EventoCent = Omit<EventoProjetado, "valor" | "saldoApos"> & {
    valorCent: number;
    saldoAposCent: number;
  };

  const eventos: EventoCent[] = [
    ...entrada.vencimentos
      .filter((v) => v.valor > 0 && v.data <= limite90)
      .map((v): EventoCent => ({
        id: v.id,
        tipo: "VENCIMENTO",
        descricao: v.descricao,
        valorCent: centavos(v.valor),
        data: v.data,
        dataEfetiva: v.data < hoje ? hoje : v.data,
        atrasado: v.data < hoje,
        saldoAposCent: 0,
        href: v.href ?? null,
      })),
    ...entrada.receitasFuturas
      .filter((r) => r.valor > 0 && r.data > hoje && r.data <= limite90)
      .map((r): EventoCent => ({
        id: r.id,
        tipo: "RECEITA",
        descricao: r.descricao,
        valorCent: centavos(r.valor),
        data: r.data,
        dataEfetiva: r.data,
        atrasado: false,
        saldoAposCent: 0,
        href: null,
      })),
  ].sort((a, b) => {
    if (a.dataEfetiva !== b.dataEfetiva) return a.dataEfetiva < b.dataEfetiva ? -1 : 1;
    // No mesmo dia, receita entra antes do vencimento sair.
    if (a.tipo !== b.tipo) return a.tipo === "RECEITA" ? -1 : 1;
    return b.valorCent - a.valorCent;
  });

  let saldoCent = saldoInicialCent;
  for (const evento of eventos) {
    saldoCent += evento.tipo === "RECEITA" ? evento.valorCent : -evento.valorCent;
    evento.saldoAposCent = saldoCent;
  }

  const horizontes = [30, 60, 90].map((dias): HorizonteProjecao => {
    const ate = somarDiasIso(hoje, dias);
    const doPeriodo = eventos.filter((e) => e.dataEfetiva <= ate);
    let menorCent = saldoInicialCent;
    let dataMenor = hoje;
    for (const evento of doPeriodo) {
      if (evento.saldoAposCent < menorCent) {
        menorCent = evento.saldoAposCent;
        dataMenor = evento.dataEfetiva;
      }
    }
    return {
      dias,
      ate,
      totalVencer: reais(
        doPeriodo.filter((e) => e.tipo === "VENCIMENTO").reduce((s, e) => s + e.valorCent, 0),
      ),
      totalReceitas: reais(
        doPeriodo.filter((e) => e.tipo === "RECEITA").reduce((s, e) => s + e.valorCent, 0),
      ),
      saldoProjetado: reais(doPeriodo.at(-1)?.saldoAposCent ?? saldoInicialCent),
      menorSaldo: reais(menorCent),
      dataMenorSaldo: dataMenor,
    };
  });

  let primeiroDiaNegativo: ProjecaoFluxo["primeiroDiaNegativo"] = null;
  if (saldoInicialCent < 0) {
    primeiroDiaNegativo = { data: hoje, causador: null, saldoApos: reais(saldoInicialCent) };
  } else {
    const evento = eventos.find((e) => e.saldoAposCent < 0);
    if (evento) {
      primeiroDiaNegativo = {
        data: evento.dataEfetiva,
        causador: { id: evento.id, descricao: evento.descricao, valor: reais(evento.valorCent) },
        saldoApos: reais(evento.saldoAposCent),
      };
    }
  }

  return {
    hoje,
    saldoAtual: reais(saldoInicialCent),
    possoGastarHoje: horizontes[0].menorSaldo,
    horizontes,
    primeiroDiaNegativo,
    proximosVencimentos: eventos
      .filter((e) => e.tipo === "VENCIMENTO")
      .map((e) => ({
        id: e.id,
        tipo: e.tipo,
        descricao: e.descricao,
        valor: reais(e.valorCent),
        data: e.data,
        dataEfetiva: e.dataEfetiva,
        atrasado: e.atrasado,
        saldoApos: reais(e.saldoAposCent),
        href: e.href,
      })),
    foraDaProjecao: {
      itens: entrada.semData,
      total: reais(entrada.semData.reduce((s, i) => s + centavos(i.valor), 0)),
    },
  };
}
