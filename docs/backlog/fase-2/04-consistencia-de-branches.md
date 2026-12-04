# 04 — Consistência de branches com base neutra

**Estado:** em andamento · **Depende de:** nenhuma · **Spec:** fase 2, §8 ("Consistência de branches"); fase 1, §7 · **Tela:** nenhuma (só confere o texto do card e do drawer) · **Origem:** `pendencias.md` (decisão do usuário, 2026-12-01)

Como pessoa da equipe, quero que um serviço na própria branch base (`main`, `master`...) não conte como divergente, para o ambiente com três serviços no mesmo ticket e um na `main` aparecer como `✓ 4/4`.

## Decisões do usuário

1. (2026-12-01) Quem está na própria base é **neutro**: nunca diverge e conta como alinhado.
2. (2026-12-01) Duas branches de feature com nomes diferentes e sem ticket em comum (`feat/frete` e `feat/cep`) **continuam divergentes**.
3. (2026-12-04) `principal` é o primeiro serviço **numa branch com nome próprio**, para o aviso citar a feature e nunca a `main`. Se todos estão na base, é o primeiro pela ordem.

## Critérios de aceite

- [ ] Três serviços no mesmo ticket e um na `main`: `alinhados 4/4`, sem divergentes.
- [ ] Todos nas próprias bases (mesmo com `main` e `master` misturadas): tudo alinhado.
- [ ] Uma feature e dois na base: tudo alinhado, e o `principal` é a feature.
- [ ] `feat/frete` e `feat/cep` (sem ticket em comum) com um serviço na base: os dois de feature continuam divergindo entre si; o da base fica alinhado.
- [ ] Dois tickets diferentes no mesmo ambiente continuam divergindo (o desempate de hoje não muda).
- [ ] Serviço sem branch continua fora do total.
- [ ] O aviso do card e do drawer cita a branch do `principal`, nunca a base.
- [ ] Os cinco portões verdes.

## Fora de escopo

- Regras para o tipo "base" do ambiente (avisar se há serviço fora da principal): segue em `pendencias.md`.

## Plano

Só em `packages/shared/src/consistency.ts`: separar os serviços em neutros (`branch === branchBase`) e de nome próprio; agrupar **só os de nome próprio** (mesmo nome, mesmo ticket, união transitiva); referência = maior grupo, depois ticket do ambiente, depois posição, como hoje. Alinhados = referência + neutros; divergentes = de nome próprio fora da referência; `principal` = primeiro da referência, ou o primeiro pela ordem quando não há ninguém de nome próprio. `naBase` sai de `combinam()`.

- [ ] Testes novos e ajustados em `packages/shared/src/__tests__/consistency.test.ts` (TDD).
- [ ] Conferir `ConsistencyLabel` e os testes de `EnvCard`/`EnvironmentDrawer`.
- [ ] Atualizar `pendencias.md` (remover o item), a nota D2 da história 07 da fase 1 e o README da fase.
