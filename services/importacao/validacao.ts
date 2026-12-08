import { ValidationError } from "@/lib/errors";
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;
export function validarConteudo(conteudo: string) {
  if (Buffer.byteLength(conteudo, "utf8") > MAX_IMPORT_BYTES) throw new ValidationError("Arquivo muito grande (máximo 2MB).");
}
export function dataEstrita(ano: number, mes: number, dia: number): Date | null {
  if (ano < 1900 || ano > 2099 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia ? data : null;
}
export function valorEstrito(texto: string): number | null {
  let s = texto.trim().replace(/^R\$\s*/, "");
  if (/^-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, "");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && Math.abs(n) > 0 && Math.abs(n) <= 9999999999.99 ? n : null;
}
