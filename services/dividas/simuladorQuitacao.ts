/**
 * Motor puro do simulador de quitação de dívidas.
 *
 * Compara três formas de pagar as dívidas ativas:
 * - AVALANCHE: o valor extra mensal vai para a dívida de maior taxa
 *   (desempate: menor saldo). Minimiza juros.
 * - BOLA_DE_NEVE: o extra vai para a dívida de menor saldo
 *   (desempate: maior taxa). Quita dívidas mais cedo, motivando.
 * - SO_MINIMO: referência pagando só a parcela mínima de cada dívida,
 *   sem extra e sem redirecionar parcelas de dívidas quitadas.
 *
 * Regras da simulação (mês a mês, tudo em centavos inteiros):
 * 1. Cada dívida rende juros sobre o saldo no início do mês.
 * 2. Paga-se a parcela mínima de todas: `valorParcela` quando cadastrada;
 *    senão um mínimo ESTIMADO de juros do mês + 1% do saldo, com amortização
 *    mínima de R$ 10 para o saldo não ficar assintótico (marcado com
 *    `minimoEstimado` para a UI deixar a estimativa explícita).
 * 3. O extra inteiro vai para a dívida-alvo da estratégia; se ela quitar
 *    no meio do mês, o restante do extra segue para o próximo alvo.
 * 4. Quando uma dívida quita, a parcela dela soma ao extra dos meses
 *    seguintes (o orçamento mensal total se mantém).
 * Teto de segurança de 600 meses; dívida que não quita até lá volta com
 * `mesQuitacao: null` em vez de um número inventado.
 */

export type EstrategiaQuitacao = "AVALANCHE" | "BOLA_DE_NEVE" | "SO_MINIMO";

export type DividaSimulacao = {
  id: string;
  descricao: string;
  credor?: string | null;
  /** Saldo atual em reais. */
  saldo: number;
  /** Taxa de juros mensal em % (ex.: 2.99 = 2,99% ao mês). */
  taxaMensal: number;
  /** Parcela mensal cadastrada em reais, quando houver. */
  valorParcela?: number | null;
  parcelasRestantes?: number | null;
};

export type ResultadoDivida = {
  id: string;
  descricao: string;
  credor: string | null;
  saldoInicial: number;
  taxaMensal: number;
  /** Parcela mínima do primeiro mês simulado, em reais. */
  parcelaMinima: number;
  minimoEstimado: boolean;
  /** Mês da simulação (1 = próximo mês) em que a dívida zera. */
  mesQuitacao: number | null;
  /** "YYYY-MM" da quitação, a partir do mês de referência. */
  dataQuitacao: string | null;
  /** null quando a dívida não quita no teto: somar juros de 600 meses
   *  de saldo crescente produziria um número absurdo e sem sentido. */
  jurosPagos: number | null;
  totalPago: number | null;
  /** true quando a parcela mínima não cobre nem os juros do primeiro mês:
   *  pagando só ela, o saldo cresce em vez de cair. */
  parcelaMenorQueJuros: boolean;
};

export type ResultadoEstrategia = {
  estrategia: EstrategiaQuitacao;
  mesesAteLivre: number | null;
  dataLivre: string | null;
  /** null quando alguma dívida não quita no teto de meses. */
  totalJuros: number | null;
  totalPago: number | null;
  /** Ids na ordem em que as dívidas quitam. */
  ordemQuitacao: string[];
  dividas: ResultadoDivida[];
};

export type ComparativoQuitacao = {
  /** Valor extra mensal simulado, em reais. */
  extra: number;
  /** Mês de referência "YYYY-MM"; o mês 1 da simulação é o seguinte. */
  referencia: string;
  totalDividas: number;
  saldoTotal: number;
  /** true quando todas as taxas cadastradas são iguais: as estratégias empatam. */
  taxasIguais: boolean;
  /** true quando alguma dívida não tem parcela e usa o mínimo estimado. */
  usaMinimoEstimado: boolean;
  estrategias: Record<EstrategiaQuitacao, ResultadoEstrategia>;
  /** Juros economizados (positivo = economiza) entre estratégias. */
  /** null quando alguma das estratégias comparadas não quita no teto. */
  economiaJuros: {
    avalancheVsMinimo: number | null;
    bolaDeNeveVsMinimo: number | null;
    avalancheVsBolaDeNeve: number | null;
  };
};

