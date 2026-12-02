# Pendências

Sugestões e limites conhecidos que valem a pena e ainda não têm história. Regras em `CLAUDE.md`, "Destino das sugestões".

Cada linha sai daqui quando é movida para uma história, corrigida ou descartada.

## Abertas

Na revisão de 2026-12-01, as anteriores viraram as histórias 18 a 21.

| Origem | Pendência | Onde |
|---|---|---|
| Decisão do usuário, 2026-12-01 | Serviço na própria branch base passa a ser neutro na consistência: três serviços no mesmo ticket e um na `main` devem dar `✓ 4/4`; só dois tickets diferentes no mesmo ambiente divergem. Hoje o algoritmo põe quem está na base num grupo à parte e o marca como divergente (decisão D2 da história 07). Spec já atualizada (seção "Consistência de branches"). Falta ajustar `analisarBranches` (`naBase` deixa de ser critério de grupo e passa a ficar fora da conta de divergentes), os testes de `packages/shared` e conferir o texto do drawer e do card. | `packages/shared/src/consistency.ts`, `docs/backlog/fase-1/07-board-e-drawer.md` (D2) |

## Precisam de decisão

| Origem | Pendência | Onde |
|---|---|---|
| Regra da base neutra | Duas branches de feature sem ticket e com nomes diferentes (`feat/frete` e `feat/cep`) continuam divergentes, como hoje? Foi o que a spec deixou, mas o usuário só falou de tickets diferentes. | `packages/shared/src/consistency.ts` |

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
