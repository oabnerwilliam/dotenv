# Navegação — casca fixa, Configurações em subpáginas, grupo Equipe e menu do usuário

Spec: [2026-12-10-navegacao-configuracoes-design.md](../../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md) (aprovada em 2026-12-10).

Esta pasta é separada das fases 1 e 2 e das chores: é uma reorganização da navegação que atravessa telas de várias histórias. As quatro histórias são **sequenciais** (cada PR depende do anterior) e a ordem importa: o rodapé da equipe (03) precisa existir antes de Membros e Conexões saírem do dropdown (04).

Numeração própria (`NN-slug.md`). Branch `feat/f2-navNN-slug` e PR `feat(fase 2): …` (decisão minha: a pasta é nova, mas o trabalho acontece durante a fase 2).

| História | Estado |
|---|---|
| [01 Casca fixa e menu lateral redimensionável](01-casca-fixa.md) | plano completo, aguardando aprovação |
| [02 Configurações em subpáginas](02-configuracoes-em-subpaginas.md) | a planejar |
| [03 Grupo Equipe no rodapé do menu](03-grupo-equipe.md) | a planejar |
| [04 Avatar e menu do usuário](04-menu-do-usuario.md) | a planejar |

## Relação com outras histórias

- **Chore 11** (paginação dos deploys): fazer **antes** da 02. O parâmetro `?avisos=` fica na subpágina "Aviso do pipeline".
- **História 24** (leituras das conexões): fazer **depois** da 02. O plano dela precisa trocar o caminho e o nome do painel (`/configuracoes/leituras`); o `?leitura=` continua.
- Pendência registrada em [`../pendencias.md`](../pendencias.md): tela de configurações do usuário.
