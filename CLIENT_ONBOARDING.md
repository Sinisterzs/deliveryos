# Onboarding de Novos Clientes — DeliveryOS

1. Coletar dados comerciais, logotipo, horários, bairros/taxas e e-mail do proprietário.
2. Cadastrar o estabelecimento pelo assistente de 6 etapas em `/superadmin/estabelecimentos/novo`.
3. Enviar o link de convite único (`/convite/:token`, validade de 7 dias) para o proprietário criar sua senha.
4. Validar o cardápio e só então liberar `accepting_orders = true` após aprovação formal do cliente.
