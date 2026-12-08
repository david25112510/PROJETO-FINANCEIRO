import { createHash } from "node:crypto";
import { prisma } from "./prisma";
import type { ResultadoRateLimit } from "./rateLimit";

export const distributedRateLimiter = {
  async tentar(chave: string, limite: number, janelaMs: number): Promise<ResultadoRateLimit> {
    const hash = createHash("sha256").update(chave).digest("hex");
    // Shared across instances; bounded key size, expired entries removed on access.
    await prisma.$executeRaw`DELETE FROM rate_limit_buckets WHERE "expiraEm" <= CURRENT_TIMESTAMP`;
    const rows = await prisma.$queryRaw<{ total: number; expiraEm: Date }[]>`
      INSERT INTO rate_limit_buckets (chave, total, "expiraEm")
      VALUES (${hash}, 1, CURRENT_TIMESTAMP + ${janelaMs} * INTERVAL '1 millisecond')
      ON CONFLICT (chave) DO UPDATE SET total = LEAST(rate_limit_buckets.total + 1, ${limite + 1})
      RETURNING total, "expiraEm"`;
    return { permitido: rows[0].total <= limite, restantes: Math.max(0, limite - rows[0].total), resetEm: rows[0].expiraEm.getTime() };
  },
};
