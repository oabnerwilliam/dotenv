# ADR 0013 — Equipes abertas: uma equipe por pessoa, entrada por consentimento

**Estado:** aceita (fase 4, história 01a; decisões de 2026-12-15) · **Data:** 2026-12-15 · **Spec:** [fase 4](../superpowers/specs/2026-12-15-env-fase4-design.md)

## Contexto

O app foi desenhado para uma equipe só, fechada por convite (índice `teams_singleton_key`, `OWNER_EMAIL`, convite aceito sozinho no primeiro `GET /me`). A auditoria de 2026-12-15 mostrou que as consultas já separam as equipes, mas o banco não impõe a separação (RLS sem política, sem chave estrangeira composta), e que três pontos supõem uma equipe só: o `TeamGuard`, o `GET /me` e o aceite de convite.

## Decisões

1. **Uma equipe por pessoa continua.** A unicidade de `memberships.user_id` fica. O `TeamGuard` e o `GET /me` seguem lendo o único vínculo; nenhum cabeçalho ou URL escolhe a equipe. Remover a unicidade exigiria escolha explícita e validada da equipe a cada requisição, e fica fora desta fase.
2. **Ninguém entra numa equipe sem consentir e sem ser aceito.** O convite deixa de virar vínculo sozinho: a pessoa aceita ou recusa. O pedido de entrada só vira vínculo quando um admin aprova (e escolhe o papel). Isso fecha o risco de um desconhecido puxar alguém para a equipe dele.
3. **A equipe nasce oculta da busca.** `discoverable` é falso por padrão; um admin libera. A busca devolve só nome e endereço, com mínimo de letras e limite.
4. **A abertura tem chave e limite.** `OPEN_TEAMS` (desligada por padrão) e `TEAM_CREATION_LIMIT` por conta (3). Com a chave desligada o comportamento de hoje se mantém.
5. **O `GET /me` separa quem pode escolher de quem não pode nada.** `no_team` (e-mail verificado, sem equipe, com `canCreateTeam` calculado no servidor) leva à tela de escolha; `email_unverified` (o Google não confirmou o e-mail) leva à tela de sem acesso, sem opção nenhuma. Um estado só para os dois obrigaria o front a adivinhar o que oferecer.
6. **A separação continua no código, agora com testes que a provam** (duas equipes em cada rota de negócio, em cada sincronizador e na ingestão). Chaves estrangeiras compostas e RLS com política ficam como evolução, não como pré-requisito.

## Alternativas descartadas

- **Várias equipes por pessoa:** exige seletor de equipe, escolha validada por requisição e revisão de todo o isolamento. Muito maior e mais arriscado.
- **Manter o aceite automático de convites:** um admin de qualquer equipe puxaria qualquer e-mail para a sua. Inaceitável com desconhecidos.
- **Equipes visíveis por padrão:** expõe nomes sem a equipe ter pedido.
- **Aprovação automática por domínio de e-mail:** dá poder a quem controla o domínio; fica para depois.

## Riscos e limites

- O banco continua sem barreira própria: uma consulta nova que esqueça o filtro vaza entre equipes. A regra "toda consulta filtrada pela equipe, com teste de isolamento" passa a valer com mais peso, e cada história da fase 4 a cumpre.
- Os sincronizadores varrem todas as equipes em fila única; com muitas equipes, uma plataforma lenta atrasa as outras (em `pendencias.md`).
- O endereço (slug) é único no mundo: o 409 "Este endereço já está em uso." do `POST /team` revela a qualquer conta com e-mail verificado que o endereço existe, mesmo o de equipe oculta da busca. Aceito (spec da fase 4): a alternativa seria gerar o endereço sozinho; a sondagem só é possível a quem pode criar equipe (chave ligada ou conta do dono) e conta no limite de requisições.
- A busca por nome permite descobrir equipes liberadas; o limite de requisições reduz a varredura, mas não a impede.
- Mudar de equipe exige sair da atual. "Sair da equipe" foi entregue na 01c (`POST /team/leave`): qualquer membro sai; o último admin com mais gente na equipe precisa promover outro antes (409); quem é o único membro sai e a equipe fica vazia e oculta, com os dados guardados, o endereço ocupado e os convites e pedidos pendentes cancelados.
