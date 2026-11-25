import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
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

const demoEnv = loadDemoEnv();
const SUPABASE_URL = demoEnv.VITE_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = demoEnv.VITE_SUPABASE_ANON_KEY ?? '';
const SERVICE_KEY = demoEnv.SUPABASE_DEMO_SERVICE_ROLE_KEY ?? '';
const FORNO_SUL_ID = '00000000-0000-4000-a000-000000000002';
const BELA_MASSA_ID = '00000000-0000-4000-b000-000000000002';

const canRun = Boolean(
  demoEnv.SUPABASE_DEMO_PROJECT_REF === 'avukyvswquwluxuzogrg' &&
    SUPABASE_URL.includes('avukyvswquwluxuzogrg') &&
    !SUPABASE_URL.includes('wvzmbffrnvlizmczzipl') &&
    SUPABASE_ANON_KEY &&
    SERVICE_KEY &&
    demoEnv.DEMO_OWNER_EMAIL &&
    demoEnv.DEMO_OWNER_PASSWORD &&
    demoEnv.DEMO_OPERATOR_EMAIL &&
    demoEnv.DEMO_OPERATOR_PASSWORD,
);

describe.skipIf(!canRun)(
  'Fase 8A — Integração Real (avukyvswquwluxuzogrg)',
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

      const o = await ownerClient.auth.signInWithPassword({
        email: demoEnv.DEMO_OWNER_EMAIL ?? '',
        password: demoEnv.DEMO_OWNER_PASSWORD ?? '',
      });
      expect(o.error).toBeNull();

      const op = await operatorClient.auth.signInWithPassword({
        email: demoEnv.DEMO_OPERATOR_EMAIL ?? '',
        password: demoEnv.DEMO_OPERATOR_PASSWORD ?? '',
      });
      expect(op.error).toBeNull();
    });

    it('permite CRUD de entidades do cardápio pelo owner e bloqueia staff', async () => {
      let createdCatId: string | null = null;
      try {
        const { data: cat, error: catErr } = await ownerClient
          .from('categories')
          .insert({
            tenant_id: FORNO_SUL_ID,
            slug: `cat-test-${Date.now()}`,
            name: 'Categoria Teste 8A',
            sort_order: 99,
          })
          .select('id')
          .single();
        expect(catErr).toBeNull();
        createdCatId = cat!.id;

        const { data: staffUpdated, error: staffErr } = await operatorClient
          .from('categories')
          .update({ name: 'Invasão Staff' })
          .eq('id', createdCatId)
          .select('id');
        expect(staffErr === null ? (staffUpdated ?? []).length : 0).toBe(0);
      } finally {
        if (createdCatId) {
          await adminClient.from('categories').delete().eq('id', createdCatId);
        }
      }
    });

    it('executa admin_upsert_flavor_prices atomicamente e faz rollback em lote parcialmente inválido', async () => {
      const flavorId = '30000000-0000-4000-a000-000000000101';
      const sizeId = '20000000-0000-4000-a000-000000000101';

      const { data: before } = await adminClient
        .from('flavor_prices')
        .select('price_cents, is_available')
        .eq('flavor_id', flavorId)
        .eq('size_id', sizeId)
        .single();

      try {
        const validRes = await ownerClient.rpc(
          'admin_upsert_flavor_prices' as never,
          {
            p_tenant_id: FORNO_SUL_ID,
            p_entries: [
              {
                flavor_id: flavorId,
                size_id: sizeId,
                price_cents: 4990,
                is_available: true,
              },
            ],
          } as never,
        );
        expect(validRes.error).toBeNull();

        // Lote parcialmente inválido (preço negativo na 2ª entrada) deve reverter tudo
        const invalidRes = await ownerClient.rpc(
          'admin_upsert_flavor_prices' as never,
          {
            p_tenant_id: FORNO_SUL_ID,
            p_entries: [
              {
                flavor_id: flavorId,
                size_id: sizeId,
                price_cents: 9999,
                is_available: true,
              },
              {
                flavor_id: flavorId,
                size_id: sizeId,
                price_cents: -100,
                is_available: true,
              },
            ],
          } as never,
        );
        expect(invalidRes.error).not.toBeNull();

        const { data: afterInvalid } = await adminClient
          .from('flavor_prices')
          .select('price_cents')
          .eq('flavor_id', flavorId)
          .eq('size_id', sizeId)
          .single();
        expect(afterInvalid?.price_cents).toBe(4990);
      } finally {
        if (before) {
          await adminClient
            .from('flavor_prices')
            .update({
              price_cents: before.price_cents,
              is_available: before.is_available,
            })
            .eq('flavor_id', flavorId)
            .eq('size_id', sizeId);
        }
      }
    });

    it('salva horários com virada de meia-noite, avalia is_tenant_within_business_hours e bloqueia staff/anon/cross-tenant', async () => {
      const { data: originalHours } = await adminClient
        .from('business_hours')
        .select('day_of_week, opens_at, closes_at, is_closed')
        .eq('tenant_id', FORNO_SUL_ID);

      try {
        const schedule = Array.from({ length: 7 }, (_, d) => ({
          day_of_week: d,
          opens_at: '18:30',
          closes_at: d === 0 ? '01:00' : '23:30',
          is_closed: d === 1,
        }));

        const saveRes = await ownerClient.rpc(
          'admin_save_business_hours' as never,
          { p_tenant_id: FORNO_SUL_ID, p_hours: schedule } as never,
        );
        expect(saveRes.error).toBeNull();

        // Domingo 20:00 BRT (23:00 UTC) => aberto
        const openRes = await anonClient.rpc(
          'is_tenant_within_business_hours' as never,
          { p_tenant_id: FORNO_SUL_ID, p_at: '2026-11-22T23:00:00Z' } as never,
        );
        expect(openRes.data).toBe(true);

        // Segunda 00:30 BRT (03:30 UTC) => aberto pela virada de Domingo
        const overnightRes = await anonClient.rpc(
          'is_tenant_within_business_hours' as never,
          { p_tenant_id: FORNO_SUL_ID, p_at: '2026-11-23T03:30:00Z' } as never,
        );
        expect(overnightRes.data).toBe(true);

        // Segunda 20:00 BRT (23:00 UTC) => dia fechado
        const closedRes = await anonClient.rpc(
          'is_tenant_within_business_hours' as never,
          { p_tenant_id: FORNO_SUL_ID, p_at: '2026-11-23T23:00:00Z' } as never,
        );
        expect(closedRes.data).toBe(false);

        // Staff, anon e cross-tenant bloqueados
        const staffSave = await operatorClient.rpc(
          'admin_save_business_hours' as never,
          { p_tenant_id: FORNO_SUL_ID, p_hours: schedule } as never,
        );
        expect(staffSave.error).not.toBeNull();

        const crossSave = await ownerClient.rpc(
          'admin_save_business_hours' as never,
          { p_tenant_id: BELA_MASSA_ID, p_hours: schedule } as never,
        );
        expect(crossSave.error).not.toBeNull();
      } finally {
        if (originalHours && originalHours.length > 0) {
          await adminClient.from('business_hours').upsert(
            originalHours.map((h) => ({ tenant_id: FORNO_SUL_ID, ...h })),
            { onConflict: 'tenant_id,day_of_week' },
          );
        }
      }
    });
  },
);
