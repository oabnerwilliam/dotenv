# 02 — Conexões da equipe

**Estado:** concluída · **Depende de:** 01 · **Spec:** fase 2, §5.1, §5.2, §11, §12 · **Tela:** nova (`App-Conexoes*`)

Como admin da equipe, quero cadastrar conexões com a plataforma de código e a de tarefas que a empresa usa, com um token guardado com segurança, para depois o .env ler deploys e tickets sem eu repetir credenciais em cada projeto.

## Conclusão em 2026-12-04
Revisor: APROVADO, sem bloqueantes. Portões verdes (shared, web, api, e2e, build).

**Destinos das sugestões**
- Corrigido no PR: tag e IV da cifra com tamanho conferido (tag curta seria forjável); endereço novo de plataforma fora do registro passa pela proteção contra SSRF; NAT64, 6to4, IPv4 compatível, `100.100.100.200` e faixas reservadas bloqueados (com testes); tempo limite no DNS; edição relê o endereço dentro da trava; token só com espaços conta como vazio; campo do token com `autocomplete="new-password"`; falha ao abrir o token salvo tem mensagem própria.
- Registrado para a história 04: o `safeFetch` reconfere o IP em cada chamada, **não segue redirecionamentos** e decide sobre porta e caminho.
- Descartado: apagar o token do estado do formulário e da mutação depois do sucesso (o valor só existe na memória da própria página, igual ao que a pessoa digitou; o React Query descarta sozinho).

## Critérios de aceite
- [x] Admin cria, edita (nome, endereço base, trocar token) e remove conexões da equipe; membro só **vê** a lista e o estado, nunca a credencial.
- [x] Tipo (`code` ou `tracker`), plataforma, nome dado pela equipe (único na equipe sem diferenciar maiúsculas), endereço base (só quando a plataforma aceita self-hosted) e credencial.
- [x] O token é cifrado (AES-256-GCM) antes de gravar, com identificador da versão da chave; nunca volta em resposta da API, nunca aparece em log nem em mensagem de erro; na tela aparece só "Token salvo".
- [x] Endereço base validado: só `https`, sem usuário/senha na URL, recusa loopback, link-local, metadados de nuvem e faixas privadas (os nomes são resolvidos antes de aceitar); faixas privadas só com opt-in da instalação (`ALLOW_PRIVATE_BASE_URLS`).
- [x] Estado da conexão (`unchecked`, `ok`, `invalid_credential`, `no_access`, `rate_limited`) e última verificação, mostrados na lista.
- [x] Registro de provedores com o identificador, o tipo, o nome de exibição e se aceita endereço base. A API entrega a lista para a tela; **a tela não tem nome de marca**.
- [x] Interfaces `CodeProvider` e `TrackerProvider` declaradas (§5.1) e um **adaptador falso só nos testes** que prova: cadastrar, testar conexão, mudar de estado.
- [x] "Testar conexão": a rota existe e usa o adaptador da plataforma; sem adaptador implementado responde `CONFLICT` em português, e o botão fica desativado ("em breve") até as histórias 04 e 05.
- [x] Tabela com RLS ligado, toda consulta filtrada pela equipe, teste de isolamento entre equipes.
- [x] A varredura de marcas continua verde (marcas só em `apps/api/src/adapters/`).
- [x] Os cinco portões verdes.

## Fora de escopo
- Projeto escolher conexões, `Service.repository` estruturado, regex por plataforma e recusar remover conexão em uso: **história 03**.
- Adaptadores reais (validar credencial em GitHub e Jira): histórias 04 e 05.
- OAuth. O modelo só reserva o campo `credentialType` (hoje só `token`).
- Disjuntor, nova tentativa e limite de requisições da plataforma: entram com o primeiro adaptador que faz chamada (04).
- Aviso se o token tem permissão de escrita: depende do adaptador.

