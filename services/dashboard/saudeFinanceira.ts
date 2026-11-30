export type MesFinanceiro = { mes: string; receitas: number; despesas: number; saldo: number; margem: number | null; situacao: string };
type Lancamento = { data: Date; valor: number };

export function resumirMes(mes: string, receitas: number, despesas: number): MesFinanceiro {
  const saldo = Math.round((receitas - despesas) * 100) / 100;
  return {
    mes, receitas, despesas, saldo,
    margem: receitas > 0 ? saldo / receitas * 100 : null,
    situacao: receitas === 0 && despesas === 0 ? "Sem lançamentos" : receitas === 0 ? "Despesas sem receita registrada" : saldo < 0 ? "Despesas acima das receitas" : saldo === 0 ? "Receitas e despesas iguais" : "Receitas acima das despesas",
  };
}

export function calcularEvolucaoFinanceira(hoje: Date, receitas: Lancamento[], despesas: Lancamento[]): MesFinanceiro[] {
  return Array.from({ length: 6 }, (_, i) => {
    const inicio = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 5 + i, 1));
    const mes = inicio.toISOString().slice(0, 7);
    const somar = (itens: Lancamento[]) => itens.filter(item => item.data.toISOString().slice(0, 7) === mes).reduce((centavos, item) => centavos + Math.round(item.valor * 100), 0) / 100;
    return resumirMes(mes, somar(receitas), somar(despesas));
  });
}
