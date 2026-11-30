import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import {
  applyMigrations,
  createBareDatabase,
  DEMO_SEED_VERSION,
  TEMPLATE_DB,
} from './harness';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

/** Sobe um Postgres descartável e monta o banco-modelo com o caminho de produção. */
export default async function setup() {
  const databaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deliveryos-db-'));
  const port = await freePort();
  const postgres = new EmbeddedPostgres({
    databaseDir,
    port,
    user: 'postgres',
    password: 'postgres',
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
  });

  const stop = async () => {
    await postgres.stop();
    fs.rmSync(databaseDir, { recursive: true, force: true });
  };

  await postgres.initialise();
  await postgres.start();
  try {
    process.env.DB_TEST_BASE_URL = `postgres://postgres:postgres@127.0.0.1:${port}`;
    await createBareDatabase(TEMPLATE_DB);
    await applyMigrations(TEMPLATE_DB, { skip: [DEMO_SEED_VERSION] });
  } catch (error) {
    await stop();
    throw error;
  }

  return stop;
}
