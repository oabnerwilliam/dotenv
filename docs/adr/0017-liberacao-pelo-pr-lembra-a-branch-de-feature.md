# ADR 0017 — A liberação pelo PR lembra a branch de feature de cada serviço

**Estado:** aceita (história 28 da fase 2) · **Data:** 2026-12-23 · **Decidido pelo usuário**

## Contexto
A liberação pelo PR mesclado (história 12) pergunta pelo PR da branch que o ambiente mostra em cada serviço, e pula o serviço que está na branch base. Quando o pipeline reimplanta a base no ambiente depois do merge, o deploy troca a branch visível, não sobra branch para perguntar e o ambiente fica "em uso" até alguém liberar à mão.

## Decisão
- Cada serviço de um ambiente guarda, além da branch visível, a **última branch fora da base que um deploy colocou ali** (`environment_services.feature_branch`).
- A regra do merge usa a branch visível quando ela está fora da base. Quando a visível é a base e **veio de um deploy**, usa a lembrada. Branch base digitada à mão vale como está: não há lembrança.
- O ambiente só é liberado quando **todos** os PRs conferidos (de branches visíveis ou lembradas) foram mesclados na base, depois de o ambiente entrar em uso. Na dúvida, não libera.
- A lembrança é apagada quando o ambiente fica livre, por qualquer caminho (inclusive desbloquear um que estava livre), e quando um deploy da base chega a um ambiente livre sem reserva nem bloqueio.
- Na conferência pedida pelo admin, os deploys são lidos **antes** da regra do merge, e ela não roda se eles não foram lidos.

## Alternativas
- **Procurar no histórico de observações de deploy:** não exige migração, mas o histórico é cortado em 500 registros por fonte e não diz com segurança se um deploy é deste uso do ambiente ou de um anterior (deploys de serviços diferentes podem ser lidos fora de ordem).
- **Lembrar só quando todos os serviços voltaram para a base:** liberaria mais, ignorando um serviço que voltou sem merge enquanto outro foi mesclado. Recusada: pode liberar trabalho não mesclado.
- **Só avisar na tela:** não resolve a liberação.

## Riscos e limites
- **Teste da base depois do merge:** se o time mescla e testa a base no mesmo ambiente, ele é liberado durante o teste (ticket, Dev e QA são limpos; o Histórico guarda o evento). Aceito pelo usuário.
- **Teste descartado:** um serviço que voltou para a base sem merge segura o ambiente até alguém liberar à mão. É mais conservador que a regra anterior, que o ignorava.
- **Ambientes já parados** antes desta mudança não têm lembrança: continuam até a liberação manual ou um deploy novo de feature.
- A lembrança guarda só a última branch de cada serviço.
- **Conferência automática:** ela não lê os deploys antes (merge a cada 60 s, deploys a cada 5 min). Um deploy de feature ainda não lido pode ser liberado pelo PR da branch anterior. Registrado em [pendências](../backlog/pendencias.md).
- A [história 22](../backlog/fase-2/22-varias-branches-base.md) (várias branches base) precisa conferir a lembrada contra a lista de bases.
