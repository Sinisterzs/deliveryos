import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const DEV_PROJECT_REF = 'wvzmbffrnvlizmczzipl';
const DEMO_ENV_PATH = '.env.demo.local';

function loadEnvFile(path) {
  if (!fs.existsSync(path)) {
    throw new Error(`Arquivo ${path} não encontrado.`);
  }
  const entries = fs
    .readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith('#'))
    .map((line) => {
      const idx = line.indexOf('=');
      if (idx === -1) return null;
      const key = line.slice(0, idx).trim();
      const value = line
        .slice(idx + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      return [key, value];
    })
    .filter(Boolean);
  return Object.fromEntries(entries);
}

async function ensureUser(supabase, { email, password, fullName }) {
  const { data: listData, error: listError } =
    await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listError) throw listError;

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase(),
  );
  if (existing) {
    const { data, error } = await supabase.auth.admin.updateUserById(
      existing.id,
      {
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      },
    );
    if (error) throw error;
    return data.user.id;
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  return data.user.id;
}

async function main() {
  const env = loadEnvFile(DEMO_ENV_PATH);
  const projectRef = env.SUPABASE_DEMO_PROJECT_REF;
  const url = env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_DEMO_SERVICE_ROLE_KEY;

  if (!projectRef || projectRef === DEV_PROJECT_REF || projectRef.includes('seu-project-ref')) {
    throw new Error('SUPABASE_DEMO_PROJECT_REF inválido ou não configurado.');
  }
  if (!url || !url.includes(projectRef) || url.includes(DEV_PROJECT_REF)) {
    throw new Error('VITE_SUPABASE_URL não corresponde ao projeto demonstrativo.');
  }
  if (!serviceKey) {
    throw new Error('SUPABASE_DEMO_SERVICE_ROLE_KEY não configurada.');
  }

  const requiredCreds = [
    ['DEMO_SUPERADMIN_EMAIL', 'DEMO_SUPERADMIN_PASSWORD'],
    ['DEMO_OWNER_EMAIL', 'DEMO_OWNER_PASSWORD'],
    ['DEMO_OPERATOR_EMAIL', 'DEMO_OPERATOR_PASSWORD'],
  ];
  for (const [eKey, pKey] of requiredCreds) {
    if (!env[eKey] || !env[pKey] || env[pKey].length < 8) {
      throw new Error(`${eKey} / ${pKey} deve estar preenchido (mínimo 8 caracteres).`);
    }
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id, slug, accepting_orders, is_demo')
    .eq('slug', 'forno-sul-demo')
    .single();
  if (tenantError || !tenant) {
    throw new Error('Tenant forno-sul-demo não encontrado. Execute o seed_demo.sql antes.');
  }

  const superadminId = await ensureUser(supabase, {
    email: env.DEMO_SUPERADMIN_EMAIL,
    password: env.DEMO_SUPERADMIN_PASSWORD,
    fullName: 'SuperAdmin Demo',
  });
  await supabase
    .from('profiles')
    .upsert({ id: superadminId, full_name: 'SuperAdmin Demo', is_superadmin: true });

  const ownerId = await ensureUser(supabase, {
    email: env.DEMO_OWNER_EMAIL,
    password: env.DEMO_OWNER_PASSWORD,
    fullName: 'Proprietário Demo',
  });
  await supabase
    .from('profiles')
    .upsert({ id: ownerId, full_name: 'Proprietário Demo', is_superadmin: false });
  await supabase
    .from('tenant_members')
    .upsert(
      { tenant_id: tenant.id, user_id: ownerId, role: 'owner', is_active: true },
      { onConflict: 'tenant_id,user_id' },
    );

  const operatorId = await ensureUser(supabase, {
    email: env.DEMO_OPERATOR_EMAIL,
    password: env.DEMO_OPERATOR_PASSWORD,
    fullName: 'Operador Demo',
  });
  await supabase
    .from('profiles')
    .upsert({ id: operatorId, full_name: 'Operador Demo', is_superadmin: false });
  await supabase
    .from('tenant_members')
    .upsert(
      { tenant_id: tenant.id, user_id: operatorId, role: 'staff', is_active: true },
      { onConflict: 'tenant_id,user_id' },
    );

  console.log(
    JSON.stringify({
      ok: true,
      projectRef,
      tenantSlug: tenant.slug,
      acceptingOrders: tenant.accepting_orders,
      provisionedRoles: ['superadmin', 'owner', 'staff'],
    }),
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
