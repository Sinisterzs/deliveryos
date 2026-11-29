import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

describe('Phase 8B — Integração Real (Equipe, Convites, Último Owner, RLS e MFA)', () => {
  let ctx: IntegrationContext;
  let tenantId = '';
  let otherTenantId = '';
  let owner: { id: string; client: Client };
  let managerClient: Client;
  let staff: { id: string; client: Client };
  let outsiderClient: Client;
  let superAdminAal1Client: Client;

  beforeAll(async () => {
    ctx = createIntegrationContext();
    tenantId = (await ctx.createTenant()).tenantId;
    otherTenantId = (await ctx.createTenant()).tenantId;
    owner = await ctx.createMember(tenantId, 'owner');
    managerClient = (await ctx.createMember(tenantId, 'manager')).client;
    staff = await ctx.createMember(tenantId, 'staff');
    outsiderClient = (await ctx.createUser('outsider')).client;
    superAdminAal1Client = (await ctx.createSuperAdmin()).aal1;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('respeita hierarquia owner/manager/staff, bloqueia escalonamento e isola tenants', async () => {
    // Manager pode convidar staff
    const { data: mgrInv, error: mgrOkErr } = await managerClient.rpc(
      'admin_create_tenant_invite',
      { p_tenant_id: tenantId, p_email: 'mgr-ok@exemplo.local', p_role: 'staff' },
    );
    expect(mgrOkErr).toBeNull();
    await managerClient.rpc('admin_revoke_tenant_invite', {
      p_invite_id: (mgrInv as { id: string }).id,
    });

    // Manager NÃO pode convidar owner ou manager
    const { error: mgrErr } = await managerClient.rpc('admin_create_tenant_invite', {
      p_tenant_id: tenantId,
      p_email: 'escalado@exemplo.local',
      p_role: 'owner',
    });
    expect(mgrErr?.message).toContain('PRIVILEGE_ESCALATION_DENIED');

    // Staff NÃO pode criar convites
    const { error: stfErr } = await staff.client.rpc('admin_create_tenant_invite', {
      p_tenant_id: tenantId,
      p_email: 'stf-inv@exemplo.local',
      p_role: 'staff',
    });
    expect(stfErr?.message).toContain('UNAUTHORIZED');

    // Isolamento multi-tenant: owner NÃO acessa outro estabelecimento
    const { error: crossErr } = await owner.client.rpc('admin_list_team_members', {
      p_tenant_id: otherTenantId,
    });
    expect(crossErr?.message).toContain('UNAUTHORIZED');

    // Outsider bloqueado
    const { error: outErr } = await outsiderClient.rpc('admin_list_team_members', {
      p_tenant_id: tenantId,
    });
    expect(outErr?.message).toContain('UNAUTHORIZED');
  });

  it('armazena apenas hash, valida e-mail, bloqueia reuso/concorrência e não grava token em audit_logs', async () => {
    const invitee = await ctx.createUser('convidado');

    const { data: created, error: createErr } = await owner.client.rpc(
      'admin_create_tenant_invite',
      {
        p_tenant_id: tenantId,
        p_email: invitee.email,
        p_role: 'staff',
        p_expires_in_hours: 24,
      },
    );
    expect(createErr).toBeNull();
    const invObj = created as { id: string; invite_token: string };
    const token = invObj.invite_token;
    expect(token.length).toBeGreaterThanOrEqual(32);

    // Token em claro NÃO deve existir no banco nem em audit_logs
    const { data: dbInv } = await ctx.admin
      .from('tenant_invites')
      .select('invite_token, invite_token_hash')
      .eq('id', invObj.id)
      .single();
    expect(dbInv?.invite_token).toBeNull();
    expect(dbInv?.invite_token_hash).toHaveLength(64);

    const { data: logs } = await ctx.admin
      .from('audit_logs')
      .select('metadata')
      .eq('entity_id', invObj.id);
    expect(JSON.stringify(logs ?? [])).not.toContain(token);

    // E-mail errado não pode aceitar
    const { error: mismatchErr } = await outsiderClient.rpc('accept_tenant_invite', {
      p_invite_token: token,
    });
    expect(mismatchErr?.message).toContain('INVITE_EMAIL_MISMATCH');

    // Duas tentativas simultâneas de aceitar o mesmo convite: 1 sucesso, 1 erro
    const [r1, r2] = await Promise.all([
      invitee.client.rpc('accept_tenant_invite', { p_invite_token: token }),
      invitee.client.rpc('accept_tenant_invite', { p_invite_token: token }),
    ]);
    const errors = [r1.error, r2.error].filter(Boolean);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toContain('INVITE_ALREADY_USED_OR_REVOKED');
  });

  it('protege último proprietário em remoção simultânea e revoga acesso imediatamente com sessão ativa', async () => {
    const second = await ctx.createMember(tenantId, 'owner');

    // Cada owner desativa o outro: exatamente 1 pode suceder
    const deactivate = (client: Client, userId: string) =>
      client.rpc('admin_update_team_member', {
        p_tenant_id: tenantId,
        p_user_id: userId,
        p_action: 'deactivate',
      });
    const [d1, d2] = await Promise.all([
      deactivate(owner.client, second.id),
      deactivate(second.client, owner.id),
    ]);
    const errs = [d1.error, d2.error].filter(Boolean);
    expect(errs).toHaveLength(1);
    expect(errs[0]?.message).toMatch(/LAST_OWNER_PROTECTED|UNAUTHORIZED/);

    // Deixa o primeiro owner como o único ativo
    const setActive = (userId: string, is_active: boolean) =>
      ctx.admin
        .from('tenant_members')
        .update({ is_active })
        .eq('tenant_id', tenantId)
        .eq('user_id', userId);
    expect((await setActive(owner.id, true)).error).toBeNull();
    expect((await setActive(second.id, false)).error).toBeNull();

    const { error: lastOwnerErr } = await deactivate(owner.client, owner.id);
    expect(lastOwnerErr?.message).toContain('LAST_OWNER_PROTECTED');

    // Desativar staff com sessão ativa: próxima chamada falha imediatamente
    expect((await deactivate(owner.client, staff.id)).error).toBeNull();
    const { error: revokedErr } = await staff.client.rpc('admin_list_team_members', {
      p_tenant_id: tenantId,
    });
    expect(revokedErr?.message).toContain('UNAUTHORIZED');

    // Bypass direto via RLS bloqueado
    const { error: rlsErr } = await managerClient
      .from('tenant_members')
      .insert({ tenant_id: tenantId, user_id: second.id, role: 'owner' });
    expect(rlsErr).not.toBeNull();
  });

  it('bloqueia SuperAdmin AAL1 nas RPCs privilegiadas da Fase 8B', async () => {
    const { error } = await superAdminAal1Client.rpc('admin_create_tenant_invite', {
      p_tenant_id: tenantId,
      p_email: 'aal1-test@exemplo.local',
      p_role: 'staff',
    });
    // Sem MFA o privilégio não existe: vale como usuário sem vínculo (0023).
    expect(error?.message).toContain('UNAUTHORIZED');
  });
});
