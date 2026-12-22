import { defineConfig } from 'prisma/config';

// Prisma 7 does not load .env files; the shared root .env is used outside production.
if (process.env.NODE_ENV !== 'production') {
  for (const file of ['.env', '../../.env']) {
    try {
      process.loadEnvFile(file);
    } catch {
      // Optional file.
    }
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Migrations run as app_migrator, the schema owner. `prisma generate` needs no URL.
  datasource: { url: process.env.MIGRATION_DATABASE_URL ?? '' },
  // PostGIS creates spatial_ref_sys in public; Prisma Migrate must not try to drop it.
  experimental: { externalTables: true },
  tables: { external: ['public.spatial_ref_sys'] },
});
