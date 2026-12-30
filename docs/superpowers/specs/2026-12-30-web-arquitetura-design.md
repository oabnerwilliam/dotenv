# Padrão de arquitetura do web e refatoração

**Data:** 2026-12-30 · **Escopo:** `apps/web/src` · **Estado:** aprovada em 2026-12-30

Os itens marcados com *(decisão do Claude)* foram preenchidos na escrita e podem ser mudados.

## Intenção

Hoje boa parte dos componentes junta, no mesmo arquivo, funções auxiliares, constantes, tipos e toda a lógica no corpo da função. O usuário quer um código mais limpo e no padrão em que ele escreve: o componente desenha, o hook decide, o apoio puro fica à parte.

## Objetivos

- Um padrão escrito, que valha para código novo e para o existente.
- Todo o `apps/web/src` refatorado para ele.
- O lint cobrando o que dá para cobrar, para o padrão não se desfazer.

## Fora do escopo

- `apps/api`, `packages/shared`, `e2e` e os arquivos do web fora de `src` (configs, `scripts`, `docker`).
- React Compiler: fica para depois; a memoização é à mão.
- Mudar comportamento, visual, textos ou a API.
- Aproveitar a passagem para corrigir outras coisas. O que aparecer segue "Destino das sugestões".

**Seria um fracasso** se a refatoração mudasse o comportamento, se os testes precisassem ser reescritos para passar, ou se os comentários que explicam o porquê de cada trecho se perdessem na mudança.

## O padrão

### Retorno dos hooks

O hook pode devolver um retorno grande; não é motivo para dividir o componente. *(Revisão do piloto, 2026-12-30.)*

### Arrow functions

Tudo é `const` com arrow function: componentes, hooks, funções de apoio e funções internas. Os exports continuam nomeados.

```ts
export const useBoard = () => { /* ... */ };
```

Classes continuam classes (o limite de erro em `PageChunk.tsx` precisa ser uma; `ApiError` também).

### Pastas

Em `features/`, os componentes ficam em `ui/` (a tela principal) e `components/` (os outros); `hooks/` e `utils/` ficam na raiz da área. Cada pasta só existe quando há o que pôr nela: uma área sem tela principal (`actions`) não tem `ui/`. *(Pedido do usuário na revisão do piloto, 2026-12-30.)*

```
features/environment/
  ui/
    EnvModal.tsx          a tela principal: só chama o hook e desenha
    __tests__/
  components/
    DetailsPanel.tsx
    inline/               um grupo de componentes do mesmo assunto
    __tests__/
  hooks/
    useEnvModal.ts
    __tests__/
  utils/
    functions.ts          funções puras
    constants.ts
    types.ts              inclui os tipos das props
    __tests__/
```

Fora de `features/` (`pages/`, `components/`, `app/`), os componentes ficam na própria pasta, com `hooks/` e `utils/` ao lado.

- Funções, constantes e tipos não ficam no arquivo do componente.
- Os módulos auxiliares que já existem (`editValues.ts`, `periodo.ts`, `roles.ts`, `buttonClass.ts`, `landing/data.ts` etc.) passam para `utils/`, juntos nesses três arquivos.
- Os hooks que já existem soltos na pasta passam para `hooks/`, um por arquivo.
- *(decisão do Claude)* Contexto do React: o objeto em `utils/context.ts`, o provider num `.tsx` próprio e o hook que o consome em `hooks/`.
- *(decisão do Claude)* Constante que contém JSX vai num `constants.tsx`.
- Vale em `features/`, `pages/`, `components/` e `app/`. A `lib/` continua como está: só passa para arrow functions.
- O teste anda junto com o arquivo testado, na `__tests__/` da pasta nova.

### Um componente por arquivo

Subcomponentes declarados no mesmo arquivo (como `RulesSections` em `RulesPanel.tsx`) ganham arquivo próprio. Funções que devolvem JSX contam como componentes. **Exceção:** `pages/dev/Vitrine.tsx`, página só de desenvolvimento, muda apenas para arrow functions.

### Quando o componente ganha um hook

Quando é **complexo**: tem estado, ref, efeito, consulta, mutação ou formulário, direto ou por um hook próprio. Só ler contexto ou rota (`useMember`, `useParams`) não conta.

- O hook se chama `use<Componente>`, recebe as props quando precisa delas e devolve **dados e funções, nunca JSX**.
- No componente complexo, o JSX não declara lógica: os `onClick`, `onClose` e valores de props chegam prontos do hook. Uma arrow que só repassa o item de uma lista (`onClick={() => remove(item.id)}`) pode ficar.
- No componente simples, uma função de uma linha fica nele, sem `useCallback`.
- A arrow de `render` (do `Controller`) e de `editor` (do `InlineField`) que só desenha fica no JSX; o que ela decide vai para o hook. A conversão do valor de um campo (`fromLocalInput`) pode ficar. *(Decisão do usuário, 2026-12-30.)*
- O componente cujo único estado é um hook de dados pronto, repassado sem mudar (`RestoreButton`), não ganha um hook em volta.
- *(decisão do Claude)* Lógica pura maior que uma linha vai para `utils/functions.ts`. Se um componente simples precisar de uma função maior que dependa de contexto ou rota, ele passa a ter hook.

