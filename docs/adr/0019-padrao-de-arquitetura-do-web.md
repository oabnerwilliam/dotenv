# ADR 0019 — Padrão de arquitetura do web

**Estado:** aceita (arq 01; pastas `ui/` e `components/` na arq 02) · **Data:** 2026-12-30 · **Spec:** [2026-12-30-web-arquitetura-design.md](../superpowers/specs/2026-12-30-web-arquitetura-design.md)

## Contexto

Os componentes juntavam, no mesmo arquivo, funções de apoio, constantes, tipos e toda a lógica no corpo da função, com `function` e arrow misturadas. O usuário pediu um código mais limpo e no padrão em que ele escreve.

## Decisão

Vale para `apps/web/src`:

1. Tudo é `const` com arrow function; exports nomeados. Classes continuam classes.
2. Um componente por arquivo. Função que devolve JSX é componente. Exceção: `pages/dev/Vitrine.tsx`.
3. Funções, constantes e tipos (inclusive os das props) ficam em `utils/{functions,constants,types}.ts` da pasta; hooks, em `hooks/`, um por arquivo. Os módulos auxiliares que já existem passam para esses três arquivos. Constante que contém JSX vai num `constants.tsx`. O teste anda junto com o arquivo, na `__tests__/` da pasta nova. Contexto do React: o objeto em `utils/context.ts`, o provider num `.tsx` próprio e o hook que o consome em `hooks/`.
4. Componente **complexo** (estado, ref, efeito, consulta, mutação ou formulário) tem um hook `use<Componente>`, que devolve dados e funções, nunca JSX. O JSX dele não declara lógica.
5. Componente simples não tem hook. Uma função de uma linha pode ficar nele.
6. Nos hooks, funções usadas fora de efeito vão em `useCallback`; listas, objetos e cálculos derivados, em `useMemo`. Valor simples não. Funções dentro das opções de `useQuery` e `useMutation` (e de um hook de pedido que as repassa, como o `onDone` do `useReserve`) ficam ali, e um hook que só repassa o resultado de `useQuery` não o memoiza: o objeto já é novo a cada desenho.
7. `lib/` só segue o item 1.
8. Em `features/`, os componentes ficam em `ui/` (a tela principal) e `components/` (os outros, com subpastas por assunto quando ajudam, como `components/inline/`); `hooks/` e `utils/` ficam na raiz da área. O hook pode devolver um retorno grande.
9. A arrow de `render` (do `Controller`) e de `editor` (do `InlineField`) que só desenha fica no JSX. Componente que só repassa um hook de dados pronto não ganha outro hook.

O lint (`func-style`) barra a declaração `function f() {}` nas pastas de `WEB_PATTERN_FILES`, em `eslint.config.mjs`. Ele aceita `const f = function () {}`; isso e os demais itens são conferidos na revisão.

## Alternativas descartadas

- **React Compiler**, que memoiza no build: ficou para depois; a intenção agora é um código no padrão que o usuário escreve.
- **Um PR só:** diff impossível de revisar.
- **Duas passadas** (arrows no web todo, depois hooks e utils): cada arquivo mexido duas vezes.

## Consequências

- O web convive com os dois estilos até a arq 09. Código novo já nasce no padrão.
- Mais arquivos por feature, menores.
- A memoização é à mão: as listas de dependências são conferidas pelo `eslint-plugin-react-hooks`.
- Os portões locais passaram a rodar os testes da área inteira quando muda um arquivo de `features/<área>/`; fora de `features/`, um arquivo de `hooks/` ou `utils/` puxa os da pasta de cima.
