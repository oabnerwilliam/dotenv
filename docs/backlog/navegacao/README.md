# Navegação — casca fixa, menu do projeto, Configurações em subpáginas, grupo Equipe e menu do usuário

Specs (aprovadas em 2026-12-10):
- [2026-12-10-navegacao-configuracoes-design.md](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md): casca, Configurações, Equipe e avatar (01 a 04).
- [2026-12-10-menu-do-projeto-design.md](../../superpowers/specs/2026-12-10-menu-do-projeto-design.md): o menu lateral deixa de listar projetos e vira o menu do projeto; trocar e criar projeto pelo select da nav (05).

Esta pasta é separada das fases 1 e 2 e das chores: é uma reorganização da navegação que atravessa telas de várias histórias. As histórias são **sequenciais** (cada PR depende do anterior) e seguem a **ordem da tabela**, não a do número: a 05 entrou depois e é feita antes da 02, para que as 02 e 03 já nasçam sobre o menu do projeto. O rodapé da equipe (03) precisa existir antes de Membros e Conexões saírem do dropdown (04).

Numeração própria (`NN-slug.md`). Branch `feat/nav-NN-slug` e PR `feat(nav): …` (regra no `CLAUDE.md`, "Git e GitHub").

| Ordem | História | Estado |
|---|---|---|
| 1 | [01 Casca fixa e menu lateral redimensionável](01-casca-fixa.md) | concluída |
| 2 | [05 Menu lateral como menu do projeto](05-menu-do-projeto.md) | concluída |
| 3 | [02 Configurações em subpáginas](02-configuracoes-em-subpaginas.md) | concluída |
| 4 | [03 Grupo Equipe no rodapé do menu](03-grupo-equipe.md) | concluída |
| 5 | [04 Avatar e menu do usuário](04-menu-do-usuario.md) | a planejar |

## Relação com outras histórias

- **Chore 11** (paginação dos deploys): feita **depois** da 02 (decisão do usuário, 2026-12-10; antes era antes), ainda a implementar. O parâmetro `?avisos=` fica na subpágina "Aviso do pipeline" (`/configuracoes/aviso-do-pipeline`).
- **História 24** (leituras das conexões): feita **depois** da 02, já concluída; o painel está em `/configuracoes/leituras`.
- **Fase 2, 27** (identidade e "atribuir a mim"): depende da 04 (menu do usuário).
- **Ordem de execução:** a 04 é a posição 3 da fila de [próximas tarefas](../README.md#próximas-tarefas).
- Pendência registrada em [`../pendencias.md`](../pendencias.md): tela de configurações do usuário.
