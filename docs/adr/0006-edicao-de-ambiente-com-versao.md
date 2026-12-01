# ADR 0006 — Edição de ambiente protegida por versão

**Estado:** proposta (história 08) · **Data:** 2026-12-01

## Contexto
Duas pessoas podem abrir o formulário de edição do mesmo ambiente. Quem salva por último apagaria, sem aviso, o que a outra gravou (spec §6: "Cresce a cada edição dos dados, para recusar quem editou uma versão antiga"). A tabela `environments` já tem a coluna `version`, que nenhuma história incrementava.

## Decisão
- O formulário envia a `version` que viu ao abrir. A API, dentro da transação com o projeto travado (`lockProject`), recusa com 409 `VERSION_CONFLICT` se ela difere da atual, e grava com `updateMany where { id, version }` mais `version: { increment: 1 }`. A segunda conferência é uma defesa: com a trava do projeto, dois envios simultâneos já passam um de cada vez.
- A `version` cresce só quando algo muda. Salvar sem mudança devolve o ambiente atual, sem gravar, sem evento e sem mudar a versão.
- A `version` guarda os dados editáveis do ambiente (uso, ticket, Dev, QA, branches). As histórias de reserva e liberação a incrementam também quando mudam esses dados (expiração e liberação limpam ticket, Dev e QA).
- Versão velha é recusada mesmo que o envio não mude nada: a conferência vem antes da comparação.
- O cadastro do ambiente (nome, tipo, GitHub environment; história 06) não usa a `version` nem gera evento; o conflito dele é da história 19.
- O formulário guarda a `version` da abertura e não a troca quando o board é atualizado em segundo plano.

## Alternativas
- **Última gravação vence:** simples, mas apaga trabalho alheio sem aviso.
- **Comparar um carimbo de data (`updatedAt`):** depende do relógio e de precisão de milissegundos; um inteiro que só cresce não tem esses problemas.
- **Mesclar campo a campo:** exigiria saber o que cada pessoa quis mudar; é mais complexo do que a história pede.

## Riscos e limites
- A pessoa que perde a disputa precisa recarregar e refazer a edição; o formulário mantém o digitado até ela decidir.
- Um conflito só é percebido ao salvar.
