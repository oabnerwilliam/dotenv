# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

Na revisão de 2026-12-01, as anteriores viraram as histórias 18 a 21.

| Origem | Pendência | Onde |
|---|---|---|
| Decisão do usuário, 2026-12-01 | Serviço na própria branch base passa a ser neutro na consistência: três serviços no mesmo ticket e um na `main` devem dar `✓ 4/4`; só dois tickets diferentes no mesmo ambiente divergem. Hoje o algoritmo põe quem está na base num grupo à parte e o marca como divergente (decisão D2 da história 07). Spec já atualizada (seção "Consistência de branches"). Falta ajustar `analisarBranches` (`naBase` deixa de ser critério de grupo e passa a ficar fora da conta de divergentes), os testes de `packages/shared` e conferir o texto do drawer e do card. Decisão do usuário (2026-12-01): duas branches de feature com nomes diferentes e sem ticket em comum (`feat/frete` e `feat/cep`) **continuam divergentes**; a base só é neutra diante de uma branch com nome próprio (com ou sem ticket). Precisa de teste para esse caso. | `packages/shared/src/consistency.ts`, `docs/backlog/fase-1/07-board-e-drawer.md` (D2) |
| História 03 da fase 2, 2026-12-04 | Aviso "conferir" nos serviços quando a conexão de código do projeto muda ou é tirada (os repositórios ficam salvos, mas podem não existir na nova conexão). Precisa do adaptador de código para validar o caminho. | Adaptador de código (primeira história que lê repositórios) |
| História 03 da fase 2, 2026-12-04 | Teste de integração que force a corrida entre escolher a conexão no projeto e removê-la (a FK decide; hoje só o caminho feliz e a checagem prévia são testados). | `apps/api/test/project-connections.int-spec.ts`, na próxima história que mexer nas conexões |

## Precisam de decisão

| Origem | Pendência | Onde |
|---|---|---|
| Decisão do usuário, 2026-12-04 | Dar regras aos tipos de ambiente (interno, externo, base), hoje só rótulos. Candidata natural: avisar quando um ambiente **base** tem serviço fora da branch principal (a fase 2 já sabe a branch base de cada serviço). Só vira história quando o usuário decidir quais regras quer. | Spec da fase 1, §6 ("Tipo do ambiente") |

## Descartadas das revisões antigas (PRs #3 a #11)

Para consulta; reabrir se incomodar.

| Origem | Sugestão | Motivo |
|---|---|---|
| #5 | `EnvName` poucos pixels mais alto que nas telas | cosmético |
| #5 | Corpo do modal pequeno em tela muito baixa; duplo clique abre e fecha a camada | caso raro |
| #5 | CSS de produção com classes usadas só na vitrine | sem efeito para quem usa |
| #9 | Novas tentativas atrasam a faixa de erro em alguns segundos | comportamento intencional |
| #10 | Corrida ao arquivar leva a "não encontrado"; lista até 30 s desatualizada entre abas | caso raro, se corrige sozinho |
| #10 | "Voltar" do navegador muda a página por trás de "Novo projeto" | caso raro |
| #10 | Menu continua aberto depois de navegar em tela estreita | decisão D3 da história 05 |
| #11 | Enter duas vezes no botão principal fecha o modal | caso raro |
| #11 | Pessoa removida vê o board em cache até a próxima chamada | a API recusa as ações; o board da 07 atualiza a cada 30 s |
