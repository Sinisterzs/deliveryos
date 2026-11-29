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

const demoEnv = loadDemoEnv();
const SUPABASE_URL = demoEnv.VITE_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = demoEnv.VITE_SUPABASE_ANON_KEY ?? '';
const SERVICE_KEY = demoEnv.SUPABASE_DEMO_SERVICE_ROLE_KEY ?? '';
const FORNO_SUL_ID = '00000000-0000-4000-a000-000000000002';
const BELA_MASSA_ID = '00000000-0000-4000-b000-000000000002';

const canRunPhase8B = Boolean(
  process.env.RUN_PHASE8B_INTEGRATION === 'true' &&
    demoEnv.SUPABASE_DEMO_PROJECT_REF === 'avukyvswquwluxuzogrg' &&
    SUPABASE_URL.includes('avukyvswquwluxuzogrg') &&
    !SUPABASE_URL.includes('wvzmbffrnvlizmczzipl') &&
    SUPABASE_ANON_KEY &&
    SERVICE_KEY,
);

describe.skipIf(!canRunPhase8B)(
  'Phase 8B — Integração Real (Equipe, Convites, Último Owner, RLS e MFA)',
  () => {
    let adminClient: SupabaseClient<Database>;
    let ownerClient: SupabaseClient<Database>;
    let managerClient: SupabaseClient<Database>;
    let staffClient: SupabaseClient<Database>;
    let outsiderClient: SupabaseClient<Database>;
    let superAdminAal1Client: SupabaseClient<Database>;
    const createdUserIds: string[] = [];
    const createdInviteIds: string[] = [];

    beforeAll(async () => {
      adminClient = createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const suffix = Date.now().toString(36);
      const pw = `P8B!${suffix}99`;

      const makeMember = async (
        email: string,
        tenantId: string | null,
        role: 'owner' | 'manager' | 'staff' | null,
        emailConfirm = true,
      ) => {
        const { data } = await adminClient.auth.admin.createUser({
          email,
          password: pw,
          email_confirm: emailConfirm,
        });
        if (!data.user) throw new Error('Falha ao criar usuário de teste');
        createdUserIds.push(data.user.id);
        if (tenantId && role) {
          await adminClient.from('tenant_members').insert({
            tenant_id: tenantId,
            user_id: data.user.id,
            role,
            is_active: true,
          });
        }
        const client = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        if (emailConfirm) {
          await client.auth.signInWithPassword({ email, password: pw });
        }
        return { client, userId: data.user.id };
      };

      ownerClient = (
        await makeMember(
          `p8b-own-${suffix}@exemplo.local`,
          BELA_MASSA_ID,
          'owner',
        )
      ).client;
      managerClient = (
        await makeMember(
          `p8b-mgr-${suffix}@exemplo.local`,
          BELA_MASSA_ID,
          'manager',
        )
      ).client;
      staffClient = (
        await makeMember(
          `p8b-stf-${suffix}@exemplo.local`,
          BELA_MASSA_ID,
          'staff',
        )
      ).client;
      outsiderClient = (
        await makeMember(`p8b-out-${suffix}@exemplo.local`, null, null)
      ).client;

      superAdminAal1Client = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      if (
        demoEnv.DEMO_SUPERADMIN_EMAIL &&
        demoEnv.DEMO_SUPERADMIN_PASSWORD
      ) {
        await superAdminAal1Client.auth.signInWithPassword({
          email: demoEnv.DEMO_SUPERADMIN_EMAIL,
          password: demoEnv.DEMO_SUPERADMIN_PASSWORD,
        });
      }
    });

    afterAll(async () => {
      if (createdInviteIds.length > 0) {
        await adminClient
          .from('tenant_invites')
          .delete()
          .in('id', createdInviteIds);
      }
      if (createdUserIds.length > 0) {
        await adminClient
          .from('tenant_members')
          .delete()
          .in('user_id', createdUserIds);
        for (const id of createdUserIds) {
          await adminClient.auth.admin.updateUserById(id, {
            ban_duration: '876000h',
            password: `Revoked!${Date.now()}${Math.random()}`,
          });
        }
      }
    });

    it('respeita hierarquia owner/manager/staff, bloqueia escalonamento e isola tenants', async () => {
      // Manager pode convidar staff
      const { data: mgrInv, error: mgrOkErr } = await managerClient.rpc(
        'admin_create_tenant_invite',
        {
          p_tenant_id: BELA_MASSA_ID,
          p_email: `p8b-mgr-ok-${Date.now()}@exemplo.local`,
          p_role: 'staff',
        },
      );
      expect(mgrOkErr).toBeNull();
      const invId = (mgrInv as { id: string }).id;
      createdInviteIds.push(invId);
      await managerClient.rpc('admin_revoke_tenant_invite', {
        p_invite_id: invId,
      });

      // Manager NÃO pode convidar owner ou manager
      const { error: mgrErr } = await managerClient.rpc(
        'admin_create_tenant_invite',
        {
          p_tenant_id: BELA_MASSA_ID,
          p_email: 'escalado@exemplo.local',
          p_role: 'owner',
        },
      );
      expect(mgrErr?.message).toContain('PRIVILEGE_ESCALATION_DENIED');

      // Staff NÃO pode criar convites
      const { error: stfErr } = await staffClient.rpc(
        'admin_create_tenant_invite',
        {
          p_tenant_id: BELA_MASSA_ID,
          p_email: 'stf-inv@exemplo.local',
          p_role: 'staff',
        },
      );
      expect(stfErr?.message).toContain('UNAUTHORIZED');

      // Isolamento multi-tenant: owner de Bela Massa NÃO acessa Forno Sul
      const { error: crossErr } = await ownerClient.rpc(
        'admin_list_team_members',
        { p_tenant_id: FORNO_SUL_ID },
      );
      expect(crossErr?.message).toContain('UNAUTHORIZED');

      // Outsider bloqueado
      const { error: outErr } = await outsiderClient.rpc(
        'admin_list_team_members',
        { p_tenant_id: BELA_MASSA_ID },
      );
      expect(outErr?.message).toContain('UNAUTHORIZED');
    });

    it('armazena apenas hash, valida e-mail, bloqueia reuso/concorrência e não grava token em audit_logs', async () => {
      const inviteeEmail = `p8b-inv-${Date.now().toString(36)}@exemplo.local`;
      const pw = `P8BInv!${Date.now().toString(36)}99`;
      const { data: u } = await adminClient.auth.admin.createUser({
        email: inviteeEmail,
        password: pw,
        email_confirm: true,
      });
      createdUserIds.push(u.user!.id);

      const { data: created, error: createErr } = await ownerClient.rpc(
        'admin_create_tenant_invite',
        {
          p_tenant_id: BELA_MASSA_ID,
          p_email: inviteeEmail,
          p_role: 'staff',
          p_expires_in_hours: 24,
        },
      );
      expect(createErr).toBeNull();
      const invObj = created as { id: string; invite_token: string };
      createdInviteIds.push(invObj.id);
      const token = invObj.invite_token;
      expect(token.length).toBeGreaterThanOrEqual(32);

      // Token em claro NÃO deve existir no banco nem em audit_logs
      const { data: dbInv } = await adminClient
        .from('tenant_invites')
        .select('invite_token, invite_token_hash')
        .eq('id', invObj.id)
        .single();
      expect(dbInv?.invite_token).toBeNull();
      expect(dbInv?.invite_token_hash).toHaveLength(64);

      const { data: logs } = await adminClient
        .from('audit_logs')
        .select('metadata')
        .eq('entity_id', invObj.id);
      expect(JSON.stringify(logs ?? [])).not.toContain(token);

      // E-mail errado não pode aceitar
      const { error: mismatchErr } = await outsiderClient.rpc(
        'accept_tenant_invite',
        { p_invite_token: token },
      );
      expect(mismatchErr?.message).toContain('INVITE_EMAIL_MISMATCH');

      // Duas tentativas simultâneas de aceitar o mesmo convite: 1 sucesso, 1 erro
      const inviteeClient = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      await inviteeClient.auth.signInWithPassword({
        email: inviteeEmail,
        password: pw,
      });

      const [r1, r2] = await Promise.all([
        inviteeClient.rpc('accept_tenant_invite', { p_invite_token: token }),
        inviteeClient.rpc('accept_tenant_invite', { p_invite_token: token }),
      ]);
      const errors = [r1.error, r2.error].filter(Boolean);
      expect(errors).toHaveLength(1);
      expect(errors[0]?.message).toContain('INVITE_ALREADY_USED_OR_REVOKED');
    });

    it('protege último proprietário em remoção simultânea e revoga acesso imediatamente com sessão ativa', async () => {
      // Criar segundo owner temporário para testar remoção simultânea
      const suffix = Date.now().toString(36);
      const pw = `P8BOwn2!${suffix}99`;
      const email2 = `p8b-own2-${suffix}@exemplo.local`;
      const { data: u2 } = await adminClient.auth.admin.createUser({
        email: email2,
        password: pw,
        email_confirm: true,
      });
      createdUserIds.push(u2.user!.id);
      await adminClient.from('tenant_members').insert({
        tenant_id: BELA_MASSA_ID,
        user_id: u2.user!.id,
        role: 'owner',
        is_active: true,
      });

      const { data: members } = await ownerClient.rpc('admin_list_team_members', {
        p_tenant_id: BELA_MASSA_ID,
      });
      const owners = (
        (members as Array<{ user_id: string; role: string; is_active: boolean }>) ??
        []
      ).filter((m) => m.role === 'owner' && m.is_active);
      expect(owners.length).toBeGreaterThanOrEqual(2);

      // Tentar desativar os 2 owners simultaneamente (cada um desativando o outro):
      // exatamente 1 pode suceder e o último permanece protegido por LAST_OWNER_PROTECTED
      const owner2Client = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_ANON_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      await owner2Client.auth.signInWithPassword({ email: email2, password: pw });

      const { data: own1User } = await ownerClient.auth.getUser();
      const [d1, d2] = await Promise.all([
        ownerClient.rpc('admin_update_team_member', {
          p_tenant_id: BELA_MASSA_ID,
          p_user_id: u2.user!.id,
          p_action: 'deactivate',
        }),
        owner2Client.rpc('admin_update_team_member', {
          p_tenant_id: BELA_MASSA_ID,
          p_user_id: own1User.user!.id,
          p_action: 'deactivate',
        }),
      ]);
      const errs = [d1.error, d2.error].filter(Boolean);
      expect(errs).toHaveLength(1);
      expect(errs[0]?.message).toMatch(/LAST_OWNER_PROTECTED|UNAUTHORIZED/);

      // Garantir que owner1 permanece ativo e testar proteção explícita do último owner
      if (d2.error === null) {
        await adminClient
          .from('tenant_members')
          .update({ is_active: true })
          .eq('tenant_id', BELA_MASSA_ID)
          .eq('user_id', own1User.user!.id);
      }

      // Desativar qualquer outro owner de Bela Massa temporariamente para garantir que own1User é o último
      for (const o of owners) {
        if (o.user_id !== own1User.user!.id) {
          await adminClient
            .from('tenant_members')
            .update({ is_active: false })
            .eq('tenant_id', BELA_MASSA_ID)
            .eq('user_id', o.user_id);
        }
      }

      const { error: lastOwnerErr } = await ownerClient.rpc(
        'admin_update_team_member',
        {
          p_tenant_id: BELA_MASSA_ID,
          p_user_id: own1User.user!.id,
          p_action: 'deactivate',
        },
      );
      expect(lastOwnerErr?.message).toContain('LAST_OWNER_PROTECTED');

      // Desativar staff com sessão ativa: próxima chamada falha imediatamente
      const { data: stfUser } = await staffClient.auth.getUser();
      await ownerClient.rpc('admin_update_team_member', {
        p_tenant_id: BELA_MASSA_ID,
        p_user_id: stfUser.user!.id,
        p_action: 'deactivate',
      });

      const { error: revokedErr } = await staffClient.rpc(
        'admin_list_team_members',
        { p_tenant_id: BELA_MASSA_ID },
      );
      expect(revokedErr?.message).toContain('UNAUTHORIZED');

      // Bypass direto via RLS bloqueado
      const { error: rlsErr } = await managerClient
        .from('tenant_members')
        .insert({
          tenant_id: BELA_MASSA_ID,
          user_id: u2.user!.id,
          role: 'owner',
        });
      expect(rlsErr).not.toBeNull();
    });

    it('bloqueia SuperAdmin AAL1 nas RPCs privilegiadas da Fase 8B', async () => {
      if (!demoEnv.DEMO_SUPERADMIN_EMAIL) return;
      const { error } = await superAdminAal1Client.rpc(
        'admin_create_tenant_invite',
        {
          p_tenant_id: BELA_MASSA_ID,
          p_email: 'aal1-test@exemplo.local',
          p_role: 'staff',
        },
      );
      expect(error?.message).toContain('MFA_AAL2_REQUIRED');
    });
  },
);
