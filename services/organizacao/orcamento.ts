export const GRUPOS = ["NECESSIDADES", "DESEJOS", "PRIORIDADES"] as const;
export type Grupo = typeof GRUPOS[number] | "SEM_GRUPO";
export const NOMES: Record<Grupo, string> = { NECESSIDADES: "Necessidades essenciais", DESEJOS: "Desejos e estilo de vida", PRIORIDADES: "Prioridades financeiras", SEM_GRUPO: "Sem classificação" };
export function sugerirGrupo(nome: string): Grupo {
  const n = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(reserva|investimento|investimentos|aposentadoria|divida|dividas|financiamento)\b/.test(n)) return "PRIORIDADES";
  if (/\b(lazer|restaurante|restaurantes|delivery|viagem|viagens|hobby|hobbies|assinatura|assinaturas|streaming|entretenimento)\b/.test(n)) return "DESEJOS";
  if (/\b(moradia|aluguel|condominio|agua|luz|energia|internet|supermercado|mercado|transporte|combustivel|saude|farmacia|educacao|escola|alimentacao)\b/.test(n)) return "NECESSIDADES";
  return "SEM_GRUPO";
}
export function limites503020(rendaCentavos: number) {
  const necessidades = Math.floor(rendaCentavos * 50 / 100);
  const desejos = Math.floor(rendaCentavos * 30 / 100);
  return { NECESSIDADES: necessidades, DESEJOS: desejos, PRIORIDADES: rendaCentavos - necessidades - desejos };
}
