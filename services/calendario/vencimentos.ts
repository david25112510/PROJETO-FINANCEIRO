/**
 * Tipos e regras puras do calendário de vencimentos.
 * Sem acesso a banco: recebe itens já coletados e classifica/resume.
 * Datas são strings ISO (YYYY-MM-DD) em UTC, como o restante do app.
 */

export type TipoVencimento =
  | "DESPESA_FIXA"
  | "FATURA"
  | "FINANCIAMENTO"
  | "DIVIDA"
  | "DESPESA_FUTURA";

export type StatusVencimento = "PAGO" | "ATRASADO" | "VENCE_EM_BREVE" | "PENDENTE" | "SEM_DATA";

export type ItemVencimento = {
  id: string;
  tipo: TipoVencimento;
  descricao: string;
  valor: number;
  /** YYYY-MM-DD ou null quando a fonte não tem dia de vencimento cadastrado. */
  data: string | null;
  status: StatusVencimento;
  /** Dias até vencer (negativo = atrasado há X dias). Null sem data. */
  diasParaVencer: number | null;
  /** Data estimada (ex.: financiamento sem cronograma contratual). */
  estimado: boolean;
  detalhe: string | null;
  href: string;
};

export const ROTULOS_TIPO: Record<TipoVencimento, string> = {
  DESPESA_FIXA: "Despesa fixa",
  FATURA: "Fatura de cartão",
  FINANCIAMENTO: "Financiamento",
  DIVIDA: "Dívida",
  DESPESA_FUTURA: "Despesa futura",
};

const DIA_MS = 24 * 60 * 60 * 1000;

export function paraDataUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function diasEntre(deIso: string, ateIso: string): number {
  return Math.round((paraDataUtc(ateIso).getTime() - paraDataUtc(deIso).getTime()) / DIA_MS);
}

/** Classifica um vencimento em relação a hoje (America/Sao_Paulo, já resolvido pelo chamador). */
export function classificarVencimento(
  data: string | null,
  hojeIso: string,
  pago: boolean,
): { status: StatusVencimento; diasParaVencer: number | null } {
  if (!data) return { status: "SEM_DATA", diasParaVencer: null };
  const diasParaVencer = diasEntre(hojeIso, data);
  if (pago) return { status: "PAGO", diasParaVencer };
  if (diasParaVencer < 0) return { status: "ATRASADO", diasParaVencer };
  if (diasParaVencer <= 3) return { status: "VENCE_EM_BREVE", diasParaVencer };
  return { status: "PENDENTE", diasParaVencer };
}

export function montarItem(
  base: Omit<ItemVencimento, "status" | "diasParaVencer">,
  hojeIso: string,
  pago: boolean,
): ItemVencimento {
  return { ...base, ...classificarVencimento(base.data, hojeIso, pago) };
}

export function ordenarItens(itens: ItemVencimento[]): ItemVencimento[] {
  return [...itens].sort((a, b) => {
    if (a.data === b.data) return b.valor - a.valor;
    if (!a.data) return 1;
    if (!b.data) return -1;
    return a.data < b.data ? -1 : 1;
  });
}

const centavos = (valor: number) => Math.round(valor * 100);

export function resumirItens(itens: ItemVencimento[]) {
  const somar = (lista: ItemVencimento[]) => lista.reduce((s, i) => s + centavos(i.valor), 0) / 100;
  const abertos = itens.filter((i) => i.status !== "PAGO");
  return {
    totalMes: somar(itens),
    totalAberto: somar(abertos),
    totalPago: somar(itens.filter((i) => i.status === "PAGO")),
    totalAtrasado: somar(itens.filter((i) => i.status === "ATRASADO")),
    quantidade: itens.length,
    atrasados: itens.filter((i) => i.status === "ATRASADO").length,
    vencemEmBreve: itens.filter((i) => i.status === "VENCE_EM_BREVE").length,
  };
}

/** Alertas: atrasados e vencendo em até 3 dias (nunca inclui pagos ou sem data). */
export function filtrarAlertas(itens: ItemVencimento[]): ItemVencimento[] {
  return ordenarItens(itens.filter((i) => i.status === "ATRASADO" || i.status === "VENCE_EM_BREVE"));
}

/** Janela [início, fim] de um mês YYYY-MM, inclusive. */
export function janelaDoMes(mes: string): { inicio: string; fim: string } {
  const [ano, numero] = mes.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimoDia).padStart(2, "0")}` };
}

export function somarDias(iso: string, dias: number): string {
  return new Date(paraDataUtc(iso).getTime() + dias * DIA_MS).toISOString().slice(0, 10);
}

/** Competências YYYY-MM tocadas pela janela, da primeira à última. */
export function competenciasDaJanela(inicioIso: string, fimIso: string): string[] {
  const competencias: string[] = [];
  let [ano, mes] = inicioIso.slice(0, 7).split("-").map(Number);
  const fim = fimIso.slice(0, 7);
  for (;;) {
    const atual = `${ano}-${String(mes).padStart(2, "0")}`;
    competencias.push(atual);
    if (atual >= fim) return competencias;
    mes += 1;
    if (mes > 12) { mes = 1; ano += 1; }
  }
}
