# 01b — Tela de escolha e criar equipe aberta

**Estado:** a planejar · **Branch:** `feat/f4-01b-criar-equipe-aberta` · **Depende de:** 01a · **Spec:** [fase 4](../../superpowers/specs/2026-12-15-env-fase4-design.md) · **ADR:** [0013](../../adr/0013-equipes-abertas.md) · **Tela:** nova · **Parte da:** [01](01-entrar-ou-criar-equipe.md)

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

Como pessoa que entrou com o Google e não tem equipe, quero escolher entre entrar em uma equipe e criar a minha, e criar a minha, para usar o app sem ser o dono dele nem ter sido convidada.

## Direção (spec da fase 4)

- Tela de escolha no lugar de "Crie a equipe" e "Você não tem acesso a esta equipe". "Entrar em equipe" fica sem destino até a 01c (mensagem explicando).
- Migração: sai `teams.singleton` e o índice; entram `discoverable` (falso) e `createdById`.
- `GET /me`: um só estado `no_team`.
- `POST /team` aberto a quem não tem equipe, com `OPEN_TEAMS` (desligada por padrão; `OWNER_EMAIL` continua criando a primeira equipe) e `TEAM_CREATION_LIMIT`.
- Conflito de slug de equipe vira 409 no campo.
- **Antes de entregar:** fechar as cinco lacunas de teste de isolamento da spec.
- A chave `OPEN_TEAMS` **não liga em produção** antes da 01c, por trava no código: `config/env.ts` recusa iniciar com ela ligada e `NODE_ENV=production`.
- Toda rota nova exige e-mail verificado (spec, anti-objetivos).

## A ver no planejamento

- Tudo o que a spec lista em "Para planejar a 01b" (decidido e a decidir). Limite padrão: 3, decidido. O Google em produção é pendência do usuário e não bloqueia esta história.
- Tela de escolha: ler `docs/design/` e criar o HTML em `docs/design/screens/`.
- Onde mora a verificação do limite (consulta por `createdById`, dentro da transação travada).
