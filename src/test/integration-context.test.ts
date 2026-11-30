// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createIntegrationContext } from './integration/helpers';

const fake = vi.hoisted(() => ({
  demoted: [] as string[],
  banned: [] as string[],
  passwords: [] as string[],
  tenantDeleteThrows: false,
  deleteUserFails: false,
  users: 0,
}));

// Nenhuma chamada sai da máquina: ambiente e cliente são falsos.
vi.mock('node:fs', () => ({
  default: {
    existsSync: () => true,
    readFileSync: () =>
      [
        'VITE_SUPABASE_URL=https://wvzmbffrnvlizmczzipl.supabase.co',
        'VITE_SUPABASE_ANON_KEY=anon',
        'SUPABASE_SERVICE_ROLE_KEY=service',
      ].join('\n'),
  },
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({
      insert: () => Promise.resolve({ error: null }),
      upsert: () => Promise.resolve({ error: null }),
      update: () => ({
        eq: (_column: string, id: string) => {
          fake.demoted.push(id);
          return Promise.resolve({ error: null });
        },
      }),
      delete: () => ({
        eq: () =>
          fake.tenantDeleteThrows
            ? Promise.reject(new Error('rede'))
            : Promise.resolve({ error: null }),
      }),
    }),
    auth: {
      signInWithPassword: () => Promise.resolve({ error: null }),
      admin: {
        createUser: ({ password }: { password: string }) => {
          fake.passwords.push(password);
          fake.users += 1;
          return Promise.resolve({
            data: { user: { id: `u-${fake.users}` } },
            error: null,
          });
        },
        deleteUser: () =>
          Promise.resolve({
            error: fake.deleteUserFails ? { message: 'auditoria' } : null,
          }),
        updateUserById: (id: string) => {
          fake.banned.push(id);
          return Promise.resolve({ error: null });
        },
      },
    },
  }),
}));

beforeEach(() => {
  Object.assign(fake, {
    demoted: [],
    banned: [],
    passwords: [],
    tenantDeleteThrows: false,
    deleteUserFails: false,
    users: 0,
  });
});

describe('contexto dos testes remotos', () => {
  it('gera senhas aleatórias, sem derivar do e-mail ou do relógio', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(0);
    const ctx = createIntegrationContext();
    await ctx.createUser('a', { email: 'mesmo@exemplo.local' });
    await ctx.createUser('a', { email: 'mesmo@exemplo.local' });
    expect(new Set(fake.passwords).size).toBe(2);
    vi.restoreAllMocks();
  });

  it('com falha no meio da limpeza, ainda rebaixa e bloqueia as contas', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ctx = createIntegrationContext();
    await ctx.createUser('promovido');
    await ctx.createUser('comum');
    await ctx.promoteSuperAdmin('u-1');
    ctx.trackTenant('t-1');
    fake.tenantDeleteThrows = true;
    fake.deleteUserFails = true;

    await expect(ctx.cleanup()).rejects.toThrow('Tenant t-1');

    // O usuário comum também: um teste de escalada pode tê-lo promovido.
    expect(fake.demoted).toEqual(['u-1', 'u-2']);
    expect(fake.banned).toEqual(['u-1', 'u-2']);
    vi.restoreAllMocks();
  });
});
