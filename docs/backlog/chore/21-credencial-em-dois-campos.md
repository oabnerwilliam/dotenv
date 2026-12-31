# Chore 21 — E-mail e token do gerenciador de tarefas em campos separados

**Estado:** a implementar (plano aprovado em 2026-12-28) · **Branch:** `chore/f2-credencial-em-dois-campos` · **Depende de:** nada · **Spec:** [onboarding](../../superpowers/specs/2026-12-23-onboarding-design.md) (os dois campos foram aprovados nela em 2026-12-23) · **Tela:** alterada (modal de conexão) · **Pedido do usuário em 2026-12-26:** separar e fazer antes da [onboarding 01](../onboarding/01-textos-e-dicas.md)

Como admin que conecta o gerenciador de tarefas, quero um campo para o e-mail e outro para o token, para não montar `email:token` dentro de um campo que esconde o que digito.

## Plano de implementação

> **Para quem executa:** a sessão principal implementa, com TDD; o `revisor` confere no fim. Passos com `- [ ]`.

**Meta:** o modal de conexão mostra os campos que a plataforma pede e junta os valores no `token` de sempre.

**Arquitetura:** o registro de provedores da API diz quais campos cada plataforma pede (`ProviderInfo.credentialFields`); o front não conhece marca. O front junta os valores com `:` e envia `token`, como hoje. Sem mudança no banco, na cifra, nos adaptadores ou no corpo das rotas.

**Tecnologias:** zod (`shared`), NestJS, React, React Hook Form, Vitest, Jest, Playwright.

### Restrições globais

- Nome de plataforma só em `apps/api/src/adapters/` (`neutralidade.test.ts` varre também `docs/design`).
- Sem migração: o que é guardado continua sendo um texto cifrado (`email:token` na plataforma de tarefas).
- Alvos ≥ 44px, só tokens, teclado completo, 375px, pt-BR.
- A API nunca devolve a credencial: ao editar, o e-mail não vem preenchido (limite aceito pelo usuário).

### Foco da revisão

1. O gerenciador de senhas do navegador preenche o e-mail de login no "E-mail da conta" (tarefa 3).
2. A API recusa o `token` (`fields.token`): a mensagem precisa aparecer num campo que existe, com o foco nele (tarefa 3).
3. Valor colado com espaço ou quebra de linha nas pontas funciona; espaço no meio marca o campo certo (tarefa 3).
4. Dois-pontos no e-mail quebraria a separação: é recusado no próprio campo (tarefa 3).
5. Trocar de plataforma depois de digitar não leva o valor para o campo novo (tarefa 3).

Limite aceito: quem colar o formato antigo `email:token` no campo do token salva a conexão, e o "Testar" responde "Token inválido".

### Tarefa 1 — Telas

- [ ] Criar `docs/design/screens/App-Conexao-Dois-Campos.html` (desktop e 375px): nova conexão de tarefas vazia, erro num dos campos, edição com os dois em branco e foco. Só componentes e tokens existentes; plataforma fictícia.
- [ ] Atualizar `docs/design/docs/SCREENS.md`, "Conexões da equipe": o artboard novo e a linha "Campos" (a plataforma diz quais campos de credencial mostrar).
- [ ] Commit: `docs(design): e-mail e token em campos separados`

### Tarefa 2 — Contrato e registro

**Arquivos:** `packages/shared/src/connections.ts`, `apps/api/src/adapters/types.ts` (`ProviderMeta`), `apps/api/src/adapters/registry.ts`, `apps/api/test/support/fake-providers.ts`, `apps/api/src/pipeline-notice/__tests__/ingest-auth.service.spec.ts`, `apps/web/src/test/connections.ts`. Teste: `packages/shared/src/__tests__/connections.test.ts`.

**Produz** (a onboarding 01 reaproveita):

```ts
credentialFieldSchema = z.object({ name: z.string(), label: z.string(), secret: z.boolean() });
type CredentialField = z.infer<typeof credentialFieldSchema>;
// em providerInfoSchema: credentialFields: z.array(credentialFieldSchema).min(1)

// Um campo: o valor aparado. Vários: aparados e juntados com ':'.
// Todos vazios: ''. Só alguns vazios: null.
joinCredential(values: readonly string[]): string | null
```

