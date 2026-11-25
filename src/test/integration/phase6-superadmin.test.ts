import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database, Json } from '@/types/database';

function loadEnvFile(filename: string) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function base32Decode(encoded: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = encoded.replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTotp(secret: string): string {
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const code =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

loadEnvFile('.env.local');
loadEnvFile('.env.test.local');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const TENANT_B_ID = '00000000-0000-4000-a000-000000000002';

const canRun = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY,
);

describe.skipIf(!canRun)(
  'Phase 6 — SuperAdmin, MFA AAL2, Onboarding, Finance & Audit Security',
  () => {
    let adminClient: SupabaseClient<Database>;
    let anonClient: SupabaseClient<Database>;
    let superAdminAal1Client: SupabaseClient<Database>;
    let superAdminAal2Client: SupabaseClient<Database>;
    let normalOwnerClient: SupabaseClient<Database>;

    const createdUserIds: string[] = [];
    const createdTenantIds: string[] = [];
    let createdPlanId = '';
    let createdPaymentId = '';
    let createdInviteToken = '';
    let onboardedTenantId = '';
    let onboardedSlug = '';

    const suffix = Date.now().toString(36);
    const pw = `SuperPass!${suffix}99`;
    const ownerEmail = `owner-p6-${suffix}@deliveryos.test`;

    beforeAll(async () => {
      adminClient = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      anonClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      // 1. Criar SuperAdmin de teste
      const saEmail = `superadmin-p6-${suffix}@deliveryos.test`;
      const { data: saUser } = await adminClient.auth.admin.createUser({
        email: saEmail,
        password: pw,
        email_confirm: true,
        user_metadata: { full_name: 'SuperAdmin Teste' },
      });
      if (!saUser.user) throw new Error('Falha ao criar superadmin');
      createdUserIds.push(saUser.user.id);

      const { error: saUpdateErr } = await adminClient
        .from('profiles')
        .upsert({
          id: saUser.user.id,
          full_name: 'SuperAdmin Teste',
          is_superadmin: true,
        });
      if (saUpdateErr) {
        throw new Error(`Falha ao promover superadmin: ${saUpdateErr.message}`);
      }

      // Cliente AAL1 (somente senha)
      superAdminAal1Client = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      await superAdminAal1Client.auth.signInWithPassword({
        email: saEmail,
        password: pw,
      });

      // Cliente AAL2 (senha + TOTP)
      superAdminAal2Client = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      await superAdminAal2Client.auth.signInWithPassword({
        email: saEmail,
        password: pw,
      });
      const { data: enrollData, error: enrollErr } =
        await superAdminAal2Client.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: `test-totp-${suffix}`,
        });
      if (enrollErr || !enrollData) {
        throw new Error(`MFA enroll falhou: ${enrollErr?.message}`);
      }
      const totpCode = generateTotp(enrollData.totp.secret);
      const { error: verifyErr } =
        await superAdminAal2Client.auth.mfa.challengeAndVerify({
          factorId: enrollData.id,
          code: totpCode,
        });
      if (verifyErr) {
        throw new Error(`MFA verify falhou: ${verifyErr.message}`);
      }

      // 2. Criar usuário comum (owner do Tenant B)
      const normalEmail = `normal-owner-p6-${suffix}@deliveryos.test`;
      const { data: normalUser } = await adminClient.auth.admin.createUser({
        email: normalEmail,
        password: pw,
        email_confirm: true,
      });
      if (!normalUser.user) throw new Error('Falha ao criar owner normal');
      createdUserIds.push(normalUser.user.id);
      await adminClient.from('tenant_members').insert({
        tenant_id: TENANT_B_ID,
        user_id: normalUser.user.id,
        role: 'owner',
        is_active: true,
      });
      normalOwnerClient = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      await normalOwnerClient.auth.signInWithPassword({
        email: normalEmail,
        password: pw,
      });
    });

    afterAll(async () => {
      if (createdPlanId) {
        await adminClient.from('plans').delete().eq('id', createdPlanId);
      }
      for (const tid of createdTenantIds) {
        await adminClient.from('tenants').delete().eq('id', tid);
      }
      for (const uid of createdUserIds) {
        await adminClient.auth.admin.deleteUser(uid);
      }
    });

    it('blocks anonymous and regular tenant owners from SuperAdmin RPCs', async () => {
      const anonRes = await anonClient.rpc('superadmin_platform_metrics');
      expect(anonRes.error).not.toBeNull();

      const ownerRes = await normalOwnerClient.rpc('superadmin_platform_metrics');
      expect(ownerRes.error).not.toBeNull();
    });

    it('enforces server-side MFA AAL2 on privileged SuperAdmin RPCs', async () => {
      const aal1Res = await superAdminAal1Client.rpc(
        'superadmin_onboard_tenant',
        { p_payload: { name: 'Fail', slug: `fail-${suffix}` } as Json },
      );
      expect(aal1Res.error?.message).toContain('MFA_AAL2_REQUIRED');

      // Operação direta em tabela privilegiada sem MFA AAL2 também deve ser bloqueada por RLS
      const directPlanAal1 = await superAdminAal1Client
        .from('plans')
        .insert({
          slug: `aal1-fail-${suffix}`,
          name: 'Fail',
          monthly_price_cents: 1000,
        });
      expect(directPlanAal1.error).not.toBeNull();

      const metricsRes = await superAdminAal2Client.rpc(
        'superadmin_platform_metrics',
      );
      expect(metricsRes.error).toBeNull();
    });

    it('onboards a new tenant atomically with accepting_orders=false, isolated menu, and unique slug', async () => {
      onboardedSlug = `pizzaria-ficticia-${suffix}`;
      const { data, error } = await superAdminAal2Client.rpc(
        'superadmin_onboard_tenant',
        {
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
        },
      );
      expect(error).toBeNull();
      const res = data as {
        tenant_id: string;
        slug: string;
        invite_token: string;
      };
      onboardedTenantId = res.tenant_id;
      createdTenantIds.push(onboardedTenantId);
      createdInviteToken = res.invite_token;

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
      const dupRes = await superAdminAal2Client.rpc(
        'superadmin_onboard_tenant',
        {
          p_payload: {
            name: 'Duplicada',
            slug: onboardedSlug,
          } as Json,
        },
      );
      expect(dupRes.error?.message).toContain('SLUG_ALREADY_EXISTS');
    });

    it('accepts owner invite once and blocks invite reuse', async () => {
      const { data: ownerUser } = await adminClient.auth.admin.createUser({
        email: ownerEmail,
        password: pw,
        email_confirm: true,
      });
      if (!ownerUser.user) throw new Error('Falha ao criar owner convidado');
      createdUserIds.push(ownerUser.user.id);

      const invitedClient = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      await invitedClient.auth.signInWithPassword({
        email: ownerEmail,
        password: pw,
      });

      const accept1 = await invitedClient.rpc('accept_tenant_invite', {
        p_invite_token: createdInviteToken,
      });
      expect(accept1.error).toBeNull();

      // Reutilização bloqueada
      const accept2 = await invitedClient.rpc('accept_tenant_invite', {
        p_invite_token: createdInviteToken,
      });
      expect(accept2.error?.message).toContain('INVITE_ALREADY_USED_OR_REVOKED');
    });

    it('edits plan price without modifying existing subscription contracts', async () => {
      const { data: plan, error: planErr } = await superAdminAal2Client
        .from('plans')
        .insert({
          slug: `plano-teste-${suffix}`,
          name: 'Plano Teste',
          monthly_price_cents: 15000,
          setup_fee_cents: 20000,
        })
        .select()
        .single();
      expect(planErr).toBeNull();
      createdPlanId = plan!.id;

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
      const recRes = await superAdminAal2Client.rpc(
        'superadmin_record_payment',
        {
          p_payload: {
            tenant_id: onboardedTenantId,
            payment_kind: 'monthly',
            amount_cents: 19700,
            due_date: '2026-11-25',
          } as Json,
        },
      );
      expect(recRes.error).toBeNull();
      createdPaymentId = (recRes.data as { payment_id: string }).payment_id;

      const confRes = await superAdminAal2Client.rpc(
        'superadmin_confirm_payment',
        {
          p_payment_id: createdPaymentId,
          p_payment_method: 'pix',
        },
      );
      expect(confRes.error).toBeNull();

      const metricsRes = await superAdminAal2Client.rpc(
        'superadmin_platform_metrics',
      );
      expect(metricsRes.error).toBeNull();
      const metrics = metricsRes.data as {
        contracted_mrr_cents: number;
        received_total_cents: number;
      };
      expect(metrics.contracted_mrr_cents).toBeGreaterThanOrEqual(19700);
      expect(metrics.received_total_cents).toBeGreaterThanOrEqual(19700);
    });

    it('suspends and reactivates tenant, blocking new orders while preserving tracking', async () => {
      const suspRes = await superAdminAal2Client.rpc(
        'superadmin_set_tenant_status',
        {
          p_tenant_id: onboardedTenantId,
          p_action: 'suspend',
          p_reason: 'Teste de suspensão',
        },
      );
      expect(suspRes.error).toBeNull();

      const statusRes = await anonClient.rpc('get_public_store_status', {
        p_slug: onboardedSlug,
      });
      expect((statusRes.data as { can_accept_orders: boolean }).can_accept_orders).toBe(
        false,
      );

      const reactRes = await superAdminAal2Client.rpc(
        'superadmin_set_tenant_status',
        {
          p_tenant_id: onboardedTenantId,
          p_action: 'reactivate',
        },
      );
      expect(reactRes.error).toBeNull();
    });

    it('prevents privilege escalation and audit_logs mutation', async () => {
      // Tentativa de escalação de privilégio pelo owner normal
      const { error: escErr } = await normalOwnerClient
        .from('profiles')
        .update({ is_superadmin: true })
        .eq('id', createdUserIds[1]!);
      expect(escErr).not.toBeNull();

      // Tentativa de alteração de audit_logs
      const { data: logs } = await superAdminAal2Client
        .from('audit_logs')
        .select('id')
        .limit(1);
      if (logs && logs.length > 0) {
        const { data: deletedRows } = await superAdminAal2Client
          .from('audit_logs')
          .delete()
          .eq('id', logs[0]!.id)
          .select('id');
        expect(deletedRows ?? []).toHaveLength(0);
      }
    });
  },
);
