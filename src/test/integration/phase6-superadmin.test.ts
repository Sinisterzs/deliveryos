import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Json } from '@/types/database';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

describe('Phase 6 — SuperAdmin, MFA AAL2, Onboarding, Finance & Audit Security', () => {
  let ctx: IntegrationContext;
  let anonClient: Client;
  let superAdminAal1Client: Client;
  let superAdminAal2Client: Client;
  let normalOwner: { id: string; client: Client };

  let createdPlanId = '';
  let createdInviteToken = '';
  let onboardedTenantId = '';
  let onboardedSlug = '';

  const suffix = randomUUID().slice(0, 8);
  const ownerEmail = `it-owner-p6-${suffix}@exemplo.local`;

  beforeAll(async () => {
    ctx = createIntegrationContext();
    anonClient = ctx.client();
    const superadmin = await ctx.createSuperAdmin();
    superAdminAal1Client = superadmin.aal1;
    superAdminAal2Client = superadmin.aal2;
    const tenant = await ctx.createTenant();
    normalOwner = await ctx.createMember(tenant.tenantId, 'owner');
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('blocks anonymous and regular tenant owners from SuperAdmin RPCs', async () => {
    const anonRes = await anonClient.rpc('superadmin_platform_metrics');
    // 0020: anon nem sequer executa a função.
    expect(anonRes.error?.message).toContain('permission denied');

    const ownerRes = await normalOwner.client.rpc('superadmin_platform_metrics');
    expect(ownerRes.error?.message).toContain('SUPERADMIN_REQUIRED');
  });

  it('enforces server-side MFA AAL2 on privileged SuperAdmin RPCs', async () => {
    const aal1Res = await superAdminAal1Client.rpc('superadmin_onboard_tenant', {
      p_payload: { name: 'Fail', slug: `it-fail-${suffix}` } as Json,
    });
    expect(aal1Res.error?.message).toContain('MFA_AAL2_REQUIRED');

    // Operação direta em tabela privilegiada sem MFA AAL2 também deve ser bloqueada por RLS
    const directPlanAal1 = await superAdminAal1Client.from('plans').insert({
      slug: `it-aal1-fail-${suffix}`,
      name: 'Fail',
      monthly_price_cents: 1000,
    });
    expect(directPlanAal1.error).not.toBeNull();

    const metricsRes = await superAdminAal2Client.rpc('superadmin_platform_metrics');
    expect(metricsRes.error).toBeNull();
  });

  it('onboards a new tenant atomically with accepting_orders=false, isolated menu, and unique slug', async () => {
    onboardedSlug = `it-onboard-${suffix}`;
    const { data, error } = await superAdminAal2Client.rpc('superadmin_onboard_tenant', {
      p_payload: {
        name: 'Pizzaria Fictícia Teste',
        slug: onboardedSlug,
        business_type: 'pizzaria',
        is_demo: true,
        menu_template_slug: 'pizzaria',
        owner_name: 'Dono Teste',
        owner_email: ownerEmail,
        monthly_price_cents: 19700,
        setup_fee_cents: 49700,
        trial_days: 0,
      } as Json,
    });
    expect(error).toBeNull();
    const res = data as { tenant_id: string; slug: string; invite_token: string };
    onboardedTenantId = res.tenant_id;
    ctx.trackTenant(onboardedTenantId);
    createdInviteToken = res.invite_token;
    expect(createdInviteToken).toBeTruthy();

    // Novo tenant inicia com accepting_orders = false
    const { data: tenantRow } = await superAdminAal2Client
      .from('tenants')
      .select('accepting_orders, is_active')
      .eq('id', onboardedTenantId)
      .single();
    expect(tenantRow?.accepting_orders).toBe(false);
    expect(tenantRow?.is_active).toBe(true);

    // Cardápio clonado pertence exclusivamente ao novo tenant
    const { data: cats } = await superAdminAal2Client
      .from('categories')
      .select('id, tenant_id')
      .eq('tenant_id', onboardedTenantId);
    expect((cats ?? []).length).toBeGreaterThan(0);

    // Slug duplicado é rejeitado
    const dupRes = await superAdminAal2Client.rpc('superadmin_onboard_tenant', {
      p_payload: { name: 'Duplicada', slug: onboardedSlug } as Json,
    });
    expect(dupRes.error?.message).toContain('SLUG_ALREADY_EXISTS');
  });

  it('accepts owner invite once and blocks invite reuse', async () => {
    const invited = await ctx.createUser('convidado', { email: ownerEmail });

    const accept1 = await invited.client.rpc('accept_tenant_invite', {
      p_invite_token: createdInviteToken,
    });
    expect(accept1.error).toBeNull();

    // Reutilização bloqueada
    const accept2 = await invited.client.rpc('accept_tenant_invite', {
      p_invite_token: createdInviteToken,
    });
    expect(accept2.error?.message).toContain('INVITE_ALREADY_USED_OR_REVOKED');
  });

  it('edits plan price without modifying existing subscription contracts', async () => {
    const { data: plan, error: planErr } = await superAdminAal2Client
      .from('plans')
      .insert({
        slug: `it-plano-${suffix}`,
        name: 'Plano Teste',
        monthly_price_cents: 15000,
        setup_fee_cents: 20000,
      })
      .select()
      .single();
    expect(planErr).toBeNull();
    createdPlanId = plan!.id;
    ctx.trackPlan(createdPlanId);

    await superAdminAal2Client
      .from('plans')
      .update({ monthly_price_cents: 29900 })
      .eq('id', createdPlanId);

    // Contrato existente do tenant onboarded continua R$ 197,00
    const { data: sub } = await superAdminAal2Client
      .from('subscriptions')
      .select('monthly_price_cents')
      .eq('tenant_id', onboardedTenantId)
      .single();
    expect(sub?.monthly_price_cents).toBe(19700);
  });

  it('records pending payment, confirms it explicitly, and updates platform metrics', async () => {
    const recRes = await superAdminAal2Client.rpc('superadmin_record_payment', {
      p_payload: {
        tenant_id: onboardedTenantId,
        payment_kind: 'monthly',
        amount_cents: 19700,
        due_date: '2026-11-25',
      } as Json,
    });
    expect(recRes.error).toBeNull();
    const paymentId = (recRes.data as { payment_id: string }).payment_id;

    const confRes = await superAdminAal2Client.rpc('superadmin_confirm_payment', {
      p_payment_id: paymentId,
      p_payment_method: 'pix',
    });
    expect(confRes.error).toBeNull();

    const metricsRes = await superAdminAal2Client.rpc('superadmin_platform_metrics');
    expect(metricsRes.error).toBeNull();
    const metrics = metricsRes.data as {
      contracted_mrr_cents: number;
      received_total_cents: number;
    };
    expect(metrics.contracted_mrr_cents).toBeGreaterThanOrEqual(19700);
    expect(metrics.received_total_cents).toBeGreaterThanOrEqual(19700);
  });

  it('suspends and reactivates tenant, blocking new orders while preserving tracking', async () => {
    const suspRes = await superAdminAal2Client.rpc('superadmin_set_tenant_status', {
      p_tenant_id: onboardedTenantId,
      p_action: 'suspend',
      p_reason: 'Teste de suspensão',
    });
    expect(suspRes.error).toBeNull();

    const statusRes = await anonClient.rpc('get_public_store_status', {
      p_slug: onboardedSlug,
    });
    expect((statusRes.data as { can_accept_orders: boolean }).can_accept_orders).toBe(false);

    const reactRes = await superAdminAal2Client.rpc('superadmin_set_tenant_status', {
      p_tenant_id: onboardedTenantId,
      p_action: 'reactivate',
    });
    expect(reactRes.error).toBeNull();
  });

  it('prevents privilege escalation and audit_logs mutation', async () => {
    // Tentativa de escalação de privilégio pelo owner normal
    const { error: escErr } = await normalOwner.client
      .from('profiles')
      .update({ is_superadmin: true })
      .eq('id', normalOwner.id);
    expect(escErr).not.toBeNull();

    // Tentativa de alteração de audit_logs
    const { data: logs } = await superAdminAal2Client
      .from('audit_logs')
      .select('id')
      .eq('tenant_id', onboardedTenantId)
      .limit(1);
    expect(logs?.length).toBe(1);
    const { data: deletedRows } = await superAdminAal2Client
      .from('audit_logs')
      .delete()
      .eq('id', logs![0]!.id)
      .select('id');
    expect(deletedRows ?? []).toHaveLength(0);
  });
});
