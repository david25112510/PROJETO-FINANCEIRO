/** A confirmação obrigatória exige ativação explícita pelo operador. */
export function exigeConfirmacaoEmail(): boolean {
  return process.env.REQUIRE_EMAIL_CONFIRMATION === "true";
}
