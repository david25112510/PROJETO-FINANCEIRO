/** Formato canônico para comparação; nunca interpretar um identificador @lid como telefone. */
export function normalizarNumeroWhatsapp(numero: string): string {
  if (!/^[+\d\s().-]+$/.test(numero)) throw new Error("Número de telefone inválido.");
  const digitos = numero.replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(digitos)) throw new Error("Informe o telefone com código do país e DDD.");
  return digitos;
}

export function variantesNumeroWhatsapp(numero: string): string[] {
  const normalizado = normalizarNumeroWhatsapp(numero);
  return [normalizado, `+${normalizado}`];
}
