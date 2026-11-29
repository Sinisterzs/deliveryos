import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyMigrations,
  createBareDatabase,
  DEMO_SEED_VERSION,
  rpc,
  TestDb,
  type Actor,
} from './harness';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

describe('Onboarding antes da 0019 (reprodução da regressão)', () => {
  it('com migrations até a 0018 o onboarding devolve invite_token nulo', async () => {
    await createBareDatabase('r_until_0018');
    const db = TestDb.open('r_until_0018');
    try {
      await applyMigrations(db.name, {
        skip: [DEMO_SEED_VERSION],
        upTo: '202611250018',
      });
      const superadmin = await db.createSuperadmin();
      const result = await db.onboardTenant(superadmin, {
        owner_email: 'dono@exemplo.local',
      });
      expect(result.invite_token).toBeNull();
    } finally {
      await db.close();
    }
  });
});

describe('Onboarding, convites e equipe', () => {
  let db: TestDb;
  let superadmin: Actor;

  beforeAll(async () => {
    db = await TestDb.create();
    superadmin = await db.createSuperadmin();
  });

  afterAll(async () => {
    await db.close();
  });

  it('onboarding devolve link utilizável, grava só o hash e o proprietário aceita', async () => {
    const email = 'Nova.Dona@Exemplo.local';
    const created = await db.onboardTenant(superadmin, { owner_email: email });
    const token = created.invite_token!;
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const [invite] = await db.sql(
      'SELECT invite_token, invite_token_hash, role, email FROM public.tenant_invites WHERE tenant_id = $1',
      [created.tenant_id],
    );
    expect(invite).toEqual({
      invite_token: null,
      invite_token_hash: sha256(token),
      role: 'owner',
      email: email.toLowerCase(),
    });

    const [leaks] = await db.sql(
      `SELECT count(*)::int AS total FROM (
         SELECT metadata::text AS m FROM public.audit_logs
         UNION ALL SELECT metadata::text FROM public.billing_events
       ) x WHERE position($1 in m) > 0`,
      [token],
    );
    expect(leaks).toEqual({ total: 0 });

    const preview = await db.as(null, rpc('get_invite_preview', { p_invite_token: token }));
    expect(preview).toMatchObject({ valid: true, role: 'owner' });

    const owner = await db.createUser({ email: email.toLowerCase() });
    const accepted = await db.as(owner, rpc('accept_tenant_invite', { p_invite_token: token }));
    expect(accepted).toMatchObject({ tenant_slug: created.slug, role: 'owner' });
  });

  it('onboarding exige SuperAdmin com MFA e não é executável por anon', async () => {
    await expect(
      db.onboardTenant({ ...superadmin, aal: 'aal1' }),
    ).rejects.toThrow('MFA_AAL2_REQUIRED');

    const outsider = await db.createUser({ aal: 'aal2' });
    await expect(db.onboardTenant(outsider)).rejects.toThrow('SUPERADMIN_REQUIRED');

    await expect(
      db.as(null, rpc('superadmin_onboard_tenant', { p_payload: {} })),
    ).rejects.toThrow(/permission denied/);
  });

  it('respeita a hierarquia, isola tenants e bloqueia SuperAdmin sem MFA', async () => {
    const tenantA = await db.onboardTenant(superadmin);
    const tenantB = await db.onboardTenant(superadmin);
    const owner = await db.addMember(tenantA.tenant_id, 'owner');
    const manager = await db.addMember(tenantA.tenant_id, 'manager');
    const staff = await db.addMember(tenantA.tenant_id, 'staff');
    const outsider = await db.createUser();

    const invite = (role: string, email = `${role}-novo@exemplo.local`) =>
      rpc('admin_create_tenant_invite', {
        p_tenant_id: tenantA.tenant_id,
        p_email: email,
        p_role: role,
      });

    await expect(db.as(manager, invite('staff'))).resolves.toMatchObject({ role: 'staff' });
    await expect(db.as(manager, invite('owner'))).rejects.toThrow('PRIVILEGE_ESCALATION_DENIED');
    await expect(db.as(staff, invite('staff', 'x@exemplo.local'))).rejects.toThrow('UNAUTHORIZED');
    await expect(
      db.as({ ...superadmin, aal: 'aal1' }, invite('staff', 'y@exemplo.local')),
    ).rejects.toThrow('MFA_AAL2_REQUIRED');
    await expect(
      db.as(owner, rpc('admin_list_team_members', { p_tenant_id: tenantB.tenant_id })),
    ).rejects.toThrow('UNAUTHORIZED');
    await expect(
      db.as(outsider, rpc('admin_list_team_members', { p_tenant_id: tenantA.tenant_id })),
    ).rejects.toThrow('UNAUTHORIZED');
    await expect(
      db.as(manager, (s) =>
        s.query(
          'INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES ($1, $2, $3)',
          [tenantA.tenant_id, outsider.id, 'owner'],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('exige e-mail confirmado e correspondente para aceitar', async () => {
    const created = await db.onboardTenant(superadmin, {
      owner_email: 'pendente@exemplo.local',
    });
    const accept = rpc('accept_tenant_invite', { p_invite_token: created.invite_token });

    const outsider = await db.createUser();
    await expect(db.as(outsider, accept)).rejects.toThrow('INVITE_EMAIL_MISMATCH');

    const unconfirmed = await db.createUser({
      email: 'pendente@exemplo.local',
      confirmed: false,
    });
    await expect(db.as(unconfirmed, accept)).rejects.toThrow('EMAIL_NOT_CONFIRMED');
    // Sem sessão (signUp aguardando confirmação) a RPC é negada.
    await expect(db.as(null, accept)).rejects.toThrow(/permission denied/);
  });

  it('protege o último proprietário e revoga o acesso imediatamente', async () => {
    const tenant = await db.onboardTenant(superadmin);
    const owner = await db.addMember(tenant.tenant_id, 'owner');
    const staff = await db.addMember(tenant.tenant_id, 'staff');
    const deactivate = (userId: string) =>
      rpc('admin_update_team_member', {
        p_tenant_id: tenant.tenant_id,
        p_user_id: userId,
        p_action: 'deactivate',
      });

    await expect(db.as(owner, deactivate(owner.id))).rejects.toThrow('LAST_OWNER_PROTECTED');
    await db.as(owner, deactivate(staff.id));
    await expect(
      db.as(staff, rpc('admin_list_team_members', { p_tenant_id: tenant.tenant_id })),
    ).rejects.toThrow('UNAUTHORIZED');
  });
});
