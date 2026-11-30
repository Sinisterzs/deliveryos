# Pendências e plano de correção — Fase 9A

Consolidado em 29/11/2026, após a validação no Supabase de desenvolvimento. Lotes 0 e 1 concluídos (o 1 em 30/11/2026, com validações pendentes registradas abaixo). Cada lote exige autorização; alterações em ambientes remotos, push e deploy exigem autorização própria.

Origem da causa: **confirmada** (banco ou teste), **código** (leitura do código, sem reprodução) ou **a investigar**.

## Operacional imediato

Concluído em 29/11/2026: `manual9a` bloqueada pela sessão MFA do SuperAdmin (auditoria `tenant.disable_orders`) e nenhuma loja do desenvolvimento liberada.

## Segurança

| ID | Prioridade | Pendência | Origem |
| --- | --- | --- | --- |
| S0 | Encerrado | Um teste antigo deixou na demonstração um SuperAdmin temporário ativo, com senha previsível pelo código publicado na `main`. Em 29/11/2026, na conta `42c5cf2d…`: privilégio removido, senha trocada por uma aleatória e conta bloqueada. Conta, fator TOTP e auditoria preservados; demais contas inalteradas. A alteração foi feita com a chave `service_role` e não gera registro em `audit_logs`. Conferido no banco: nenhuma sessão ou refresh token | confirmada no banco |
| S1 | Encerrado | Em 30/11/2026 a demonstração recebeu `0019` a `0023`; o esquema confere com o do desenvolvimento e o privilégio de SuperAdmin passou a exigir MFA | confirmada no banco |
| S1b | Encerrado | Em 30/11/2026 o SuperAdmin principal da demonstração cadastrou dois fatores TOTP nomeados e usou os dois | confirmada no banco |
| S1c | Encerrado | Em 29/11/2026 foram revogadas, com autorização, as sessões antigas da demonstração: 5 do SuperAdmin e 10 do operador. Usuários, senhas, fatores e perfis inalterados | confirmada no banco |
| S2 | Encerrado | Suítes antigas criavam contas `@deliveryos.test` com senha derivável do e-mail. No desenvolvimento estão bloqueadas e sem sessões; na demonstração não existe nenhuma. Nenhum segredo atual aparece no histórico do Git | confirmada |
| S3 | P2 | No desenvolvimento há um SuperAdmin com dois fatores verificados e nomeados, conferidos pelo responsável. A numeração seguia a ordem devolvida pelo Auth, que não é fixa; agora segue a data de criação e é igual nas configurações, no login e na recuperação de senha. Não há códigos de recuperação nem segundo SuperAdmin | validação manual; teste unitário |
| S4 | P2 | Cadastro público aberto no Auth do desenvolvimento, embora o produto cadastre por convite. Conta sem vínculo não recebe privilégios | confirmada |
| S5 | P2 | `audit_logs` é imutável e guarda nome e e-mail do proprietário no registro do onboarding; revisar frente à LGPD | confirmada |
| S6 | P2 | Tabelas fora de pedidos e auditoria mantêm privilégios amplos de `anon` e `authenticated`; a proteção depende somente da RLS | registro anterior |
| S7 | P2 | O limite de criação de pedidos é por telefone; trocar o número o contorna | registro anterior |
| S8 | P1 | Credenciais administrativas pessoais e de teste misturadas em arquivos `.env` locais, em texto puro. `.env.demo.local` guarda e-mail e senha do único SuperAdmin da demonstração, usado pelo responsável, a chave `service_role` e a conexão do banco com senha; `.env.test.local`, a `service_role` do desenvolvimento; `.env.devdb.local`, a senha do banco. No repositório, só `scripts/provision-demo-accounts.mjs` lê `DEMO_SUPERADMIN_*`, e ele redefine a senha dessa conta e concede o privilégio | código e nomes das variáveis |

## Funcionais

