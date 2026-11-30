import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../types/database';
import { buildTenantFixture, type TenantFixture } from '../fixtures/disposable-tenant';

/** Somente projetos não produtivos conhecidos podem receber estes testes. */
const TARGETS = {
  dev: {
    ref: 'wvzmbffrnvlizmczzipl',
    files: ['.env.local', '.env.test.local'],
    serviceKey: 'SUPABASE_SERVICE_ROLE_KEY',
  },
  demo: {
    ref: 'avukyvswquwluxuzogrg',
    files: ['.env.demo.local'],
    serviceKey: 'SUPABASE_DEMO_SERVICE_ROLE_KEY',
  },
} as const;

export type Client = SupabaseClient<Database>;
type Role = 'owner' | 'manager' | 'staff';

function readEnv(files: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const file of files) {
    const fullPath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(fullPath)) continue;
    for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(line);
      if (match) out[match[1]!] = match[2]!.trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return out;
}

export function totp(secret: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of secret.toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30)));
  const hmac = crypto.createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const code = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(code % 1_000_000).padStart(6, '0');
}

function check(error: { message: string } | null, step: string): void {
  if (error) throw new Error(`${step}: ${error.message}`);
}

/**
 * Cada suíte cria os próprios estabelecimentos e usuários e apaga tudo no fim.
 * Usado pela integração e pelos E2E remotos.
 * Requer as migrations até a 0023 no projeto de destino.
 */
export function createIntegrationContext(target: keyof typeof TARGETS = 'dev') {
  const config = TARGETS[target];
  const env = readEnv(config.files);
  const url = env.VITE_SUPABASE_URL ?? '';
  const anonKey = env.VITE_SUPABASE_ANON_KEY ?? '';
  const serviceKey = env[config.serviceKey] ?? '';
  if (!url || !anonKey || !serviceKey) {
    throw new Error(`Variáveis do ambiente "${target}" ausentes em ${config.files.join(', ')}.`);
  }
  if (new URL(url).hostname !== `${config.ref}.supabase.co`) {
    throw new Error(`A URL de ${config.files[0]} não é o projeto "${target}" esperado.`);
  }

  const options = { auth: { autoRefreshToken: false, persistSession: false } };
  const client = (): Client => createClient<Database>(url, anonKey, options);
  const admin: Client = createClient<Database>(url, serviceKey, options);

  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const superadminIds: string[] = [];
  const planIds: string[] = [];
  const storagePaths: string[] = [];

  async function createTenant(
    fixtureOptions: { acceptingOrders?: boolean } = {},
  ): Promise<TenantFixture> {
    const fixture = buildTenantFixture(fixtureOptions);
    // Registrado antes de inserir para a limpeza alcançar uma criação parcial.
    tenantIds.push(fixture.tenantId);
    for (const [table, rows] of fixture.tables) {
      const { error } = await admin.from(table as 'tenants').insert(rows as never);
      check(error, `Fixture ${table}`);
    }
    return fixture;
  }

  async function createUser(
    label: string,
    userOptions: { email?: string } = {},
  ): Promise<{ id: string; email: string; password: string; client: Client }> {
    const email =
      userOptions.email ?? `it-${label}-${crypto.randomUUID().slice(0, 8)}@exemplo.local`;
    const password = `It!9${crypto.randomUUID()}`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    check(error, `Usuário ${label}`);
    const id = data.user!.id;
    userIds.push(id);
    const userClient = client();
    const signIn = await userClient.auth.signInWithPassword({ email, password });
    check(signIn.error, `Login ${label}`);
    return { id, email, password, client: userClient };
  }

  async function createMember(tenantId: string, role: Role) {
    const user = await createUser(role);
    const { error } = await admin
      .from('tenant_members')
      .insert({ tenant_id: tenantId, user_id: user.id, role, is_active: true });
    check(error, `Vínculo ${role}`);
    return user;
  }

  /** Promoção temporária; a limpeza rebaixa antes de tentar apagar o usuário. */
  async function promoteSuperAdmin(id: string) {
    superadminIds.push(id);
    const promoted = await admin
      .from('profiles')
      .upsert({ id, full_name: 'SuperAdmin Teste', is_superadmin: true });
    check(promoted.error, 'Promoção de SuperAdmin');
  }

  /** SuperAdmin temporário com uma sessão AAL1 e outra AAL2 (TOTP). */
  async function createSuperAdmin() {
    const user = await createUser('superadmin');
    await promoteSuperAdmin(user.id);

    const aal2 = client();
    const signIn = await aal2.auth.signInWithPassword({
      email: user.email,
      password: user.password,
    });
    check(signIn.error, 'Login SuperAdmin');
    const enroll = await aal2.auth.mfa.enroll({ factorType: 'totp' });
    check(enroll.error, 'MFA enroll');
    const verify = await aal2.auth.mfa.challengeAndVerify({
      factorId: enroll.data!.id,
      code: totp(enroll.data!.totp.secret),
    });
    check(verify.error, 'MFA verify');
    return { id: user.id, aal1: user.client, aal2 };
  }

  // shortcut: processo encerrado à força não executa a limpeza; conferir SuperAdmins
  // "SuperAdmin Teste" depois de interromper uma suíte remota.
  async function cleanup(): Promise<void> {
    const failures: string[] = [];
    // Cada passo é isolado: erro devolvido ou exceção não impede os seguintes.
    async function step(
      name: string,
      run: () => PromiseLike<{ error: { message: string } | null }>,
    ): Promise<boolean> {
      try {
        const { error } = await run();
        if (error) failures.push(`${name}: ${error.message}`);
        return !error;
      } catch (cause) {
        failures.push(`${name}: ${String(cause)}`);
        return false;
      }
    }

    // Primeiro retira o privilégio: vale mesmo que o usuário não possa ser apagado.
    // Inclui todos os usuários criados, caso um teste de escalada tenha tido sucesso.
    for (const id of new Set([...superadminIds, ...userIds])) {
      await step(`Rebaixar SuperAdmin ${id}`, () =>
        admin.from('profiles').update({ is_superadmin: false }).eq('id', id),
      );
    }
    if (storagePaths.length > 0) {
      await step('Storage', () => admin.storage.from('tenant-assets').remove(storagePaths));
    }
    for (const id of tenantIds) {
      await step(`Tenant ${id}`, () => admin.from('tenants').delete().eq('id', id));
    }
    for (const id of planIds) {
      await step(`Plano ${id}`, () => admin.from('plans').delete().eq('id', id));
    }
    for (const id of userIds) {
      const deleted = await admin.auth.admin.deleteUser(id).then(
        ({ error }) => !error,
        () => false,
      );
      if (deleted) continue;
      // audit_logs é imutável e pode impedir a exclusão: o usuário fica bloqueado.
      const banned = await step(`Bloquear usuário ${id}`, () =>
        admin.auth.admin.updateUserById(id, {
          ban_duration: '876000h',
          password: `Revoked!9${crypto.randomUUID()}`,
        }),
      );
      if (banned) console.warn(`Usuário de teste não apagado, apenas bloqueado: ${id}`);
    }

    if (failures.length > 0) {
      throw new Error(`Limpeza incompleta:\n${failures.join('\n')}`);
    }
  }

  return {
    admin,
    client,
    createTenant,
    createUser,
    createMember,
    createSuperAdmin,
    promoteSuperAdmin,
    trackTenant: (id: string) => tenantIds.push(id),
    trackPlan: (id: string) => planIds.push(id),
    trackStorage: (...paths: string[]) => storagePaths.push(...paths),
    cleanup,
  };
}

export type IntegrationContext = ReturnType<typeof createIntegrationContext>;
