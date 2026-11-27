import { criarProvedorOpenWA, obterConfigOpenWA } from "./openwaProvider";

/** Adaptador de envio. Credenciais ficam somente no servidor. */
export interface ProvedorWhatsApp {
  nome: string;
  enviarMensagem(numeroDestino: string, texto: string): Promise<void>;
}

export function obterProvedorConfigurado(): ProvedorWhatsApp | null {
  const config = obterConfigOpenWA();
  return config ? criarProvedorOpenWA(config) : null;
}