| ID | Prioridade | Pendência | Origem |
| --- | --- | --- | --- |
| F1 | P1 | Não há botões para liberar ou bloquear pedidos: `superadmin_set_tenant_status` aceita `enable_orders` e `disable_orders`, mas nenhuma tela os chama. Loja nova não recebe pedidos, e reativar uma loja suspensa não libera | confirmada |
| F2 | P1 | Vitrine e painel mostram "Aberta" usando somente `is_manually_open`, ignorando bloqueio, assinatura e horário | código; observado |
| F3 | P1 | `can_accept_orders` e o checkout ignoram `business_hours`; `STORE_OUTSIDE_HOURS` não tem mensagem e vira aviso de conexão | código |
| F4 | P1 | Pedido concluído sem confirmação de pagamento (pedido #1). A confirmação existe somente em Detalhes na Central; o Histórico não a oferece e os cartões não indicam pagamento pendente. Decidir se concluir deve exigir pagamento | confirmada e código |
| F5 | P1 | Sem SMTP próprio, o e-mail só chega à equipe da organização: cadastro com confirmação e recuperação de senha sem MFA continuam sem teste | documentação do Supabase |
| F6 | P2 | Onboarding exibe "18h às 23h30", mas cadastra horários até 23:00 | confirmada |
| F7 | P2 | O botão Aceitar grava previsão fixa de 45 minutos, inclusive em retirada, ignorando a configuração da loja; a Central usa esse valor para atraso | confirmada e código |
| F8 | P3 | `supabase-storefront.ts` chama `get_public_store_status` duas vezes por carga | código |
| F9 | P3 | Apenas Central e Histórico tiveram o tratamento de falha de consulta revisado | registro anterior |
| F10 | Corrigido | Pedido novo podia demorar até 30 s na Central: a tela mostrava "Tempo real ativo" ao entrar no canal, mas o Realtime só garante eventos depois de confirmar a inscrição no banco, e não havia nova consulta. Agora o tempo real e a nova consulta vêm somente após a confirmação. Validado no desenvolvimento em 29/11/2026: formato da mensagem conferido, 10 repetições de `phase9-realtime` e 10 de `phase5-admin` sem retries; o teste novo falha sem a correção. O atraso original não foi reproduzido espontaneamente | confirmada por perda simulada do evento |

## Visuais

| ID | Prioridade | Pendência | Origem |
| --- | --- | --- | --- |
| V1 | P2 | Slug não aceita hífen na digitação: `slugify` roda a cada tecla e remove o hífen final | código |
| V2 | P2 | Imagens quebradas: o cardápio inicial grava `image_url` vazio e o cartão sempre desenha a imagem | confirmada e código |
| V3 | P2 | Separadores e ícones vazios sem endereço e telefone: cabeçalho e rodapé não condicionam esses campos | código |
| V4 | P2 | Categoria sem produtos na navegação: a lista de seções a oculta, a barra de categorias não | código; observado |
| V5 | P2 | Barra do gráfico de crescimento não aparece: altura percentual dentro de coluna sem altura definida | código |
| V6 | P2 | Possível overflow horizontal no dashboard administrativo | a investigar |

## Melhorias de UX

| ID | Prioridade | Melhoria |
| --- | --- | --- |
| U1 | P3 | Botões de avanço rápido nos cartões da Central, sem abrir Detalhes. Hoje existe somente **Aceitar**; faltam iniciar preparo, pronto ou saiu para entrega e concluir, conforme o tipo do pedido |
| U2 | P3 | Linha do tempo do acompanhamento com pulsação na etapa ativa, check animado e transição de progresso, respeitando `prefers-reduced-motion` (hoje sem tratamento no CSS) |

## Produção e operação

Seguem abertos em [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md) e [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md): projeto de produção, backup automático e restauração testada, monitoramento de erros, CI, domínio e Redirect URLs, revisão jurídica e dados comerciais. A `main` recebeu o código publicado em 30/11/2026 (ver abaixo).

Resíduos aceitos no desenvolvimento: usuários de teste bloqueados, registros imutáveis de auditoria e cobrança, e a loja `manual9a` com o pedido #1. Na demonstração, a conta temporária bloqueada `42c5cf2d…` conserva um fator TOTP.

## Encerramento do lote 1

Encerrado em 30/11/2026: demonstração com o frontend `f522e56` e as migrations `0019` a `0023`; MFA com dois fatores no SuperAdmin, ambos usados no site publicado, e painel conferido pelo responsável. Detalhes em [PLANO_ATUALIZACAO_DEMO.md](./PLANO_ATUALIZACAO_DEMO.md).

Validações pendentes, que não foram executadas:

| Pendência | Motivo | Quando |
| --- | --- | --- |
| Cadastro de estabelecimento com link do proprietário (`0019`) na demonstração | Cria dados permanentes de auditoria | lote 2 |
| Criação, mudança de status e confirmação de pagamento de pedidos na demonstração, inclusive a exigência de versão | Lojas bloqueadas e nenhum pedido | lote 2, ao liberar uma loja com autorização |
| Troca automática do service worker antigo pelo novo no site publicado | Testada somente em servidor local, com os builds reais | próxima visita em um navegador que usou a versão antiga |
| Specs `demo-env` e `user-journey-demo` | Criam contas e estabelecimentos temporários | com autorização própria |
| Perda de um fator MFA: remover o perdido e cadastrar outro | Os dois fatores entram; a substituição não foi exercitada | lote 7 |
| Rollback do banco e recuperação de falha de migration em um projeto Supabase | Ensaiados somente em PostgreSQL local | lote 7 |
| Cadastro com confirmação e recuperação de senha com e-mail real | Sem SMTP próprio | lote 4 |

## Integração à `main`

Concluída em 30/11/2026: build em Linux aprovado (Ubuntu 22.04.5, Node 22.16.0, npm 10.9.2; 52 arquivos comparados, 0 diferenças), push e PR #1 integrado pelo merge commit `ce5898359ca99f5bdd7d01073f499c1e35b158dc`. Após o merge, o responsável conferiu no Cloudflare a pausa das implantações automáticas, o evento do `ce58983` ignorado e a implantação `9470d49b` preservada. Detalhes em [PLANO_INTEGRACAO_MAIN.md](./PLANO_INTEGRACAO_MAIN.md).

Continuam abertos:

| Pendência | Quando |
| --- | --- |
| Build nativo do Cloudflare a partir da `main`, não validado; implantações automáticas pausadas | com autorização própria (passo 7 do plano de integração) |
| Integração dos projetos Supabase com o GitHub, não reconferida nos painéis após o merge | antes de qualquer novo merge na `main` |
| S8 (P1): separação entre credenciais pessoais e de testes | lote 7; pode ser antecipado |

## Plano de correção

| Lote | Itens | Entrega | Critério de aceite | Autorização |
| --- | --- | --- | --- | --- |
| 0 | O1 (concluído) | Bloquear `manual9a` | `accepting_orders = false` e auditoria `tenant.disable_orders` | comando do responsável |
| 1 | Concluído em 30/11/2026 (S0, S1, S1b e S1c) | Atualização coordenada de frontend e banco da demonstração e MFA no SuperAdmin dela, conforme [PLANO_ATUALIZACAO_DEMO.md](./PLANO_ATUALIZACAO_DEMO.md) | Esquema confere com as migrations; nenhuma conta com senha derivável ativa; acesso recuperável com a perda de um fator | nenhuma |
| 2 | F1, F2, F3, F6 | Botões de liberar e bloquear; estado único "pode receber pedidos" (nova migration `0024` para incluir horário) usado por selo e checkout; mensagem de horário; horário coerente no onboarding | Testes de banco e de interface para cada motivo de bloqueio | local; aplicar a `0024` no desenvolvimento |
| 3 | F4, F7 | Confirmação de pagamento no cartão e no Histórico, indicador de pendência e previsão conforme o tipo | Testes das ações e da previsão; decisão de produto sobre pagamento | decisão antes de começar |
| 4 | F5, S4 | SMTP próprio, revisão do cadastro aberto e testes manuais com e-mail real | Convite e recuperação sem MFA aprovados | conta no provedor e configuração do Auth |
| 5 | V1 a V6 | Correções visuais, reproduzindo V6 antes | Teste por correção não trivial e conferência manual em tela estreita | local |
| 6 | U1, U2, F8, F9 | Avanço rápido, animações e ajustes técnicos | Controle de versão e bloqueio offline preservados; movimento reduzido respeitado | local |
| 7 | S5, S6, S7, S8 e produção | Separação definitiva entre credenciais pessoais e de testes, endurecimento e preparação da produção | Critérios do S8 abaixo e checklist de produção concluídos | própria para cada ação remota |

O lote 5 não depende dos lotes 1 a 4 e pode ser antecipado se a prioridade for demonstrar o produto. O S8 também não depende dos lotes anteriores e, por ser P1, pode ser antecipado.

### Proibição até a resolução do S8

**Não executar `scripts/provision-demo-accounts.mjs`.** Determinação do responsável em 30/11/2026, válida até o S8 ser concluído e conferido. O script redefine a senha da conta indicada em `DEMO_SUPERADMIN_EMAIL`, o único SuperAdmin da demonstração, e concede o privilégio; também redefine as senhas do proprietário e do operador. A proibição é documental: o script não tem trava no código.

### Critérios do S8

1. Nenhum arquivo `.env` guarda e-mail, senha ou outro acesso da conta administrativa de uma pessoa. `DEMO_SUPERADMIN_EMAIL` e `DEMO_SUPERADMIN_PASSWORD` saem de `.env.demo.local`, de `.env.demo.example` e do script de provisionamento.
2. O script de provisionamento não cria, não redefine e não promove SuperAdmin. Testes que precisam desse privilégio continuam criando uma conta descartável e a apagando.
3. Chaves `service_role` e senhas de banco deixam de ficar gravadas em arquivo: são fornecidas somente ao processo, a partir de um gerenciador de senhas, em cada execução autorizada. Os testes remotos passam a aceitá-las por variável de ambiente.
4. Depois da separação: trocar a senha do SuperAdmin, preservando os fatores MFA, e rotacionar as chaves e senhas que estiveram em arquivo. Conferir antes o tipo de chave em uso: a rotação das chaves antigas, baseadas no segredo JWT, também troca a chave `anon` e exige novo build do frontend.
