import type { TenantRole } from '@/types/domain';

export const TEAM_ROLE_LABELS: Record<TenantRole, string> = {
  owner: 'Proprietário',
  manager: 'Administrador',
  staff: 'Operador de pedidos',
};

export const INVITE_STATUS_LABELS: Record<
  'pending' | 'accepted' | 'revoked' | 'expired',
  string
> = {
  pending: 'Pendente',
  accepted: 'Aceito',
  revoked: 'Revogado',
  expired: 'Expirado',
};

export const INVITE_EXPIRATION_OPTIONS: Array<{ hours: number; label: string }> = [
  { hours: 24, label: '24 horas' },
  { hours: 72, label: '3 dias (72h)' },
  { hours: 168, label: '7 dias' },
];

export function isValidInviteEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function buildInviteUrl(origin: string, token: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/convite/${encodeURIComponent(token.trim())}`;
}

export function getAssignableInviteRoles(
  actorRole: TenantRole | 'superadmin' | null,
): TenantRole[] {
  if (actorRole === 'superadmin' || actorRole === 'owner') {
    return ['staff', 'manager', 'owner'];
  }
  if (actorRole === 'manager') {
    return ['staff'];
  }
  return [];
}

export function canActorManageTarget(
  actorRole: TenantRole | 'superadmin' | null,
  targetRole: TenantRole,
): boolean {
  if (actorRole === 'superadmin' || actorRole === 'owner') {
    return true;
  }
  if (actorRole === 'manager') {
    return targetRole === 'staff';
  }
  return false;
}

export function mapTeamRpcError(message: string): string {
  const msg = message.toUpperCase();
  if (msg.includes('INVITE_ALREADY_PENDING')) {
    return 'Já existe um convite pendente para este e-mail. Você pode substituí-lo por um novo link.';
  }
  if (msg.includes('ALREADY_ACTIVE_MEMBER')) {
    return 'Este e-mail já pertence a um membro ativo da equipe.';
  }
  if (msg.includes('PRIVILEGE_ESCALATION_DENIED')) {
    return 'Você não tem permissão para conceder ou alterar este nível de acesso.';
  }
  if (msg.includes('LAST_OWNER_PROTECTED')) {
    return 'Não é possível remover ou rebaixar o último proprietário ativo do estabelecimento.';
  }
  if (msg.includes('MFA_AAL2_REQUIRED')) {
    return 'Operação privilegiada de SuperAdmin exige verificação em duas etapas (MFA AAL2).';
  }
  if (msg.includes('EMAIL_NOT_CONFIRMED')) {
    return 'Confirme seu endereço de e-mail antes de aceitar o convite.';
  }
  if (msg.includes('INVITE_EMAIL_MISMATCH')) {
    return 'Este convite foi emitido para outro endereço de e-mail. Entre com o e-mail convidado.';
  }
  if (msg.includes('INVITE_EXPIRED')) {
    return 'Este convite expirou. Solicite um novo link ao responsável.';
  }
  if (msg.includes('INVITE_ALREADY_USED_OR_REVOKED')) {
    return 'Este convite já foi utilizado ou revogado.';
  }
  if (msg.includes('INVITE_NOT_FOUND')) {
    return 'Convite não encontrado.';
  }
  if (msg.includes('INVALID_INVITE_EMAIL')) {
    return 'Informe um endereço de e-mail válido.';
  }
  if (msg.includes('UNAUTHORIZED')) {
    return 'Você não possui permissão ativa para executar esta ação.';
  }
  return message || 'Não foi possível concluir a operação.';
}
