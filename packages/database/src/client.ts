import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

/**
 * Cliente Prisma singleton (evita múltiplas conexões no hot-reload do Next.js).
 * Prisma 7 usa driver adapter (node-postgres).
 * A conexão é criada de forma preguiçosa: importar este módulo durante o build
 * não exige DATABASE_URL (útil para `next build` em Docker sem banco).
 */
const globalForPrisma = globalThis as unknown as { __g360Prisma?: PrismaClient };

export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) throw new Error("DATABASE_URL não definida.");
  const adapter = new PrismaPg({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
  });
  return new PrismaClient({ adapter });
}

function getClient(): PrismaClient {
  globalForPrisma.__g360Prisma ??= createPrismaClient();
  return globalForPrisma.__g360Prisma;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, _receiver) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
