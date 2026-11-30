# SECURITY.md — Segurança, Privacidade e LGPD

## 1. Isolamento Multi-Tenant
- Todas as tabelas de domínio possuem `tenant_id` obrigatório e políticas **Row Level Security (RLS)** no PostgreSQL.
- Nenhum endpoint ou consulta confia em `tenant_id` ou `role` enviados pelo frontend sem verificação no servidor/banco.
- Testes automatizados validarão na Fase 3 e Fase 7 que um administrador do Tenant A não consegue ler ou modificar dados do Tenant B.

---

## 2. Controle de Acesso Baseado em Função (RBAC)

| Papel | Escopo | Permissões |
| --- | --- | --- |
| `superadmin` | Plataforma | Gerenciar todos os tenants, assinaturas, planos, administradores e logs globais, somente em sessão com MFA (AAL2) |
| `owner` | Tenant | Controle total do estabelecimento, equipe, catálogo, pedidos e identidade visual |
| `manager` | Tenant | Gerenciar pedidos, cardápio, promoções, zonas e horários |
| `staff` | Tenant | Visualizar e atualizar status de pedidos |
| Consumidor | Público | Visualizar catálogo ativo, criar pedido via RPC/Edge Function e acompanhar via `tracking_token` |

---

## 3. Proteção Contra Manipulação de Preços
- O frontend envia apenas IDs de produto/tamanho/sabores/borda/adicionais, quantidades, cupom e zona de entrega.
- Depois de criado, o pedido só muda por RPC (`transition_order_status`, `confirm_order_payment` e anonimização); a escrita direta nas tabelas de pedidos e auditoria é revogada (`0022`).
- O backend (função transacional `create_order`) consulta os preços vigentes no banco, aplica a `pizza_pricing_rule` do tenant, valida disponibilidade de itens/loja aberta/assinatura ativa e grava os totais em uma única transação atômica.

---

## 4. Segredos, Entradas e Anti-Abuso
- **Segredos:** Nenhuma chave privada (`SUPABASE_SERVICE_ROLE_KEY`, tokens administrativos) pode ser prefixada com `VITE_` ou incluída no bundle do navegador.
- **Validação de Entradas:** Schemas Zod no frontend e validação equivalente no backend (Edge Functions e constraints SQL).
- **Rate Limiting:** implementado hoje apenas na criação de pedidos (`create_order`, por telefone). Para cupons e consulta por `tracking_token`, e para limites por origem, falta configurar WAF/Rate Limiting. Não há Edge Functions no projeto.
- **Sem `localStorage` como Banco:** Apenas preferências não sensíveis e rascunho de carrinho no cliente.

---

## 5. Privacidade e Adequação à LGPD
- **Minimização de Dados:** Checkout sem cadastro obrigatório coleta apenas o estritamente necessário para entrega/retirada e contato sobre o pedido.
- **Isolamento de PII:** A página pública `/loja/:slug/pedido/:token` não expõe dados de outros clientes e mascara/minimiza informações sensíveis.
- **Logs Seguros:** `audit_logs` registram ações e identificadores técnicos sem armazenar payloads completos com dados pessoais desnecessários.
- **Retenção e Exclusão:** Política documentada para anonimização de dados pessoais de pedidos após o período legal/fiscal necessário ou mediante solicitação do titular ao estabelecimento controlador.
