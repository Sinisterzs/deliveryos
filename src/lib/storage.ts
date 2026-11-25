import { getSupabaseClient } from '@/lib/supabase';

export const TENANT_ASSETS_BUCKET = 'tenant-assets';
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type TenantAssetFolder = 'logos' | 'products' | 'promotions' | 'flavors';

export function buildTenantAssetPath(
  tenantId: string,
  folder: TenantAssetFolder,
  filename: string,
  timestamp = Date.now(),
): string {
  if (!tenantId || tenantId.includes('/') || tenantId.includes('..')) {
    throw new Error('Identificador de estabelecimento inválido para Storage.');
  }
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    throw new Error('Nome de arquivo inválido.');
  }

  const sanitized = filename
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-');

  return `${tenantId}/${folder}/${timestamp}-${sanitized}`;
}

export function validateImageFile(file: File): void {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
    )
  ) {
    throw new Error('Formato não suportado. Envie JPG, PNG ou WebP.');
  }

  if (file.size > MAX_ASSET_BYTES) {
    throw new Error('A imagem excede o limite de 5 MB.');
  }
}

export async function uploadTenantAsset(
  tenantId: string,
  folder: TenantAssetFolder,
  file: File,
): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase não configurado neste ambiente.');
  }

  validateImageFile(file);
  const path = buildTenantAssetPath(tenantId, folder, file.name);

  const { error } = await supabase.storage
    .from(TENANT_ASSETS_BUCKET)
    .upload(path, file, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(`Falha ao enviar imagem: ${error.message}`);
  }

  const { data } = supabase.storage
    .from(TENANT_ASSETS_BUCKET)
    .getPublicUrl(path);

  return data.publicUrl;
}
