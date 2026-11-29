import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import type { TenantFixture } from '../fixtures/disposable-tenant';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'supabase/migrations');
const SHIM_PATH = path.resolve(process.cwd(), 'src/test/db/supabase-shim.sql');

/** Seed demonstrativo: depende do tenant criado por bootstrap_demo.sql. */
export const DEMO_SEED_VERSION = '202611250007';
export const TEMPLATE_DB = 'deliveryos_template';

function databaseUrl(database: string): string {
  const base = process.env.DB_TEST_BASE_URL;
  // Trava de isolamento: estes testes só podem falar com o Postgres local.
  if (!base || new URL(base).hostname !== '127.0.0.1') {
    throw new Error('DB_TEST_BASE_URL local ausente. Execute com "npm run test:db".');
  }
  return `${base}/${database}`;
}

async function withClient<T>(
  database: string,
  work: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({ connectionString: databaseUrl(database) });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export interface MigrationOptions {
  skip?: string[];
  /** Última versão aplicada (inclusive). */
  upTo?: string;
  /** SQL executado imediatamente antes da versão indicada. */
  before?: { version: string; sqlFile: string };
}

export async function applyMigrations(
  database: string,
  options: MigrationOptions = {},
): Promise<void> {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  await withClient(database, async (client) => {
    for (const file of files) {
      const version = file.split('_')[0] ?? '';
      if (options.upTo && version > options.upTo) break;
      if (options.skip?.includes(version)) continue;
      if (options.before?.version === version) {
        await client.query(fs.readFileSync(options.before.sqlFile, 'utf8'));
      }
      try {
        await client.query(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
      } catch (error) {
        throw new Error(`Falha na migration ${file}: ${(error as Error).message}`);
      }
    }
  });
}

/** Cria um banco vazio com o shim do Supabase, sem nenhuma migration. */
export async function createBareDatabase(database: string): Promise<void> {
  await withClient('postgres', (c) => c.query(`CREATE DATABASE ${database}`));
  await withClient(database, async (client) => {
    await client.query(fs.readFileSync(SHIM_PATH, 'utf8'));
    await client.query(
      `ALTER DATABASE ${database} SET search_path = "$user", public, extensions`,
    );
  });
}

export interface Actor {
  id: string;
  email: string;
  aal: 'aal1' | 'aal2';
}

export interface Session {
  query: <R extends pg.QueryResultRow = pg.QueryResultRow>(
    sql: string,
    params?: unknown[],
  ) => Promise<pg.QueryResult<R>>;
  pid: number;
  end: (outcome: 'COMMIT' | 'ROLLBACK') => Promise<void>;
}

export type Call = (session: Session) => Promise<unknown>;

/** Chamada de RPC com parâmetros nomeados, como o PostgREST faz. */
export function rpc<T = Record<string, unknown>>(
  fn: string,
  args: Record<string, unknown> = {},
) {
  const names = Object.keys(args);
  const list = names.map((name, i) => `${name} => $${i + 1}`).join(', ');
  return async (session: Session): Promise<T> => {
    const result = await session.query<{ result: T }>(
      `SELECT public.${fn}(${list}) AS result`,
      names.map((name) => args[name]),
    );
    return result.rows[0]?.result as T;
  };
}

export class TestDb {
  private constructor(
    readonly name: string,
    private readonly pool: pg.Pool,
  ) {}

  /** Banco isolado por arquivo de teste, clonado do template já migrado. */
  static async create(): Promise<TestDb> {
    const name = `t_${randomUUID().replace(/-/g, '')}`;
    await withClient('postgres', (c) =>
      c.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DB}`),
    );
    // CREATE DATABASE ... TEMPLATE não copia configurações de ALTER DATABASE.
    await withClient(name, (c) =>
      c.query(`ALTER DATABASE ${name} SET search_path = "$user", public, extensions`),
    );
    return TestDb.open(name);
  }

  static open(name: string): TestDb {
    return new TestDb(name, new pg.Pool({ connectionString: databaseUrl(name) }));
  }

  async close(): Promise<void> {
    await this.pool.end();
    await withClient('postgres', (c) =>
      c.query(`DROP DATABASE IF EXISTS ${this.name} WITH (FORCE)`),
    );
  }

  /** Consulta como superusuário (preparação e verificação de estado). */
  async sql<R extends pg.QueryResultRow = pg.QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<R[]> {
    return (await this.pool.query<R>(text, params)).rows;
  }

  /** Abre uma transação com o papel e as claims que o PostgREST aplicaria. */
  async session(actor: Actor | null): Promise<Session> {
    const client = new pg.Client({ connectionString: databaseUrl(this.name) });
    await client.connect();
    const role = actor ? 'authenticated' : 'anon';
    const claims = actor
      ? { sub: actor.id, email: actor.email, aal: actor.aal, role }
      : { role };
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '15s'");
    await client.query("SELECT set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims),
    ]);
    await client.query(`SET LOCAL ROLE ${role}`);
    const pid = (await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid'))
      .rows[0]!.pid;

    return {
      pid,
      query: (text, params) => client.query(text, params),
      end: async (outcome) => {
        try {
          await client.query(outcome);
        } finally {
          await client.end();
        }
      },
    };
  }

  /** Executa uma chamada em transação própria: COMMIT no sucesso, ROLLBACK no erro. */
  async as<T>(actor: Actor | null, call: (s: Session) => Promise<T>): Promise<T> {
    const session = await this.session(actor);
    try {
      const result = await call(session);
      await session.end('COMMIT');
      return result;
    } catch (error) {
      await session.end('ROLLBACK');
      throw error;
    }
  }

  private async waitUntilBlocked(pid: number, settled: () => boolean) {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const rows = await this.sql(
        "SELECT 1 FROM pg_stat_activity WHERE pid = $1 AND wait_event_type = 'Lock'",
        [pid],
      );
      if (rows.length > 0) return;
      if (settled()) {
        throw new Error('A segunda transação terminou sem esperar pela primeira.');
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('A segunda transação não ficou bloqueada a tempo.');
  }

  /**
   * Corrida determinística: a primeira transação executa e fica aberta, a segunda
   * precisa bloquear em um lock, e só então a primeira confirma.
   */
  async race(
    first: { actor: Actor | null; call: Call },
    second: { actor: Actor | null; call: Call },
  ): Promise<[unknown, PromiseSettledResult<unknown>]> {
    const a = await this.session(first.actor);
    const b = await this.session(second.actor);
    let aOpen = true;
    try {
      const firstResult = await first.call(a);

      let done = false;
      const pending: Promise<PromiseSettledResult<unknown>> = second
        .call(b)
        .then(
          (value): PromiseSettledResult<unknown> => ({ status: 'fulfilled', value }),
          (reason): PromiseSettledResult<unknown> => ({ status: 'rejected', reason }),
        )
        .finally(() => {
          done = true;
        });

      await this.waitUntilBlocked(b.pid, () => done);
      await a.end('COMMIT');
      aOpen = false;

      const secondResult = await pending;
      await b.end(secondResult.status === 'fulfilled' ? 'COMMIT' : 'ROLLBACK');
      return [firstResult, secondResult];
    } catch (error) {
      if (aOpen) await a.end('ROLLBACK');
      await b.end('ROLLBACK').catch(() => {});
      throw error;
    }
  }

  // Fixtures -------------------------------------------------------------

  async createUser(
    options: { confirmed?: boolean; email?: string; aal?: Actor['aal'] } = {},
  ): Promise<Actor> {
    const id = randomUUID();
    const email = options.email ?? `u-${id.slice(0, 8)}@exemplo.local`;
    await this.sql(
      `INSERT INTO auth.users (id, email, email_confirmed_at)
       VALUES ($1, $2, CASE WHEN $3::boolean THEN now() END)`,
      [id, email, options.confirmed ?? true],
    );
    return { id, email, aal: options.aal ?? 'aal1' };
  }

  /** Executa como a chave service_role do PostgREST (papel e claims). */
  async asService(
    work: (query: Session['query']) => Promise<unknown>,
  ): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true)`,
      );
      await client.query('SET LOCAL ROLE service_role');
      await work((text, params) => client.query(text, params));
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** Insere o estabelecimento descartável usado também na integração remota. */
  async seedFixture(fixture: TenantFixture): Promise<void> {
    await this.asService(async (query) => {
      for (const [table, rows] of fixture.tables) {
        for (const row of rows) {
          const columns = Object.keys(row);
          await query(
            `INSERT INTO public.${table} (${columns.join(', ')})
             VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
            Object.values(row),
          );
        }
      }
    });
  }

  async createSuperadmin(): Promise<Actor> {
    const actor = await this.createUser({ aal: 'aal2' });
    await this.asService((query) =>
      query('UPDATE public.profiles SET is_superadmin = true WHERE id = $1', [actor.id]),
    );
    return actor;
  }

  async onboardTenant(
    superadmin: Actor,
    payload: Record<string, unknown> = {},
  ): Promise<{ tenant_id: string; slug: string; invite_token: string | null }> {
    const slug = `loja-${randomUUID().slice(0, 8)}`;
    return this.as(
      superadmin,
      rpc<{ tenant_id: string; slug: string; invite_token: string | null }>(
        'superadmin_onboard_tenant',
        { p_payload: { name: 'Loja de Teste', slug, trial_days: 14, ...payload } },
      ),
    );
  }

  async addMember(
    tenantId: string,
    role: 'owner' | 'manager' | 'staff',
  ): Promise<Actor> {
    const actor = await this.createUser();
    await this.sql(
      'INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES ($1, $2, $3)',
      [tenantId, actor.id, role],
    );
    return actor;
  }

  async createOrder(tenantId: string): Promise<{ id: string; version: number }> {
    const rows = await this.sql<{ id: string; version: number }>(
      `INSERT INTO public.orders (
         tenant_id, order_number, idempotency_key, customer_name, customer_phone,
         fulfillment_type, payment_method, subtotal_cents, total_cents
       ) VALUES (
         $1, (SELECT count(*) + 1 FROM public.orders WHERE tenant_id = $1), $2,
         'Cliente Teste', '47999990000', 'pickup', 'cash', 5000, 5000
       ) RETURNING id, version`,
      [tenantId, randomUUID()],
    );
    return rows[0]!;
  }
}
