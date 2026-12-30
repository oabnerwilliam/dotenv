# Chore 24 — Explicar os campos de ambiente e de serviço

**Estado:** a planejar · **Só front** · **Branch:** `chore/f2-campos-de-ambiente-e-servico` · **Depende de:** nada · **Tela:** alterada (modais de serviço e de ambiente, em Configurações) · Pedido do usuário, 2026-12-26.

Esqueleto de planejamento. O plano é escrito quando chegar a vez da história.

**História:** Como admin que cadastra serviços e ambientes, quero entender para que serve cada campo e quais não se aplicam agora, para preencher sem adivinhar.

## Direção

Do usuário, em 2026-12-26:

- Explicar melhor os campos na criação de ambientes e de serviços.
- Em serviços, **considerar** desativar o endereço e o caminho do repositório sem conexão de código ou sem repositório escolhido.

## Como está hoje

- `features/settings/components/ServiceModal.tsx` e `EnvironmentModal.tsx`.
- Sem conexão de código, os dois campos do repositório **já são** `readOnly`, mas não há estilo de `readOnly` no front: parecem editáveis (lido no código, não conferido no navegador). O motivo aparece só na dica do caminho. O problema pode ser apenas visual.

## A ver no planejamento

- Com conexão e sem escolher da lista, desativar impediria digitar o caminho quando a lista falha ou vem cortada (mais de 500 repositórios). Decidir com o usuário.
- A [onboarding 01](../onboarding/01-textos-e-dicas.md) já prevê textos de abertura e o "?" de serviço, ambiente, branch base e ambiente no pipeline, mas não uma dica para cada campo: as dicas entram nela ou ficam aqui?
- Parente da [chore 06](06-ajustes-de-interface.md) (dicas dos campos): ver o que se sobrepõe.
