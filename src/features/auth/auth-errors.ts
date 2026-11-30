export const NEW_PASSWORD_MIN_LENGTH = 8;

/** Traduz erros do Supabase Auth pelo `code`, que é estável entre versões. */
export function mapAuthError(
  error: { code?: string; status?: number },
  fallback = 'Não foi possível concluir a operação. Tente novamente.',
): string {
  if (error.status === 429) {
    return 'Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.';
  }
  switch (error.code) {
    case 'email_not_confirmed':
      return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
    case 'weak_password':
      return 'Senha muito fraca. Use uma senha mais longa e difícil de adivinhar.';
    case 'same_password':
      return 'A nova senha precisa ser diferente da senha atual.';
    case 'user_already_exists':
      return 'Este e-mail já tem conta. Use "Já tenho conta" para entrar.';
    case 'mfa_verification_failed':
      return 'Código de verificação inválido. Confira o aplicativo autenticador.';
    default:
      return fallback;
  }
}
