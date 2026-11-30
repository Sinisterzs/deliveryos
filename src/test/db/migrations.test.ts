import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyMigrations,
  createBareDatabase,
  DEMO_SEED_VERSION,
  TestDb,
} from './harness';

const BOOTSTRAP = path.resolve(process.cwd(), 'supabase/bootstrap_demo.sql');
const SEED = path.resolve(
  process.cwd(),
  'supabase/migrations/202611250007_seed_forno_sul_catalog.sql',
);

/** Tudo que é estrutura: colunas, restrições, índices, funções, RLS e privilégios. */
const SCHEMA_FINGERPRINT = `
  WITH ns AS (
    SELECT oid, nspname FROM pg_namespace
    WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema'
  ),
  items AS (
    SELECT concat_ws('|', 'schema', nspname) AS item FROM ns
    UNION ALL
    SELECT concat_ws('|', 'relation', n.nspname, c.relname, c.relkind::text,
           c.relrowsecurity, c.relforcerowsecurity, c.relacl::text, c.reloptions::text,
           CASE WHEN c.relkind IN ('v', 'm') THEN pg_get_viewdef(c.oid) END)
      FROM pg_class c JOIN ns n ON n.oid = c.relnamespace
    UNION ALL
    SELECT concat_ws('|', 'column', n.nspname, c.relname, a.attnum, a.attname,
           format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attacl::text,
           pg_get_expr(d.adbin, d.adrelid))
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN ns n ON n.oid = c.relnamespace
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attnum > 0 AND NOT a.attisdropped
    UNION ALL
    SELECT concat_ws('|', 'constraint', n.nspname, c.conrelid::regclass::text,
           c.conname, pg_get_constraintdef(c.oid))
      FROM pg_constraint c JOIN ns n ON n.oid = c.connamespace
    UNION ALL
    SELECT concat_ws('|', 'index', schemaname, indexname, indexdef)
      FROM pg_indexes WHERE schemaname IN (SELECT nspname FROM ns)
    UNION ALL
    SELECT concat_ws('|', 'function', p.oid::regprocedure::text, p.proacl::text,
           pg_get_functiondef(p.oid))
      FROM pg_proc p JOIN ns n ON n.oid = p.pronamespace WHERE p.prokind = 'f'
    UNION ALL
    SELECT concat_ws('|', 'trigger', pg_get_triggerdef(t.oid), t.tgenabled::text)
      FROM pg_trigger t WHERE NOT t.tgisinternal
    UNION ALL
    SELECT concat_ws('|', 'policy', schemaname, tablename, policyname, permissive,
           roles::text, cmd, qual, with_check)
      FROM pg_policies
    UNION ALL
    SELECT concat_ws('|', 'enum', t.typname, e.enumsortorder, e.enumlabel)
      FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    UNION ALL
    SELECT concat_ws('|', 'publication', pubname, schemaname, tablename)
      FROM pg_publication_tables
    UNION ALL
    SELECT concat_ws('|', 'default_acl', defaclnamespace::regnamespace::text,
           defaclobjtype::text, defaclacl::text)
      FROM pg_default_acl
    UNION ALL
    SELECT concat_ws('|', 'extension', extname) FROM pg_extension
  )
  SELECT item FROM items ORDER BY item`;

async function schemaOf(db: TestDb): Promise<string[]> {
  const rows = await db.sql<{ item: string }>(SCHEMA_FINGERPRINT);
  return rows.map((row) => row.item);
}

/** Linhas das tabelas de plataforma (sem tenant), que a produção também precisa ter. */
async function platformRows(db: TestDb) {
  return db.sql(
    `SELECT
       (SELECT count(*)::int FROM public.plans) AS plans,
       (SELECT count(*)::int FROM public.menu_templates) AS menu_templates,
       (SELECT count(*)::int FROM public.platform_settings) AS platform_settings,
       (SELECT count(*)::int FROM storage.buckets) AS buckets`,
  );
}

async function withBareDb(name: string, work: (db: TestDb) => Promise<void>) {
  await createBareDatabase(name);
  const db = TestDb.open(name);
  try {
    await work(db);
  } finally {
    await db.close();
  }
}

describe('Cadeia de migrations em banco limpo (dependência da 0007)', () => {
  it('aplicação direta falha na 0007 porque o tenant demonstrativo não existe', async () => {
    await withBareDb('m_direct', async (db) => {
      await expect(applyMigrations(db.name)).rejects.toThrow(
        /202611250007_seed_forno_sul_catalog\.sql.*foreign key/s,
      );
    });
  });

  it('produção: pulando a 0007, as demais aplicam sem nenhum dado demonstrativo', async () => {
    await withBareDb('m_production', async (db) => {
      await applyMigrations(db.name, { skip: [DEMO_SEED_VERSION] });
      const [counts] = await db.sql(
        `SELECT
           (SELECT count(*)::int FROM public.tenants) AS tenants,
           (SELECT count(*)::int FROM public.products) AS products,
           (SELECT count(*)::int FROM public.coupons) AS coupons`,
      );
      expect(counts).toEqual({ tenants: 0, products: 0, coupons: 0 });
    });
  });

  it('a 0007 contém somente INSERTs de dados', () => {
    const statements = fs
      .readFileSync(SEED, 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    expect(statements.length).toBeGreaterThan(0);
    expect(statements.filter((s) => !/^INSERT INTO public\.\w+/.test(s))).toEqual([]);
  });

  it('pular a 0007 não omite nenhuma alteração estrutural nem dado de plataforma', async () => {
    await withBareDb('m_with_seed', async (complete) => {
      await applyMigrations(complete.name, {
        before: { version: DEMO_SEED_VERSION, sqlFile: BOOTSTRAP },
      });
      await withBareDb('m_without_seed', async (production) => {
        await applyMigrations(production.name, { skip: [DEMO_SEED_VERSION] });

        const expected = await schemaOf(complete);
        // Garante que a comparação não está vazia.
        expect(expected.filter((i) => i.startsWith('policy|')).length).toBeGreaterThan(20);
        expect(await schemaOf(production)).toEqual(expected);
        expect(await platformRows(production)).toEqual(await platformRows(complete));
      });
    });
  });

  it('demonstração: bootstrap_demo.sql antes da 0007 aplica a cadeia completa', async () => {
    await withBareDb('m_demo', async (db) => {
      await applyMigrations(db.name, {
        before: { version: DEMO_SEED_VERSION, sqlFile: BOOTSTRAP },
      });
      const rows = await db.sql('SELECT slug, accepting_orders, is_demo FROM public.tenants');
      expect(rows).toEqual([
        { slug: 'forno-sul-demo', accepting_orders: false, is_demo: true },
      ]);
    });
  });
});
