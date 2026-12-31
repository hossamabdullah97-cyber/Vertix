import { PrismaClient, Prisma } from '@prisma/client';
import { getTenantContext } from './tenant-context';
import { Mender, withIdleLimit } from './connection';
import { noting, READS } from './changes';
import { applyScope, type ScopeArgs } from './scope';

function createPrismaClient() {
  const url = withIdleLimit(process.env.DATABASE_URL);
  const base = new PrismaClient({
    ...(url ? { datasourceUrl: url } : {}),
    log: process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error'],
  });

  const mender = new Mender(() => base.$disconnect());
  type Raw = { args: unknown; query: (a: never) => Promise<unknown> };
  const inTransaction = (p: unknown) => !!(p as { __internalParams?: { transaction?: unknown } }).__internalParams?.transaction;
  /** Raw SQL: a question unless it is executed, and one that writes behind a question says so by what it is. */
  const raw = (reads: boolean) => (p: unknown) => {
    const { args, query } = p as Raw;
    const text = String((args as { sql?: string } | null)?.sql ?? (Array.isArray(args) ? args[0] : ''));
    return mender.run(() => query(args as never), { reads: reads && !/\b(insert|update|delete)\b/i.test(text), alone: !inTransaction(p) });
  };

  return base.$extends({
    query: {
      $queryRaw: raw(true) as never,
      $queryRawUnsafe: raw(true) as never,
      $executeRaw: raw(false) as never,
      $executeRawUnsafe: raw(false) as never,
      $allModels: {
        async $allOperations(rawParams) {
          // Explicit cast to avoid Prisma's complex type-inference collapse.
          const { model, operation, args, query } = rawParams as unknown as {
            model: string;
            operation: string;
            args: {
              where?: Record<string, unknown>;
              data?: unknown;
              create?: Record<string, unknown>;
            };
            query: (a: unknown) => Promise<unknown>;
          };
          const a = applyScope(model, operation, (args ?? {}) as ScopeArgs, getTenantContext());

          return noting(model, operation, () => mender.run(() => query(a), { reads: READS.test(operation), alone: !inTransaction(rawParams) }));
        },
      },
    },
    model: {
      $allModels: {
        async softDelete<T>(this: T, where: unknown) {
          const ctx = Prisma.getExtensionContext(this) as unknown as {
            update: (a: unknown) => Promise<unknown>;
          };
          return ctx.update({ where, data: { deletedAt: new Date() } });
        },
        async softDeleteMany<T>(this: T, where: unknown) {
          const ctx = Prisma.getExtensionContext(this) as unknown as {
            updateMany: (a: unknown) => Promise<unknown>;
          };
          return ctx.updateMany({ where, data: { deletedAt: new Date() } });
        },
      },
    },
  });
}

export type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

// Singleton — prevents creating multiple clients during dev hot-reload.
const globalForPrisma = globalThis as unknown as {
  prisma?: ExtendedPrismaClient;
};

export const prisma: ExtendedPrismaClient =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export {
  tenantStore,
  getTenantContext,
  runWithTenant,
  type TenantContext,
} from './tenant-context';
export { ADMIN_ORG, applyScope, TENANT_MODELS, SOFT_DELETE_MODELS } from './scope';
export { changedAt, noteChange, SEEN_MODELS } from './changes';
export { Prisma } from '@prisma/client';
export * from '@prisma/client';
