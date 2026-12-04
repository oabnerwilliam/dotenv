# 03 — Projeto e serviço usam as conexões

**Estado:** concluída · **Depende de:** 02 · **Spec:** fase 2, §5.2, §6 (linhas `Service.repository` e regex do ticket), §7 (Projeto, Serviços) · **Tela:** alterada (Configurações > Projeto, Serviços, Regras)

Como admin, quero escolher para cada projeto a conexão de código e a de tarefas, apontar cada serviço para um repositório dessa conexão e ter o padrão do ticket sugerido pela plataforma de tarefas, para o .env saber de onde ler quando os adaptadores chegarem.

## Decisões do usuário (2026-12-04)
1. **Repositório**: sem adaptador para listar repositórios, o admin **digita o caminho** do repositório (e, se quiser, o endereço). A lista para escolher vem com a história 04; o dado guardado não muda.
2. **Padrão do ticket**: o registro traz o padrão de cada plataforma de tarefas; a tela de Regras **sugere** ("Usar o padrão da plataforma"), nunca troca sozinha.

## Critérios de aceite
- [ ] Projeto guarda no máximo uma conexão de código e uma de tarefas (`codeConnectionId`, `trackerConnectionId`, anuláveis). Só admin escolhe ou tira; membro vê qual está escolhida (nome e plataforma), nunca credencial.
- [ ] A API só aceita conexão **da própria equipe** (de outra equipe: `NOT_FOUND`, igual a inexistente) e **do tipo certo** (tracker no campo de código: erro de validação em português).
- [ ] Remover uma conexão em uso por algum projeto (inclusive arquivado) é recusado com `CONFLICT`, dizendo quantos projetos a usam; a tela de remoção mostra a mesma mensagem. A garantia é do banco (chave estrangeira sem cascata), não só do código.
- [ ] `Service.repository` (texto livre) vira referência estruturada: `repositoryExternalId` (caminho, até 200 caracteres) e `repositoryUrl` (opcional, `https`, até 300). Sem conexão de código no projeto, o campo fica desativado com a explicação. Mudar ou tirar a conexão de código do projeto **não apaga** os repositórios dos serviços. A tela só trava a edição sem conexão (`readOnly`); a API aceita de propósito, para o dado salvo não se perder. O aviso "conferir" ficou para a história 04, quando o adaptador puder validar o caminho.
- [ ] O registro de provedores ganha `defaultTicketRegex` nas plataformas de tarefas (Jira: `[A-Z]+-\d+`). A API entrega o padrão na lista de provedores e na regra do projeto (`suggestedTicketRegex`, nulo sem conexão de tarefas). Em Regras, botão "Usar o padrão da plataforma" só aparece quando o padrão atual difere do sugerido; o padrão continua editável e validado pelo RE2 como hoje.
- [ ] O núcleo continua sem marca: nome de plataforma só vem do registro (`displayName`); a varredura de marcas segue verde.
- [ ] Tabelas/colunas novas herdam o RLS; teste de isolamento entre equipes; o campo da conexão nunca vaza credencial.
- [ ] Os cinco portões verdes.

## Fora de escopo
- Listar/buscar repositórios na plataforma e validar que o caminho existe: história 04.
- Testar conexão, status do ticket, importação: 04/05+.
- Regra de consistência de branches com base neutra: história 04 do roteiro (pendência).

## Decisões minhas (proposta, corrija se quiser)
1. **Colunas em `Project`**, não tabela `ProjectConnection`: são só duas escolhas fixas (uma por tipo); tabela separada seria YAGNI.
2. **Serviço sem coluna de conexão**: a conexão do serviço é a de código do projeto (spec §5.2). Evita serviço apontando para conexão diferente da do projeto.
3. **Migração sem preservar legado** (não há dados reais, spec §3): `repository` é removida; criam-se as duas colunas novas.
4. **Escolha de conexões fica no painel "Projeto"** das Configurações (dois seletores que **gravam na hora**, sem botão "salvar": decidido na implementação, menos estados), em endpoint próprio `PUT /projects/:project/connections` (admin), sem misturar com renomear.
5. Plataformas de código sem padrão de ticket (`defaultTicketRegex` só em tarefas).

## Plano de implementação
Conferido contra a `main` (`54d6a1d`) por leitura; nada foi executado. Arquivos tocados: `schema.prisma`, `shared/{projects,settings,connections}.ts`, `adapters/{registry,types}.ts`, `projects/`, `project-services/`, `rules/`, `connections.service.ts` (remover), `ProjectPanel`, `ServiceModal`, `ServicesPanel`, `RulesPanel`, `ConnectionRemove`.

1. **Design** (antes do código): painel Projeto com os dois seletores (sem conexão, carregando, erro, somente leitura de membro, sem conexões cadastradas com link para `/equipe/conexoes`); `ServiceModal` com repositório estruturado (desativado sem conexão); Regras com a sugestão; remover conexão em uso. Desktop e 375px, só tokens. Atualizar `SCREENS.md`.
2. **`packages/shared`**: schemas de `projectConnections` (dois ids opcionais, guid), `serviceInput` com `repositoryExternalId`/`repositoryUrl`, `rules` com `suggestedTicketRegex` na resposta, `providerInfo` com `defaultTicketRegex`. Testes.
3. **Banco**: migração (colunas `code_connection_id`, `tracker_connection_id` com FK para `connections` sem cascata e índices; `services`: remove `repository`, adiciona as duas novas). Regenerar o cliente.
4. **Registro**: `defaultTicketRegex` no `ProviderMeta` (Jira). Teste: o padrão do registro passa no `validateTicketRegex`.
5. **API projetos**: `PUT /projects/:project/connections` (admin, trava como as outras escritas, valida equipe e tipo na mesma transação); `GET` devolve as escolhidas (id, nome, plataforma). Testes de integração: papel, isolamento, tipo errado, tirar a conexão.
6. **API conexões**: remover recusa quando em uso (erro de FK também mapeado, para corrida); teste.
7. **API serviços e regras**: novos campos no CRUD; `suggestedTicketRegex` em `GET/PUT rules`. Testes.
8. **Web**: painel Projeto, `ServiceModal`/`ServicesPanel`, `RulesPanel`, aviso na remoção. React Query, React Hook Form, schemas do shared; testes de comportamento.
9. **e2e e 375px**: admin escolhe conexões, preenche repositório, usa o padrão sugerido; membro só vê; remover em uso é recusado; teclado completo; screenshots em `test-results/homologacao/`.
10. **Portões**, um por vez; `revisor`.

### Riscos
- Corrida entre "remover conexão" e "escolher conexão": a FK do banco decide; a API traduz o erro.
- Mudar a conexão de código deixa repositórios de serviços que talvez não existam na nova: aviso "conferir", sem apagar.

## Conclusão em 2026-12-04
Portões verdes. Revisor: primeiro parecer REPROVADO (varredura de marcas vermelha por um `'github'` no SQL do e2e); corrigido.

**Destinos das sugestões**
- Corrigido no PR: id neutro no e2e; o mapeamento de `P2003` ficou só na remoção; teste de que a API aceita repositório sem conexão (decisão consciente).
- Registrado em `docs/backlog/pendencias.md` (a história que tocar o código as pega): aviso "conferir" quando a conexão de código muda (precisa do adaptador para validar o caminho); teste que force a corrida entre escolher e remover conexão.
- Descartado: estilo visual mais claro de somente leitura no campo (cosmético; a explicação já aparece na dica).
- Desvio do plano: os seletores gravam na hora, sem botão "salvar".