export const TETO_MESES = 600;

const paraCentavos = (reais: number) => Math.round(reais * 100);
const paraReais = (centavos: number) => Math.round(centavos) / 100;

function somarMeses(referencia: string, meses: number): string {
  const [ano, mes] = referencia.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  return data.toISOString().slice(0, 7);
}

function mesAtualBrasil(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" })
    .format(new Date())
    .slice(0, 7);
}

type EstadoDivida = {
  entrada: DividaSimulacao;
  saldoCent: number;
  parcelaCent: number | null;
  minimoEstimado: boolean;
  parcelaMinimaPrimeiroMesCent: number;
  jurosPagosCent: number;
  totalPagoCent: number;
  mesQuitacao: number | null;
};

function escolherAlvo(ativas: EstadoDivida[], estrategia: EstrategiaQuitacao): EstadoDivida {
  return [...ativas].sort((a, b) => {
    if (estrategia === "AVALANCHE") {
      return b.entrada.taxaMensal - a.entrada.taxaMensal || a.saldoCent - b.saldoCent;
    }
    return a.saldoCent - b.saldoCent || b.entrada.taxaMensal - a.entrada.taxaMensal;
  })[0];
}

function simularEstrategia(
  dividas: DividaSimulacao[],
  extraCent: number,
  estrategia: EstrategiaQuitacao,
  referencia: string,
): ResultadoEstrategia {
  const estados: EstadoDivida[] = dividas.map((entrada) => ({
    entrada,
    saldoCent: paraCentavos(entrada.saldo),
    parcelaCent: entrada.valorParcela ? paraCentavos(entrada.valorParcela) : null,
    minimoEstimado: !entrada.valorParcela,
    parcelaMinimaPrimeiroMesCent: 0,
    jurosPagosCent: 0,
    totalPagoCent: 0,
    mesQuitacao: null,
  }));

  let liberadoCent = 0; // parcelas de dívidas já quitadas, redirecionadas ao extra

  for (let mes = 1; mes <= TETO_MESES; mes++) {
    const ativas = estados.filter((e) => e.saldoCent > 0);
    if (ativas.length === 0) break;

    // 1) Juros do mês sobre o saldo inicial de cada dívida.
    const minimoDoMes = new Map<string, number>();
    for (const estado of ativas) {
      const jurosCent = Math.round((estado.saldoCent * estado.entrada.taxaMensal) / 100);
      const minimoCent =
        estado.parcelaCent ?? jurosCent + Math.max(1000, Math.round(estado.saldoCent * 0.01));
      minimoDoMes.set(estado.entrada.id, minimoCent);
      if (mes === 1) estado.parcelaMinimaPrimeiroMesCent = minimoCent;
      estado.saldoCent += jurosCent;
      estado.jurosPagosCent += jurosCent;
    }

    // 2) Parcela mínima de todas.
    for (const estado of ativas) {
      const pagamento = Math.min(minimoDoMes.get(estado.entrada.id) ?? 0, estado.saldoCent);
      estado.saldoCent -= pagamento;
      estado.totalPagoCent += pagamento;
    }

    // 3) Extra inteiro para o alvo da estratégia (só mínimo não tem extra
    //    nem redireciona parcelas liberadas).
    if (estrategia !== "SO_MINIMO") {
      let poolCent = extraCent + liberadoCent;
      while (poolCent > 0) {
        const restantes = estados.filter((e) => e.saldoCent > 0);
        if (restantes.length === 0) break;
        const alvo = escolherAlvo(restantes, estrategia);
        const pagamento = Math.min(poolCent, alvo.saldoCent);
        alvo.saldoCent -= pagamento;
        alvo.totalPagoCent += pagamento;
        poolCent -= pagamento;
      }
    }

    // 4) Registra quitações do mês e libera a parcela para os próximos.
    for (const estado of ativas) {
      if (estado.saldoCent === 0 && estado.mesQuitacao === null) {
        estado.mesQuitacao = mes;
        liberadoCent += minimoDoMes.get(estado.entrada.id) ?? 0;
      }
    }
  }

  const resultados: ResultadoDivida[] = estados.map((estado) => ({
    id: estado.entrada.id,
    descricao: estado.entrada.descricao,
    credor: estado.entrada.credor ?? null,
    saldoInicial: paraReais(paraCentavos(estado.entrada.saldo)),
    taxaMensal: estado.entrada.taxaMensal,
    parcelaMinima: paraReais(estado.parcelaMinimaPrimeiroMesCent),
    minimoEstimado: estado.minimoEstimado,
    mesQuitacao: estado.mesQuitacao,
    dataQuitacao: estado.mesQuitacao === null ? null : somarMeses(referencia, estado.mesQuitacao),
    jurosPagos: estado.mesQuitacao === null ? null : paraReais(estado.jurosPagosCent),
    totalPago: estado.mesQuitacao === null ? null : paraReais(estado.totalPagoCent),
    parcelaMenorQueJuros:
      estado.parcelaMinimaPrimeiroMesCent <
      Math.round((paraCentavos(estado.entrada.saldo) * estado.entrada.taxaMensal) / 100),
  }));

  const todasQuitadas = resultados.every((r) => r.mesQuitacao !== null);
  const mesesAteLivre = todasQuitadas
    ? Math.max(0, ...resultados.map((r) => r.mesQuitacao ?? 0))
    : null;

  return {
    estrategia,
    mesesAteLivre,
    dataLivre: mesesAteLivre === null ? null : somarMeses(referencia, mesesAteLivre),
    totalJuros: todasQuitadas
      ? paraReais(estados.reduce((soma, e) => soma + e.jurosPagosCent, 0))
      : null,
    totalPago: todasQuitadas
      ? paraReais(estados.reduce((soma, e) => soma + e.totalPagoCent, 0))
      : null,
    ordemQuitacao: [...resultados]
      .filter((r) => r.mesQuitacao !== null)
      .sort((a, b) => (a.mesQuitacao ?? 0) - (b.mesQuitacao ?? 0))
      .map((r) => r.id),
    dividas: resultados,
  };
}

