# Guia do SuperAdmin — DeliveryOS

1. **Login e MFA:** acesse `/login` e ative o MFA (TOTP) em **Configurações** (`/superadmin/configuracoes`). Operações privilegiadas exigem sessão `AAL2`.
2. **Novo Estabelecimento:** acesse **Estabelecimentos → Novo estabelecimento** e siga as 6 etapas do assistente. Todo estabelecimento inicia com `accepting_orders = false`. Copie o link de convite do proprietário na tela final: ele não é exibido novamente.
3. **Assinaturas e Financeiro:** gerencie vencimentos, registre cobranças e confirme pagamentos recebidos manualmente.
4. **Auditoria:** consulte ações sensíveis em **Auditoria** (registros imutáveis).
