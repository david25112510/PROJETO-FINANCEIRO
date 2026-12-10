import { LancamentosPage } from "@/features/lancamentos/components/LancamentosPage";

export default async function Page({ searchParams }: { searchParams: Promise<{ novo?: string }> }) {
  const novo = (await searchParams).novo === "1";
  return <LancamentosPage key={novo ? "novo" : "lista"} abrirNovo={novo} titulo="Receitas" descricao="Salários, rendimentos e outras entradas." recurso="receitas" tipoCategoria="RECEITA" />;
}
