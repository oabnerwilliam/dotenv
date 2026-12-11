# Backlog — visão geral

**Atualizado em:** 2026-12-11 · **Fonte da verdade do estado:** a linha `**Estado:**` de cada arquivo de história. Esta página resume; se houver divergência, vale o arquivo da história (e esta página deve ser corrigida).

## Como as pastas se chamam

Aqui as pastas são chamadas de **trilhas**. Cada trilha reúne histórias de um mesmo tipo de trabalho:

| Trilha | Pasta | O que é | Numeração e branch |
|---|---|---|---|
| **Fase** | `fase-1/`, `fase-2/` | Um marco do produto, com spec própria. As histórias entregam funcionalidade nova. | `NN` (recomeça a cada fase); `feat/f2-NN-slug` |
| **Manutenção** (chore) | `chore/` | Ajustes, correções e processo, sem spec própria. Cada item é pequeno e de ordem livre. | `NN`; `chore/…` ou `fix/…` |
| **Iniciativa** | `navegacao/` | Um tema que atravessa várias telas, dividido em histórias **sequenciais**, com spec própria. | `NN`; `feat/nav-NN-slug` |

Também há [`pendencias.md`](pendencias.md): sugestões e limites conhecidos que ainda não viraram história.

## Estados usados

| Estado | Significa |
|---|---|
| **concluída** | Mergeada na `main`. |
| **a implementar** | Plano aprovado; espera a vez. |
| **plano completo, aguardando aprovação** | Plano escrito; falta o aval do usuário. |
| **a planejar** | Só há o esqueleto de planejamento (abaixo); o plano é escrito quando chegar a vez. |

### Esqueleto de planejamento

É a história registrada antes de ter plano: guarda o que já foi decidido para não se perder, sem fingir que está pronta para implementar. Estado **a planejar**. Tem:

- **Cabeçalho:** estado, branch, dependências, trechos da spec e se há tela nova ou alterada, e a data da decisão (e de onde veio: pendência, pedido do usuário, outra história).
- A frase "Esqueleto de planejamento. O plano é escrito quando chegar a vez da história."
- **A história** em uma frase ("Como …, quero …, para …").
- **Direção** ou **Decisões**: o que o usuário já decidiu, com data.
- **A ver no planejamento:** as perguntas em aberto e os pontos de contato com outras histórias.

Não tem tarefas, testes detalhados nem critérios de aceite fechados: isso entra no planejamento (passo 1 do fluxo no `CLAUDE.md`), que confere o esqueleto contra o código e a spec da época, completa o plano e o leva à aprovação. Quando uma pendência vira esqueleto, a linha sai de `pendencias.md`.

## Resumo

| Trilha | Concluídas | A implementar | Em planejamento | Total |
|---|---|---|---|---|
| Fase 1 | 20 | 0 | 0 | 21 (a 12 foi substituída pela infra em VPS) |
| Fase 2 | 15 | 2 | 10 | 27 (a 18 não existe) |
| Manutenção | 8 | 3 | 2 | 13 |
| Navegação | 0 | 0 | 4 (1 com plano completo) | 4 |

Neste momento nada está em desenvolvimento: a `main` está limpa, e o que não está concluído espera a vez.

---

## Fase 2 — integrações e neutralidade de plataforma

[Pasta](fase-2/) · [Índice da fase](fase-2/README.md) · Spec: [fase 2](../superpowers/specs/2026-12-01-env-fase2-design.md)

**Concluídas (15):**

| # | História |
|---|---|
| 01 | Neutralização do modelo e da interface |
| 02 | Conexões da equipe |
| 03 | Projeto e serviço usam as conexões |
| 04 | Consistência de branches com base neutra |
| 05 | Aviso do pipeline |
| 06 | Adaptador GitHub (conexão e listas) |
| 07 | Leitura de deploys do GitHub (consulta periódica) |
| 08 | Adaptador Jira (tarefas) |
| 09 | Importação de serviços e ambientes |
| 10 | Aplicar observações ao ambiente |
| 11 | Ticket vindo do gerenciador |
| 12 | Estado do PR/MR e Regras |
| 19 | Ticket pela branch deployada |
| 20 | Dev pelo ticket e combobox de Dev e QA |
| 24 | Leituras das conexões (código e tarefas, em abas) |

**Faltam (12):**

| # | História | Estado |
|---|---|---|
| [23](fase-2/23-ligar-observacoes-guardadas.md) | Ligar deploys guardados a ambientes e serviços novos | a implementar |
| [21](fase-2/21-botao-usar.md) | Botão "Usar" no drawer | a planejar |
| [25](fase-2/25-deploy-em-ambiente-reservado.md) | Deploy em ambiente reservado vira aviso (depois da 21) | a planejar |
| [26](fase-2/26-liga-desliga-das-automacoes.md) | Liga/desliga das automações por projeto | a implementar |
| [27](fase-2/27-identidade-e-atribuir-a-mim.md) | Identidade do membro nas plataformas e "atribuir a mim" | a planejar |
| [28](fase-2/28-atualizar-board-roda-leituras.md) | "Atualizar o board" roda as leituras e a regra do merge (admin) | a planejar |
| [22](fase-2/22-varias-branches-base.md) | Várias branches base por serviço | a planejar |
| [13](fase-2/13-sync-na-interface.md) | Sync na interface (indicadores no board e no drawer) | a planejar |
| [14](fase-2/14-adaptador-gitlab.md) | Adaptador GitLab | a planejar |
| [15](fase-2/15-adaptador-azure-devops.md) | Adaptador Azure DevOps | a planejar |
| [16](fase-2/16-adaptador-bitbucket.md) | Adaptador Bitbucket | a planejar |
| [17](fase-2/17-adaptador-taiga.md) | Adaptador Taiga | a planejar |

