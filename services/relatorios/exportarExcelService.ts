import writeExcelFile, { type SheetData } from "write-excel-file/node";
import type { RelatorioResultado } from "./relatorioService";
import { formatarData } from "@/lib/format";

type Value = string | number | null;
function sheetData(rows: Value[][]): SheetData {
  return rows.map((row, index) => row.map(value => {
    const style = index === 0 ? { fontWeight: "bold" as const } : {};
    if (value === null) return null;
    return typeof value === "number" ? { type: Number, value, ...style } : { type: String, value, ...style };
  }));
}
export async function gerarExcelRelatorio(r: RelatorioResultado): Promise<Buffer> {
  const resumo: Value[][] = [
    ["Indicador", "Valor"],
    ["Período", `${formatarData(r.periodo.dataInicio)} a ${formatarData(r.periodo.dataFim)}`],
    ["Total de receitas", r.periodo.totalReceitas], ["Total de despesas", r.periodo.totalDespesas], ["Saldo", r.periodo.saldo],
  ];
  if (r.comparacao) {
    const c = r.comparacao;
    resumo.push([], ["Período de comparação", `${formatarData(c.dataInicio)} a ${formatarData(c.dataFim)}`],
      ["Receitas (período de comparação)", c.totalReceitas], ["Despesas (período de comparação)", c.totalDespesas],
      ["Saldo (período de comparação)", c.saldo], ["Variação de receitas (%)", c.variacaoReceitas],
      ["Variação de despesas (%)", c.variacaoDespesas], ["Variação de saldo (%)", c.variacaoSaldo]);
  }
  const categorias: Value[][] = [["Tipo", "Categoria", "Total"],
    ...r.receitasPorCategoria.map(c => ["Receita", c.nome, c.total]),
    ...r.despesasPorCategoria.map(c => ["Despesa", c.nome, c.total])];
  const serie: Value[][] = [["Mês", "Ano", "Receitas", "Despesas", "Saldo"],
    ...r.serieMensal.map(p => [p.mes, p.ano, p.receitas, p.despesas, p.saldo])];
  // Texto sempre tipado como String: nomes iniciados por '=' não viram fórmulas.
  return writeExcelFile([
    { sheet: "Resumo", data: sheetData(resumo), columns: [{ width: 32 }, { width: 20 }] },
    { sheet: "Por Categoria", data: sheetData(categorias), columns: [{ width: 12 }, { width: 28 }, { width: 16 }] },
    { sheet: "Série Mensal", data: sheetData(serie), columns: [8, 8, 16, 16, 16].map(width => ({ width })) },
  ]).toBuffer();
}
