import { describe, expect, it } from 'vitest';
import {
  buildInviteUrl,
  canActorManageTarget,
  getAssignableInviteRoles,
  isValidInviteEmail,
  mapTeamRpcError,
} from '@/features/admin/lib/team-helpers';

describe('Phase 8B — Regras de Equipe e Convites', () => {
  it('valida e-mail e gera URL segura de convite', () => {
    expect(isValidInviteEmail('operador@pizzaria.com')).toBe(true);
    expect(isValidInviteEmail('invalido')).toBe(false);
    expect(buildInviteUrl('https://deliveryos.pages.dev/', 'abc123')).toBe(
      'https://deliveryos.pages.dev/convite/abc123',
    );
  });

  it('respeita hierarquia de cargos para convites e gestão', () => {
    expect(getAssignableInviteRoles('owner')).toEqual([
      'staff',
      'manager',
      'owner',
    ]);
    expect(getAssignableInviteRoles('superadmin')).toEqual([
      'staff',
      'manager',
      'owner',
    ]);
    expect(getAssignableInviteRoles('manager')).toEqual(['staff']);
    expect(getAssignableInviteRoles('staff')).toEqual([]);

    expect(canActorManageTarget('manager', 'staff')).toBe(true);
    expect(canActorManageTarget('manager', 'manager')).toBe(false);
    expect(canActorManageTarget('manager', 'owner')).toBe(false);
    expect(canActorManageTarget('owner', 'owner')).toBe(true);
  });

  it('mapeia erros de segurança e concorrência para mensagens claras em português', () => {
    expect(mapTeamRpcError('LAST_OWNER_PROTECTED')).toContain(
      'último proprietário ativo',
    );
    expect(mapTeamRpcError('PRIVILEGE_ESCALATION_DENIED')).toContain(
      'permissão',
    );
    expect(mapTeamRpcError('INVITE_ALREADY_PENDING')).toContain(
      'convite pendente',
    );
    expect(mapTeamRpcError('INVITE_EMAIL_MISMATCH')).toContain(
      'outro endereço de e-mail',
    );
    expect(mapTeamRpcError('MFA_AAL2_REQUIRED')).toContain('MFA AAL2');
  });
});