**Registro:** plataforma de código, um campo `token` "Token de acesso", secreto. Gerenciador de tarefas, `email` "E-mail da conta" (visível) e `token` "Token de API" (secreto); o `tokenHint` dele vira "O token tem as permissões da conta." (a onboarding 01 remove o `tokenHint`). Nos fixtures, `plataforma_b` (web) e `falsa_tarefas` (API) passam a ter os dois campos; as demais, um.

- [ ] Testes (falhando): `joinCredential(['  a@acme.example\n', ' x ']) === 'a@acme.example:x'`; `['', ''] → ''`; `['a', ''] → null`; `[' t '] → 't'`; o schema recusa `credentialFields: []`.
- [ ] Implementar; `pnpm --filter @env/shared test` e `pnpm typecheck` em PASS.
- [ ] Commit: `feat(shared): campos da credencial por plataforma`

### Tarefa 3 — Modal de conexão

**Arquivos:** em `apps/web/src/features/connections/`: `components/ConnectionModal.tsx`, `hooks/useConnectionModal.ts`, `utils/functions.ts` (`tokenFieldHint`) e `utils/constants.ts` (`CONNECTION_FIELDS`, a ordem do foco); criar `components/CredentialFields.tsx` (no padrão do [ADR 0019](../../adr/0019-padrao-de-arquitetura-do-web.md)). Teste: `ui/__tests__/ConnectionsPage.test.tsx`.

**Consome:** `ProviderInfo.credentialFields`, `joinCredential`. O envio continua `{ …, token }`.

Decisões:

- Sem plataforma escolhida (ou fora do registro), vale o campo único "Token de acesso".
- Um campo só: nada muda, nem os rótulos ("Token de acesso" e "Novo token (opcional)") nem as mensagens.
- Vários campos: os rótulos vêm da plataforma; a dica do token fica no último. Ao editar, a dica é "Deixe os dois campos em branco para manter o token salvo." seguida do `tokenHint`.
- Erros com vários campos, no campo em questão:

| Situação | Mensagem |
|---|---|
| Criar, campo vazio | "Preencha este campo." |
| Editar, só um preenchido (no vazio) | "Preencha os dois campos ou deixe os dois em branco." |
| Espaço ou caractere fora do ASCII visível no meio do valor | "Este campo tem espaços ou caracteres que não são permitidos." |
| Dois-pontos num campo que não é o último | "Este campo não aceita dois-pontos." |

- Erro `token` (do schema ou da API, como o de tamanho) aparece no último campo, que recebe o foco.
- Campo visível: `autocomplete="off"`, `inputMode="email"`, fonte mono. Campo secreto: como o token hoje (`type="password"`, `autocomplete="new-password"`).
- Trocar o tipo ou a plataforma limpa os campos.

- [ ] Testes (falhando): os dois campos viram `token: 'a@acme.example:x'`; editar com os dois vazios não manda `token`; cada linha da tabela mostra a mensagem e não envia; `fields.token` da API aparece no último campo e o foca; trocar de plataforma limpa; atributos dos dois campos. Ajustar o teste de edição de "Tarefas do Atlas", que hoje procura "Novo token (opcional)".
- [ ] Implementar; `pnpm --filter @env/web test connections` em PASS.
- [ ] Commit: `feat(web): e-mail e token em campos separados`

### Tarefa 4 — Ponta a ponta e entrega

- [ ] `e2e/connections.spec.ts`: criar uma conexão de tarefas pelos dois campos (endereço base `https://example.com`, que precisa resolver), passar o axe e conferir que nem o e-mail nem o token aparecem em claro no banco.
- [ ] `pnpm gates e2e/connections.spec.ts`; navegador em desktop e 375px, só teclado, capturas em `test-results/homologacao/`.
- [ ] Revisor, backlog e PR.

## Descartado

- Um campo só, que mostra o e-mail e esconde o resto: o campo de senha do navegador não faz isso.