### Memoização

Nos hooks de componentes e de features:

- toda função que o hook declara para usar fora de um efeito vai em `useCallback`;
- listas, objetos e cálculos derivados vão em `useMemo`;
- booleano, texto ou número simples não precisa.

As listas de dependências são conferidas pelo `eslint-plugin-react-hooks`.

### Exemplo

```tsx
export const BoardPage = () => {
  const { slug, heading, data, columns, openCreate, envModal } = useBoardPage();
  return (/* JSX */);
};
```

```ts
export const useBoardPage = () => {
  const { slug } = useProject();
  const { data } = useBoard();
  const [creating, setCreating] = useState(false);

  const columns = useMemo(() => groupByStatus(data?.environments ?? []), [data]);
  const openCreate = useCallback(() => setCreating(true), []);
  // ...
  return { slug, data, columns, creating, openCreate /* ... */ };
};
```

## Caminhos considerados

| Caminho | Ganha | Perde |
|---|---|---|
| **Piloto no board, depois área por área** (escolhido pelo usuário) | O padrão é visto em código real e ajustado antes de se espalhar; PRs revisáveis | O web convive com os dois estilos durante a transição |
| Duas passadas (arrows no web todo, depois hooks e utils) | Uniforme cedo; lint no web inteiro desde o começo | Cada arquivo é mexido duas vezes; primeiro diff enorme |
| Um PR só | Sem estado intermediário | Diff impossível de revisar; um erro segura tudo |

## Entrega

| PR | Conteúdo |
|---|---|
| 1 | ADR 0019, `CLAUDE.md` ("Como implementar", front-end), lint, ajuste dos portões e o `board` |
| — | Parada: o usuário revisa o piloto e ajusta o padrão |
| 2 | `environment`, `actions` |
| 3 | `settings` |
| 4 | `pipeline-notice`, `connections` |
| 5 | `members`, `join`, `team` |
| 6 | `projects`, `history`, `tickets` |
| 7 | `features/landing`, `pages` |
| 8 | `app` |
| 9 | `components`, `lib`, `main.tsx`; o lint passa a cobrir todo o `apps/web/src` |

*(decisão do Claude)* As histórias formam uma trilha nova, `docs/backlog/arquitetura/`, com branch `chore/arq-NN-slug` e título `chore(arq): …`.

A partir do PR 1, código novo já nasce no padrão. Enquanto o PR de uma área estiver aberto, não há outro trabalho nela.

### Lint

`func-style` (`expression`) do ESLint, ligado para uma lista de pastas que cresce a cada PR. *(decisão do Claude)* `__tests__/` e `src/test/` ficam de fora: nos testes mudam só os imports.

### Portões (no PR 1)

`scripts/lib/plan-gates.mjs` roda os testes da pasta do arquivo alterado, sem seguir imports. Sem ajuste, mudar `board/hooks/useBoardPage.ts` não rodaria o `board/__tests__/BoardPage.test.tsx`. Um arquivo em `hooks/` ou `utils/` passa a puxar também os testes da pasta de cima, com teste em `scripts/__tests__/`. Desde a arq 02, um arquivo de `features/<área>/` puxa todos os testes da área, e a regra de `hooks/` e `utils/` vale fora de `features/`.

## Como conferir cada PR

- Portões locais e CI verdes, com os specs e2e da área.
- Nos testes, só mudam imports, caminhos de `vi.mock` e o lugar do arquivo; nenhuma asserção.
- A regra de lint vale para as pastas do PR.
- Uso no navegador da área, em desktop e 375px.
- Revisor, com o diff e este documento.

Não há testes novos para código só movido; os de comportamento já cobrem. Os ajustes de lint e portões seguem TDD.

## Cuidados

- `const` não sobe no arquivo como `function`: um uso no carregamento do módulo antes da declaração quebra em tempo de execução. Os testes e o build pegam os casos diretos.
- Em `.tsx`, genérico em arrow function se escreve `<T,>`.
- Devolver refs do hook: desestruturar no componente, para o lint de refs não reclamar.
- Ajustes de estado durante o desenho (como em `BoardPage`) continuam iguais, só que dentro do hook.

## Fica para o plano de cada história

Os nomes devolvidos por cada hook, a divisão de um hook grande em menores e os specs e2e de cada área.