## Decisões minhas (proposta, corrija se quiser)
1. **Plataforma é texto, não enum do banco.** O valor (`github`, `jira`…) é dado validado pelo registro; assim um adaptador novo não exige migração e o `schema.prisma` fica sem marca.
2. **Só os metadados de GitHub e Jira** entram no registro agora (a tela precisa oferecê-los). Os demais entram com a história de cada um.
3. **Tela de equipe**, fora da Configurações do projeto: rota `/equipe/conexoes`, ligada ao menu da equipe. Admin edita; membro vê somente leitura.
4. **Token mascarado sem mostrar caracteres** (nem os 4 últimos): "Token salvo". Trocar é colar um novo.
5. **Chaves**: `CONNECTION_ENCRYPTION_KEY` (32 bytes em base64) e `CONNECTION_ENCRYPTION_KEY_VERSION` (inteiro, padrão 1); chaves antigas para rotação em `CONNECTION_ENCRYPTION_OLD_KEYS` (`versão:chave,...`). O id da conexão entra como dado associado da cifra, então um texto cifrado copiado para outra linha não abre. A API não sobe sem a chave. Atualizar `.env.example` e avisar a spec de infra (Docker) da nova variável.
6. **Limite** de 20 conexões por equipe (evita abuso; ajustável).
7. **Sem evento no histórico**: o histórico é por ambiente. Criar/remover conexão fica registrado só no log da API (sem segredo).

## Plano de implementação

Conferido contra a `main` (`08bdc5e`) por leitura; nada foi executado.

### Tarefas (uma por vez, TDD, commits pequenos)
1. **Design** (antes do código): `App-Conexoes` (lista com estado), `-Vazio`, `-Carregando`, `-Erro`, `-Nova`, `-Editar`, `-Enviando`, `-Falha`, `-Repetido`, `-Remover`, `-Somente-Leitura` (membro); desktop e 375px; só tokens existentes; sem marca (plataformas só como exemplo de dado). Aprovação do usuário se algo visual sair do padrão.
2. **`packages/shared`**: `connectionKindSchema`, schemas de criar/editar (limites de tamanho em todo texto, token até 4 KB), `connectionViewSchema` (sem credencial), `connectionStateSchema`, `providerInfoSchema`. Testes.
3. **Cifra** (`apps/api/src/connections/crypto.ts`): `encrypt/decrypt` AES-256-GCM, formato `versão.iv.tag.texto`, dado associado = id da conexão; rotação por versão. Testes: ida e volta, adulteração, id trocado, chave errada, versão antiga.
4. **Validação do endereço base** (`base-url.ts`): `https`, sem credencial na URL, resolve o nome e confere cada IP (v4 e v6, inclusive `::ffff:` e `169.254.169.254`); opt-in de faixas privadas. Testes sem rede (resolvedor injetado).
5. **Variáveis de ambiente**: `env.ts` com as chaves (formato validado, nunca no erro), `.env.example`, testes de `loadEnv`.
6. **Banco**: modelo `Connection` + enums `ConnectionKind`, `ConnectionState`, `CredentialType`; migração com `ENABLE ROW LEVEL SECURITY`, índice único em `(team_id, lower(name))`. Regenerar o cliente.
7. **Registro e interfaces** (`apps/api/src/adapters/`): `providers.ts` (metadados de GitHub e Jira), `types.ts` (`CodeProvider`, `TrackerProvider`, `validateCredential` opcional). Adaptador falso em `apps/api/test/support/`.
8. **API** (`connections/`): `GET /connections` e `GET /connection-providers` (membro); `POST`, `PATCH /:id`, `DELETE /:id`, `POST /:id/test` (admin). Isolamento por equipe (`NOT_FOUND` para conexão de outra), trava como nas outras escritas, resposta sem credencial, log sem corpo. Testes de integração: papel, isolamento, token ausente de toda resposta e de todo erro, nome repetido, limite, chave inválida.
9. **Web** (`features/connections/`): lista, formulário (React Hook Form + schema do shared), confirmação de remover, estados vazio/carregando/erro, somente leitura para membro, botão "Testar" desativado. Nome da plataforma vem da API.
10. **e2e e 375px**: admin cadastra e remove; membro não vê ações; teclado completo; screenshots em `test-results/homologacao/`.
11. **Portões**, um por vez; revisor.

### Riscos
- Cifra e SSRF são o coração de segurança da fase: o revisor recebe os dois como foco explícito.
- Resolver DNS no cadastro não basta contra troca de IP depois (DNS rebinding): a história 04 deve **reconferir o IP em cada chamada** (um `safeFetch` único). Fica registrado no plano da 04.
- Perder `CONNECTION_ENCRYPTION_KEY` invalida todas as conexões; documentar em `docs/operacao/`.

### Registro para as seguintes
- 03: projeto escolhe conexão, `Service.repository` estruturado, regex por plataforma, recusa de remover conexão em uso.
- 04/05: `validateCredential` real, `safeFetch`, disjuntor, estado `rate_limited`.
- Infra (Docker): incluir as variáveis de cifra no compose e no cofre de segredos.
