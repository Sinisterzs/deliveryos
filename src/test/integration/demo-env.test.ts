import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/types/database';

function loadDemoEnv(): Record<string, string> {
  const fullPath = path.resolve(process.cwd(), '.env.demo.local');
  if (!fs.existsSync(fullPath)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    out[key] = value;
  }
  return out;
}

function base32Decode(encoded: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = encoded.replace(/=+$/, '').toUpperCase().replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotp(secretBase32: string, stepOffset = 0): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const code =
    ((((hmac[offset] ?? 0) & 0x7f) << 24) |
      (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
      (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
      ((hmac[offset + 3] ?? 0) & 0xff)) %
    1_000_000;
  return code.toString().padStart(6, '0');
}

const demoEnv = loadDemoEnv();
const DEMO_REF = demoEnv.SUPABASE_DEMO_PROJECT_REF ?? '';
const SUPABASE_URL = demoEnv.VITE_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = demoEnv.VITE_SUPABASE_ANON_KEY ?? '';
const SERVICE_KEY = demoEnv.SUPABASE_DEMO_SERVICE_ROLE_KEY ?? '';

const FORNO_SUL_ID = '00000000-0000-4000-a000-000000000002';
const BELA_MASSA_ID = '00000000-0000-4000-b000-000000000002';

const canRunDemoTests = Boolean(
  DEMO_REF === 'avukyvswquwluxuzogrg' &&
    SUPABASE_URL.includes('avukyvswquwluxuzogrg') &&
    !SUPABASE_URL.includes('wvzmbffrnvlizmczzipl') &&
    SUPABASE_ANON_KEY &&
    SERVICE_KEY &&
    demoEnv.DEMO_OWNER_EMAIL &&
    demoEnv.DEMO_OWNER_PASSWORD &&
    demoEnv.DEMO_OPERATOR_EMAIL &&
    demoEnv.DEMO_OPERATOR_PASSWORD,
);

describe.skipIf(!canRunDemoTests)(
  'DeliveryOS Demo Environment (avukyvswquwluxuzogrg) — Isolated Validation',
  () => {
    let adminClient: SupabaseClient<Database>;
    let anonClient: SupabaseClient<Database>;
    let ownerClient: SupabaseClient<Database>;
    let operatorClient: SupabaseClient<Database>;

    beforeAll(async () => {
      adminClient = createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      anonClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      ownerClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      operatorClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const ownerSignIn = await ownerClient.auth.signInWithPassword({
        email: demoEnv.DEMO_OWNER_EMAIL ?? '',
        password: demoEnv.DEMO_OWNER_PASSWORD ?? '',
      });
      expect(ownerSignIn.error).toBeNull();

      const operatorSignIn = await operatorClient.auth.signInWithPassword({
        email: demoEnv.DEMO_OPERATOR_EMAIL ?? '',
        password: demoEnv.DEMO_OPERATOR_PASSWORD ?? '',
      });
      expect(operatorSignIn.error).toBeNull();
    });

    afterAll(async () => {
      await adminClient
        .from('tenants')
        .update({ accepting_orders: false })
        .eq('id', FORNO_SUL_ID);
    });

    it('garante ausência da Campos Pizza e todos os tenants com is_demo=true e accepting_orders=false', async () => {
      const { data: tenants, error } = await adminClient
        .from('tenants')
        .select('slug, name, is_demo, accepting_orders');

      expect(error).toBeNull();
      expect(tenants?.length).toBe(2);
      for (const t of tenants ?? []) {
        expect(t.slug).not.toContain('campos-pizza');
        expect(t.name.toLowerCase()).not.toContain('campos pizza');
        expect(t.is_demo).toBe(true);
        expect(t.accepting_orders).toBe(false);
      }
    });

    it('valida RLS e isolamento multi-tenant entre forno-sul-demo e bela-massa-demo', async () => {
      const { data: pubTenants } = await anonClient
        .from('tenants')
        .select('slug')
        .eq('slug', 'forno-sul-demo');
      expect(pubTenants?.length).toBe(1);

      const { data: anonOrders } = await anonClient.from('orders').select('id');
      expect(anonOrders ?? []).toHaveLength(0);

      const { error: crossUpdateError, data: crossUpdated } = await ownerClient
        .from('tenants')
        .update({ name: 'Invasão' })
        .eq('id', BELA_MASSA_ID)
        .select('id');
      expect(crossUpdateError === null ? (crossUpdated ?? []).length : 0).toBe(0);

      const { error: staffCatalogError } = await operatorClient
        .from('products')
        .insert({
          tenant_id: FORNO_SUL_ID,
          category_id: '10000000-0000-4000-a000-000000000102',
          slug: 'tentativa-staff',
          kind: 'standard',
          name: 'Bloqueado',
          starting_price_cents: 1000,
        });
      expect(staffCatalogError).not.toBeNull();
    });

    it('valida isolamento de Storage por prefixo tenant_id e remove objeto de teste', async () => {
      const ownPath = `${FORNO_SUL_ID}/demo-isolation-test.png`;
      const otherPath = `${BELA_MASSA_ID}/demo-isolation-test.png`;
      const blob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
        type: 'image/png',
      });

      try {
        const ownUpload = await ownerClient.storage
          .from('tenant-assets')
          .upload(ownPath, blob, { upsert: true });
        expect(ownUpload.error).toBeNull();

        const otherUpload = await ownerClient.storage
          .from('tenant-assets')
          .upload(otherPath, blob, { upsert: true });
        expect(otherUpload.error).not.toBeNull();
      } finally {
        await adminClient.storage.from('tenant-assets').remove([ownPath]);
      }
    });

    it('exige MFA AAL2 no servidor para operações privilegiadas de SuperAdmin', async () => {
      const tempEmail = `mfa-test-${Date.now()}@exemplo.local`;
      const tempPassword = `TmpMfa#${Date.now()}!`;
      const created = await adminClient.auth.admin.createUser({
        email: tempEmail,
        password: tempPassword,
        email_confirm: true,
      });
      expect(created.error).toBeNull();
      const tempUserId = created.data.user!.id;

      try {
        await adminClient
          .from('profiles')
          .upsert({ id: tempUserId, full_name: 'Temp MFA', is_superadmin: true });

        const saClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const signIn = await saClient.auth.signInWithPassword({
          email: tempEmail,
          password: tempPassword,
        });
        expect(signIn.error).toBeNull();

        const aal1Rpc = await saClient.rpc('superadmin_set_tenant_status', {
          p_tenant_id: BELA_MASSA_ID,
          p_action: 'reactivate',
          p_reason: 'Demo MFA test',
        });
        expect(aal1Rpc.error).not.toBeNull();

        const enroll = await saClient.auth.mfa.enroll({ factorType: 'totp' });
        expect(enroll.error).toBeNull();
        const factorId = enroll.data!.id;
        const secret = enroll.data!.totp.secret;

        const code = generateTotp(secret);
        const verify = await saClient.auth.mfa.challengeAndVerify({
          factorId,
          code,
        });
        expect(verify.error).toBeNull();

        const aal2Rpc = await saClient.rpc('superadmin_set_tenant_status', {
          p_tenant_id: BELA_MASSA_ID,
          p_action: 'reactivate',
          p_reason: 'Demo MFA test',
        });
        expect(aal2Rpc.error).toBeNull();
      } finally {
        await adminClient.auth.admin.deleteUser(tempUserId);
      }
    });

    it('valida fluxo completo de pedido fictício e restaura accepting_orders=false mesmo em falha', async () => {
      let createdOrderId: string | null = null;
      try {
        await adminClient
          .from('tenants')
          .update({ accepting_orders: true, is_manually_open: true })
          .eq('id', FORNO_SUL_ID);

        const idempotencyKey = crypto.randomUUID();
        const { data: created, error: createError } = await anonClient.rpc(
          'create_order',
          {
            p_payload: {
              tenant_slug: 'forno-sul-demo',
              idempotency_key: idempotencyKey,
              fulfillment_type: 'delivery',
              customer_name: 'Cliente Teste Demo',
              customer_phone: '(00) 00000-0000',
              delivery_zone_id: '90000000-0000-4000-a000-000000000101',
              delivery_street: 'Rua Fictícia',
              delivery_number: '10',
              payment_method: 'pix_on_delivery',
              coupon_code: 'DEMO10',
              items: [
                {
                  kind: 'pizza',
                  size_id: '20000000-0000-4000-a000-000000000102',
                  flavor_ids: [
                    '30000000-0000-4000-a000-000000000101',
                    '30000000-0000-4000-a000-000000000102',
                  ],
                  crust_id: '70000000-0000-4000-a000-000000000102',
                  extra_ids: ['80000000-0000-4000-a000-000000000101'],
                  quantity: 1,
                  client_unit_price_cents: 1,
                },
              ],
            },
          },
        );

        expect(createError).toBeNull();
        const result = created as {
          order_id: string;
          tracking_token: string;
          total_cents: number;
        };
        createdOrderId = result.order_id;
        expect(result.total_cents).toBeGreaterThan(5000);

        const { data: tracked, error: trackError } = await anonClient.rpc(
          'get_order_by_token',
          { p_slug: 'forno-sul-demo', p_token: result.tracking_token },
        );
        expect(trackError).toBeNull();
        expect(tracked).toBeTruthy();

        const { error: statusError } = await ownerClient.rpc(
          'transition_order_status',
          {
            p_order_id: createdOrderId,
            p_to_status: 'confirmed',
            p_expected_version: 1,
          },
        );
        expect(statusError).toBeNull();

        const { error: payError } = await ownerClient.rpc(
          'confirm_order_payment',
          { p_order_id: createdOrderId },
        );
        expect(payError).toBeNull();
      } finally {
        if (createdOrderId) {
          await adminClient.from('orders').delete().eq('id', createdOrderId);
        }
        await adminClient
          .from('tenants')
          .update({ accepting_orders: false })
          .eq('id', FORNO_SUL_ID);
      }
    });
  },
);