Depois da fase 2 vem a publicação em VPS com Docker ([spec da infra](../superpowers/specs/2026-12-01-infra-vps-design.md)), que substituiu a antiga história 12 da fase 1.

---

## Manutenção (chore)

[Pasta](chore/)

**Concluídas (8):** 01 Portões locais recortados · 02 Limpeza de pendências · 03 Trecho do GitHub Actions usa a action `notify-deploy` · 04 Action v2 (só a base do .env) · 05 `safeFetch` cancelável e reserva pela hora do banco · 12 Deploy na branch base não marca o ambiente "em uso" ([PR #99](https://github.com/oabnerwilliam/dotenv/pull/99)) · 07 Redeploy é deploy novo; "mesmo deploy" só dentro da janela ([PR #101](https://github.com/oabnerwilliam/dotenv/pull/101)) · 13 Leitura de redeploy depois de um aviso do mesmo commit ([PR #103](https://github.com/oabnerwilliam/dotenv/pull/103)).

**Faltam (5):**

| # | Item | Tipo | Estado |
|---|---|---|---|
| [11](chore/11-paginacao-dos-deploys-recentes.md) | Paginação dos "Deploys recentes" (5 por página; vem **antes** da nav 02) | chore | a implementar |
| [10](chore/10-sem-resumo-com-um-servico.md) | Sem resumo "1/1 alinhado" quando o ambiente tem um só serviço | chore | a implementar |
| [09](chore/09-ticketsync-reset-no-meio.md) | A consulta de tickets não apaga o pedido de nova leitura (irmã da 08) | fix | a implementar |
| [08](chore/08-titulo-do-ticket-junto-da-chave.md) | Título e status do ticket chegam junto da chave (irmã da 09) | chore | a planejar (rascunho) |
| [06](chore/06-ajustes-de-interface.md) | Ajustes de interface (tabela de deploys, dicas dos campos, cards compactos do board) | chore | a planejar |

---

## Navegação — Configurações em subpáginas, casca fixa, Equipe e menu do usuário

[Pasta](navegacao/) · [Índice](navegacao/README.md) · Spec: [navegação](../superpowers/specs/2026-12-10-navegacao-configuracoes-design.md) (aprovada em 2026-12-10)

Quatro histórias **em sequência** (cada PR depende do anterior):

| # | História | Estado |
|---|---|---|
| [01](navegacao/01-casca-fixa.md) | Casca fixa (menu e nav presos, nav que some e volta) e menu lateral redimensionável | a implementar |
| [02](navegacao/02-configuracoes-em-subpaginas.md) | Configurações em subpáginas, com grupo expansível no menu (depois da chore 11; antes da 24) | a planejar |
| [03](navegacao/03-grupo-equipe.md) | Grupo Equipe no rodapé do menu e página Visão geral | a planejar |
| [04](navegacao/04-menu-do-usuario.md) | Avatar e menu do usuário (sai Membros, Conexões e Configurações do dropdown) | a planejar |

---

## Fase 1 — fundação (concluída)

[Pasta](fase-1/) · 20 das 21 histórias concluídas: monorepo, base visual, login e equipe, membros e convites, projetos e navegação, configurações, board e drawer, editar, reservar, bloquear, histórico, ajustes, erros e estados, religar membro, troca de e-mail e de conta, conflito nas Configurações e avisos de falha. A 12 (Publicação) foi substituída pela infra em VPS.

---

## Ordem sugerida entre as trilhas

Não é uma regra, só o que as dependências já pedem:

1. **Manutenção** que corrige comportamento hoje (09, 10), a **chore 11** (paginação) e a **fase 2, 28** (o botão do board que roda a regra do merge, sem depender da navegação).
2. **Navegação 01 a 02** (depende da chore 11).
3. **Fase 2, 24** (depois da nav 02, que muda o caminho do painel) e a **23**.
4. **Navegação 03 e 04**.
5. **Fase 2, 21 e 22**, depois **25** (usa o "Usar" da 21), **26** e **27** (depois da nav 04), e então **13** e os adaptadores **14 a 17**, quando uma equipe pedir.

## Como manter esta página

Ao fechar uma história: trocar a linha `**Estado:**` no arquivo dela, atualizar a tabela da trilha e a linha do **Resumo** aqui, e o índice da trilha (`fase-2/README.md` ou `navegacao/README.md`).
