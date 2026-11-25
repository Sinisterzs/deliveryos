import { PhasePlaceholder } from '@/components/feedback/PhasePlaceholder';

export function SuperAdminPage() {
  return (
    <PhasePlaceholder
      title="Painel SuperAdmin — Plataforma DeliveryOS"
      description="Cadastro e edição de estabelecimentos, ativação/suspensão de assinaturas, planos, vencimentos, receita recorrente contratada, gestores e logs administrativos."
      targetPhase="Fase 6"
      contextLabel="/superadmin"
    />
  );
}
