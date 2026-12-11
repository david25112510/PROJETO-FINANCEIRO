import "dotenv/config";
import { defineConfig } from "prisma/config";

// Client generation runs during installation and does not need a database.
// Database commands still require a real URL; Prisma validates it on use.
const databaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL || undefined;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Em produção, DIRECT_URL mantém as migrações fora do pool de conexões.
    // No desenvolvimento local, DATABASE_URL continua sendo suficiente.
    url: databaseUrl,
  },
});
