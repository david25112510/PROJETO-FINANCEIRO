export type TransacaoImportada = {
  origemId?: string;
  data: Date;
  descricao: string;
  valor: number;
  tipo: "RECEITA" | "DESPESA";
};
