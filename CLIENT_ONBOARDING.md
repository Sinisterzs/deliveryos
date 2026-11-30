# Onboarding de Novos Clientes — DeliveryOS

1. Coletar dados comerciais, logotipo, horários, bairros/taxas e e-mail do proprietário.
2. Cadastrar o estabelecimento pelo assistente de 6 etapas em `/superadmin/estabelecimentos/novo`.
3. Copiar o link de convite exibido ao final (`/convite/:token`, validade de 7 dias) e enviar ao proprietário. O link aparece uma única vez.
4. O proprietário cria a senha, confirma o e-mail pela mensagem recebida, volta ao convite e clica em **Aceitar convite**.
5. Se o link se perder ou expirar, gerar outro em **Equipe**, substituindo o convite pendente.
6. Validar o cardápio e só então liberar `accepting_orders = true` após aprovação formal do cliente.