/**
 * Simula as três estratégias para as dívidas informadas.
 * `extra` é o valor mensal (em reais) disponível além das parcelas mínimas.
 * Dívidas com saldo zero ou negativo são ignoradas.
 */
export function simularQuitacao(
  dividas: DividaSimulacao[],
  extra: number,
  referencia: string = mesAtualBrasil(),
): ComparativoQuitacao {
  const ativas = dividas.filter((d) => d.saldo > 0);
  const extraCent = paraCentavos(Math.max(0, extra));

  const avalanche = simularEstrategia(ativas, extraCent, "AVALANCHE", referencia);
  const bolaDeNeve = simularEstrategia(ativas, extraCent, "BOLA_DE_NEVE", referencia);
  const soMinimo = simularEstrategia(ativas, 0, "SO_MINIMO", referencia);

  const taxas = new Set(ativas.map((d) => d.taxaMensal));

  return {
    extra: paraReais(extraCent),
    referencia,
    totalDividas: ativas.length,
    saldoTotal: paraReais(ativas.reduce((soma, d) => soma + paraCentavos(d.saldo), 0)),
    taxasIguais: ativas.length > 1 && taxas.size === 1,
    usaMinimoEstimado: ativas.some((d) => !d.valorParcela),
    estrategias: { AVALANCHE: avalanche, BOLA_DE_NEVE: bolaDeNeve, SO_MINIMO: soMinimo },
    economiaJuros: {
      avalancheVsMinimo:
        soMinimo.totalJuros === null || avalanche.totalJuros === null
          ? null
          : paraReais(paraCentavos(soMinimo.totalJuros - avalanche.totalJuros)),
      bolaDeNeveVsMinimo:
        soMinimo.totalJuros === null || bolaDeNeve.totalJuros === null
          ? null
          : paraReais(paraCentavos(soMinimo.totalJuros - bolaDeNeve.totalJuros)),
      avalancheVsBolaDeNeve:
        bolaDeNeve.totalJuros === null || avalanche.totalJuros === null
          ? null
          : paraReais(paraCentavos(bolaDeNeve.totalJuros - avalanche.totalJuros)),
    },
  };
}
