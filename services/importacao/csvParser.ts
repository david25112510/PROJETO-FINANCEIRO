import { ValidationError } from "@/lib/errors";
import type { TransacaoImportada } from "./types";
import { dataEstrita, valorEstrito, validarConteudo, MAX_IMPORT_ROWS } from "./validacao";
const normalizar = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function lerLinhas(texto: string): string[][] {
  const delimitador = texto.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
  const linhas: string[][] = [];
  let linha: string[] = [], campo = "", aspas = false, fechado = false;
  for (let i = 0; i <= texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === undefined) throw new ValidationError("CSV com aspas não fechadas.");
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; }
        else { aspas = false; fechado = true; }
      } else campo += c;
    } else if (c === '"' && campo === "" && !fechado) aspas = true;
    else if (c === delimitador || c === "\n" || c === "\r" || c === undefined) {
      linha.push(campo); campo = ""; fechado = false;
      if (c !== delimitador) {
        if (linha.some(v => v.trim())) linhas.push(linha);
        if (linhas.length > MAX_IMPORT_ROWS + 1) throw new ValidationError(`Máximo de ${MAX_IMPORT_ROWS} transações.`);
        linha = [];
        if (c === "\r" && texto[i + 1] === "\n") i++;
      }
    } else {
      if (fechado || c === '"') throw new ValidationError("CSV com aspas ou delimitador inválido.");
      campo += c;
    }
  }
  return linhas;
}

export function parseCsv(conteudo: string): TransacaoImportada[] {
  validarConteudo(conteudo);
  const linhas = lerLinhas(conteudo.replace(/^\uFEFF/, ""));
  if (!linhas.length) return [];
  const cabecalho = linhas[0].map(normalizar);
  const d = cabecalho.indexOf("data"), v = cabecalho.indexOf("valor"), t = cabecalho.indexOf("tipo");
  const desc = cabecalho.findIndex(c => c === "descricao" || c === "historico");
  if (d < 0 || v < 0 || desc < 0) throw new ValidationError("O CSV precisa ter as colunas 'data', 'descricao' e 'valor'.", "CSV_COLUNAS_INVALIDAS");
  return linhas.slice(1).map((colunas, i) => {
    const texto = colunas[d]?.trim() ?? "";
    const iso = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), br = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const data = iso ? dataEstrita(+iso[1], +iso[2], +iso[3]) : br ? dataEstrita(+br[3], +br[2], +br[1]) : null;
    const valor = valorEstrito(colunas[v] ?? "");
    const descricao = colunas[desc]?.trim();
    const tipo = t < 0 ? (valor !== null && valor > 0 ? "receita" : "despesa") : normalizar(colunas[t] ?? "");
    if (colunas.length !== cabecalho.length || !data || valor === null || !descricao || descricao.length > 120 || !["receita", "despesa"].includes(tipo)) {
      throw new ValidationError(`Registro ${i + 2} inválido: confira data, descrição, valor e tipo. Nenhuma transação foi importada.`);
    }
    return { data, descricao, valor: Math.abs(valor), tipo: tipo === "receita" ? "RECEITA" : "DESPESA" };
  });
}
