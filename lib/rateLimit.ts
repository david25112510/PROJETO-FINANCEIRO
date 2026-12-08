export type ResultadoRateLimit = {
  permitido: boolean;
  restantes: number;
  resetEm: number;
};

/**
 * Limitador de taxa em memória (janela deslizante), escopo do processo.
 * Mesma limitação de lib/cache.ts: em múltiplas instâncias precisaria de um
 * armazenamento compartilhado (ex.: Redis). Suficiente para este estágio.
 */
export class RateLimiter {
  private store = new Map<string, { timestamps: number[]; expiresAt: number }>();
  constructor(private readonly maxKeys = 10000, private readonly now = Date.now) {}
  get tamanho() { return this.store.size; }

  tentar(chave: string, limite: number, janelaMs: number): ResultadoRateLimit {
    const agora = this.now();
    for (const [key, bucket] of this.store) if (bucket.expiresAt <= agora) this.store.delete(key);
    if (chave.length > 256 || (!this.store.has(chave) && this.store.size >= this.maxKeys)) {
      return { permitido: false, restantes: 0, resetEm: agora + janelaMs };
    }
    const timestamps = (this.store.get(chave)?.timestamps ?? []).filter((t) => agora - t < janelaMs);

    if (timestamps.length >= limite) {
      this.store.set(chave, { timestamps, expiresAt: timestamps[timestamps.length - 1] + janelaMs });
      return { permitido: false, restantes: 0, resetEm: timestamps[0] + janelaMs };
    }

    timestamps.push(agora);
    this.store.set(chave, { timestamps, expiresAt: agora + janelaMs });
    return { permitido: true, restantes: limite - timestamps.length, resetEm: agora + janelaMs };
  }

  reiniciar(chave: string): void {
    this.store.delete(chave);
  }
}

declare global {
  var __rateLimiter: RateLimiter | undefined;
}

export const rateLimiter = global.__rateLimiter ?? new RateLimiter();

if (process.env.NODE_ENV !== "production") {
  global.__rateLimiter = rateLimiter;
}
