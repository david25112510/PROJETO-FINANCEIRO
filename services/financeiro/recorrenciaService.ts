import type { FrequenciaRecorrencia } from "@prisma/client";
import { adicionarMesesPreservandoDia } from "@/services/financeiro/dateUtils";

/** Quantas ocorrências futuras materializar ao criar um lançamento recorrente. */
export const HORIZONTE_OCORRENCIAS_RECORRENCIA = 12;

const MESES_POR_FREQUENCIA: Record<FrequenciaRecorrencia, number> = {
  SEMANAL: 0, // tratado à parte (dias, não meses)
  MENSAL: 1,
  BIMESTRAL: 2,
  TRIMESTRAL: 3,
  SEMESTRAL: 6,
  ANUAL: 12,
};

function dataDaOcorrencia(data: Date, frequencia: FrequenciaRecorrencia, indice: number): Date {
  if (frequencia === "SEMANAL") {
    const proxima = new Date(data);
    proxima.setDate(proxima.getDate() + 7 * indice);
    return proxima;
  }
  return adicionarMesesPreservandoDia(data, MESES_POR_FREQUENCIA[frequencia] * indice);
}

/**
 * Gera as datas das ocorrências de um lançamento recorrente, a partir da data inicial.
 * A primeira data retornada é a própria `dataInicial`.
 */
export function gerarDatasRecorrencia(
  dataInicial: Date,
  frequencia: FrequenciaRecorrencia,
  quantidadeOcorrencias: number = HORIZONTE_OCORRENCIAS_RECORRENCIA,
): Date[] {
  const datas: Date[] = [dataInicial];
  for (let i = 1; i < quantidadeOcorrencias; i++) {
    datas.push(dataDaOcorrencia(dataInicial, frequencia, i));
  }
  return datas;
}
