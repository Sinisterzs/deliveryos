import { describe, expect, it } from 'vitest';
import { buildTenantAssetPath, validateImageFile } from '@/lib/storage';

describe('storage helpers', () => {
  it('gera caminho prefixado pelo tenant_id com nome sanitizado', () => {
    const path = buildTenantAssetPath(
      '00000000-0000-4000-a000-000000000001',
      'products',
      'Pizza Calabresa (Especial).png',
      1700000000000,
    );
    expect(path).toBe(
      '00000000-0000-4000-a000-000000000001/products/1700000000000-pizza-calabresa-especial-.png',
    );
  });

  it('rejeita path traversal em tenantId ou filename', () => {
    expect(() =>
      buildTenantAssetPath('../outro', 'logos', 'logo.png'),
    ).toThrow();
    expect(() =>
      buildTenantAssetPath('tenant-1', 'logos', '../../segredo.png'),
    ).toThrow();
  });

  it('valida tipo MIME e limite de 5 MB da imagem', () => {
    const validFile = new File(['abc'], 'foto.webp', { type: 'image/webp' });
    expect(() => validateImageFile(validFile)).not.toThrow();

    const invalidMime = new File(['abc'], 'doc.pdf', {
      type: 'application/pdf',
    });
    expect(() => validateImageFile(invalidMime)).toThrow(/Formato não suportado/);

    const oversized = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      'grande.png',
      { type: 'image/png' },
    );
    expect(() => validateImageFile(oversized)).toThrow(/5 MB/);
  });
});
