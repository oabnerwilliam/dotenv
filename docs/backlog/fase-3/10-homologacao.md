# 10 Homologação na mesma VPS

**Estado:** a implementar (plano aprovado em 2026-12-30) · **Branch:** `chore/f3-10-homologacao` · **Depende de:** 05 · **Spec:** [homologação](../../superpowers/specs/2026-12-30-homologacao-design.md) · **Tela:** nenhuma

> **Para quem implementa:** seguir o fluxo do `CLAUDE.md` (sessão principal, uma tarefa por vez, TDD, `revisor` no fim). Os passos usam `- [ ]`.

**Objetivo:** publicar qualquer branch num ambiente de homologação na mesma VPS, escolhendo o destino nos botões Build e Deploy.

**Arquitetura:** uma segunda montagem do mesmo `compose.yml`, com um arquivo de ajustes, no projeto `env-homolog`. O Caddy da produção continua sendo o único em 80 e 443 e repassa `homolog.`, `api.homolog.` e `auth.homolog.` a um Caddy interno da homologação, por uma rede em que só os dois estão. A configuração vem sempre da `main`; da branch vêm só as imagens.

**Tecnologias:** Docker Compose (conferido com a v5.8.1), Caddy 2.11, GitHub Actions, bash, `node:test`.

## Restrições

- Nomes: `homolog` no campo, no environment do GitHub e nos endereços; projeto `env-homolog`; etiqueta `homolog-<commit de 40 caracteres>`; usuário `publicador-homolog`; script `/usr/local/bin/dotenv-deploy-homolog`.
- Produção: só a `main`, com CI verde, como hoje.
- Sem homologação ligada (instalação própria), a produção sobe como hoje.
- Nenhum contêiner com código da branch entra na rede compartilhada.
- Repositório público: nenhum domínio real, IP, segredo ou `.env`; nada que identifique a produção nos logs do Actions.
- Os workflows fixam as actions por SHA, começam com `permissions: {}` e não usam `${{ }}` dentro de `run:`.
- O script de deploy é do `root`, sem argumentos, com a entrada pela entrada padrão (ADR 0011).

## Foco da revisão

1. `.env` da homologação sem `COMPOSE_PROJECT_NAME=env-homolog`, ou `REPO` apontando para a pasta da produção: o script para antes de tocar em qualquer coisa (tarefa 4).
2. Deploy de produção depois de um de homologação: as imagens `homolog-*` continuam na VPS (tarefa 3).
3. Um segundo projeto Compose na máquina (ensaio do backup, conferência): não disputa a rede da produção (tarefa 2).
4. "Zerar o banco": só o volume `env-homolog_banco` pode ser apagado (tarefa 4).
5. Branch antiga, sem os campos novos, rodada no botão: o workflow dela recusa por não ser a `main`. Já é assim; não há código a testar.

## Casos de borda

| Caso | Esperado | Onde se testa |
|---|---|---|
| Instalação própria | Sem `HOMOLOG_CADDY`, nenhum endereço `homolog.` | Tarefa 2 |
| Usuário sem permissão | Só quem tem escrita no repositório roda o botão; PR de fork não aparece no seletor | Comportamento do GitHub; sem código |
| Falha ao baixar a imagem | Nada muda | Tarefa 4 |
| Nomes de marca fora de `adapters/` | Não se aplica: o produto não muda | Teste de neutralidade dos portões |

---

### Tarefa 1: conferência de fora sem `www`

**Arquivos:** `infra/producao/conferir-publico.mjs`; teste em `infra/producao/__tests__/conferir-publico.test.mjs`.

**Produz:** `itensPublicos({ dominio, chaveDeServico, comWww = true })`; na linha de comando, `--sem-www` depois do domínio.

- [ ] **Teste que falha:**

```js
test('a homologação não tem www: o item some com comWww falso', () => {
  const nomes = (opcoes) => Object.keys(itensPublicos({ dominio: 'homolog.env.test', ...opcoes }));
  assert.ok(nomes({}).includes('O www vai para o domínio'));
  assert.ok(!nomes({ comWww: false }).includes('O www vai para o domínio'));
});
```

- [ ] `node --test infra/producao/__tests__/conferir-publico.test.mjs` → FALHA.
- [ ] Implementar. Com `--sem-www`, o `www.` também sai da lista de nomes conferidos no DNS (A e AAAA) em `conferirDeFora`.
- [ ] Rodar o mesmo teste → PASSA.
- [ ] Commit: `chore(fase 3): conferência de fora sem o endereço www`.

### Tarefa 2: a montagem de homologação

**Arquivos:**
- Modificar: `infra/producao/compose.yml`, `Caddyfile`, `compose.conferir.yml`, `.env.example`.
- Criar: `infra/producao/compose.homolog.yml`, `Caddyfile.homolog`, `homolog.caddy`, `sem-homolog.caddy`.
- Teste: `infra/producao/__tests__/compose-homolog.test.mjs`.

**Produz:**
- Rede `homolog` no `compose.yml`, de nome `${COMPOSE_PROJECT_NAME}-homolog`; só o `caddy` entra nela.
- Na homologação ela é externa, de nome `${REDE_PRODUCAO:-env-producao}-homolog`, e o `caddy` interno tem nela o alias `porta-homolog`, atendendo na 8080.
- Variável `HOMOLOG_CADDY` no `.env` da produção (padrão `./sem-homolog.caddy`).

- [ ] **Teste que falha.** Roda `docker compose config --format json` (não precisa do daemon) com um `--env-file` temporário preenchido com valores fictícios para todas as variáveis `:?` e `DOMINIO=homolog.env.test`:

```js
test('a homologação não publica porta e só o proxy dela entra na rede da produção', () => {
  const { name, services, networks } = config(['compose.yml', 'compose.homolog.yml']);
  assert.equal(name, 'env-homolog');
  for (const servico of Object.values(services)) assert.equal(servico.ports, undefined);
  const naRede = Object.keys(services).filter((s) => 'homolog' in services[s].networks);
  assert.deepEqual(naRede, ['caddy']);
  assert.deepEqual(services.caddy.networks.homolog.aliases, ['porta-homolog']);
  assert.equal(networks.homolog.external, true);
  assert.equal(networks.homolog.name, 'env-producao-homolog');
});

test('na homologação todo serviço tem limite de memória e a migração não tem privilégio', () => {
  const { services } = config(['compose.yml', 'compose.homolog.yml']);
  for (const [nome, servico] of Object.entries(services)) assert.ok(servico.mem_limit, nome);
  assert.deepEqual(services.migrate.cap_drop, ['ALL']);
  assert.equal(services.api.environment.TRUST_PROXY, '2');
});

test('a produção mantém as portas, e a rede leva o nome do projeto', () => {
  assert.equal(config(['compose.yml']).services.caddy.ports.length, 2);
  assert.equal(config(['compose.yml'], 'ensaio').networks.homolog.name, 'ensaio-homolog');
});

test('sem HOMOLOG_CADDY a produção não atende endereço nenhum de homologação', () => {
  const montado = config(['compose.yml']).services.caddy.volumes.find((v) =>
    v.target.endsWith('/homolog.caddy'),
  );
  assert.match(montado.source.replaceAll('\\', '/'), /\/sem-homolog\.caddy$/);
  assert.doesNotMatch(ler('sem-homolog.caddy'), /^[^#\s]/m);
});

test('o proxy interno também fecha a administração do login', () => {
  const interno = ler('Caddyfile.homolog');
  assert.match(interno, /handle \/auth\/v1\/admin\* \{\s*respond 404/);
  assert.match(interno, /handle \/auth\/v1\/invite\* \{\s*respond 404/);
});
```

- [ ] `node --test infra/producao/__tests__/compose-homolog.test.mjs` → FALHA.
- [ ] Implementar:
  - `compose.yml`: rede `homolog`, `caddy` nas redes `borda` e `homolog`, volume `${HOMOLOG_CADDY:-./sem-homolog.caddy}:/etc/caddy/homolog.caddy:ro`.
  - `Caddyfile`: `import /etc/caddy/homolog.caddy` no fim.
  - `homolog.caddy`: um bloco para `homolog.{$DOMINIO}, api.homolog.{$DOMINIO}, auth.homolog.{$DOMINIO}` com `import hsts` e `reverse_proxy porta-homolog:8080`.
  - `compose.homolog.yml`: `name: env-homolog`; no `caddy`, `ports: !reset []`, o `Caddyfile.homolog` no lugar do `Caddyfile` e o alias; `TRUST_PROXY: 2` na API; `cap_drop: [ALL]` na migração; `mem_limit` de `db` 512m, `api` 384m, `migrate` 512m, `auth` 128m, `web` 64m, `caddy` 64m.
  - `Caddyfile.homolog`: só http (`auto_https off`), `trusted_proxies static private_ranges`; na 8080, os três hosts com as mesmas regras do `Caddyfile` da produção (sem `www` e sem HSTS, que é da borda), usando `{client_ip}` no `X-Real-IP`; na 8000, o bloco interno igual ao da produção.
  - `.env.example`: comentadas e explicadas, `HOMOLOG_CADDY` (produção), `COMPOSE_PROJECT_NAME` (homologação).
  - `compose.conferir.yml`: somar os aliases `homolog.`, `api.homolog.` e `auth.homolog.` ao `caddy`.
- [ ] Rodar o teste → PASSA.
- [ ] **Conferir as duas montagens juntas no computador** (antes: memória livre e Docker no ar). Dois `.env` temporários no scratchpad, `env.test` e `homolog.env.test`, ambos com `CADDY_CERTS=local_certs`; o da produção com `HOMOLOG_CADDY=./homolog.caddy`, o da homologação com `REDE_PRODUCAO=env-conferir`, `PORTA_HTTP` e `PORTA_HTTPS` sem uso. Subir a produção (`-p env-conferir`, com `compose.conferir.yml`), subir a homologação (`-p env-conferir-homolog`, com `compose.homolog.yml`) e rodar:
  - `... run --rm conferir` na produção → tudo `OK`.
  - `... run --rm conferir node --input-type=module -e "import {itensPublicos,rodar} from '/conferir-publico.mjs'; process.exitCode = (await rodar(itensPublicos({dominio:'homolog.env.test', comWww:false}))) ? 0 : 1"` → tudo `OK`.
  - `... logs auth` da homologação depois de um pedido a `/token` → `remote_addr` é o do contêiner que pediu, não o do Caddy da produção.
  - Derrubar a homologação (`down -v`, só no projeto `env-conferir-homolog`) e repetir a conferência da produção → tudo `OK`.
- [ ] Commit: `chore(fase 3): montagem de homologação atrás do proxy da produção`.

### Tarefa 3: a limpeza da produção poupa as imagens de homologação

**Arquivos:** `infra/producao/dotenv-deploy.sh`; teste em `infra/producao/__tests__/dotenv-deploy.test.mjs`.

As duas montagens usam os mesmos pacotes. Hoje o script apaga toda etiqueta que não seja a nova nem a anterior.

- [ ] **Teste que falha:**

```js
test('a limpeza não apaga imagens de homologação', () => {
  const vps = montar({ env: `${ENV_ANTES}TAG=${'b'.repeat(40)}\n` });
  const { status } = vps.publicar(vps.v2, {
    variaveis: { FAKE_TAGS: `${vps.v2} homolog-${'e'.repeat(40)}` },
  });
  assert.equal(status, 0);
  assert.ok(!vps.chamadas().some((chamada) => chamada.startsWith('image rm')));
});
```

- [ ] `node --test infra/producao/__tests__/dotenv-deploy.test.mjs` → FALHA.
- [ ] Somar `homolog-*` ao ramo que ignora, no `case` da limpeza.
- [ ] Rodar → PASSA.
- [ ] Commit: `fix(fase 3): o deploy de produção não apaga imagens de homologação`.

### Tarefa 4: o script de deploy da homologação

**Arquivos:**
- Criar: `infra/producao/dotenv-deploy-homolog.sh`, `__tests__/vps-falsa.mjs` (o `montar` e o docker falso, tirados de `dotenv-deploy.test.mjs`, recebendo o caminho do script), `__tests__/dotenv-deploy-homolog.test.mjs`.

**Consome:** `compose.homolog.yml` (tarefa 2).

**Produz:** o contrato que o Deploy usa. Entrada padrão: linha 1, commit de 40 caracteres; linha 2, token do GHCR; linha 3, `manter` ou `zerar`. Configuração em `/etc/dotenv-deploy-homolog.conf` (`REPO`, padrão `/home/deploy/dotenv-homolog`; `LOG`, padrão `/var/log/dotenv-deploy-homolog.log`; em teste, `DOTENV_DEPLOY_CONF`).

**Ordem:** validar a entrada → exigir a linha `COMPOSE_PROJECT_NAME=env-homolog` no `.env` → trava própria → repositório limpo → `fetch origin main` → baixar as três imagens `homolog-<commit>` → `checkout` de `origin/main` → `pull` de `db`, `auth`, `caddy` → se `zerar`, `down` e `volume rm env-homolog_banco` → `run migrate` → gravar `REGISTRO` e `TAG=homolog-<commit>` → `up --wait` → recriar o `caddy` → apagar as imagens `homolog-*` que não sejam a atual.

- [ ] Mover o apoio para `vps-falsa.mjs` e rodar `dotenv-deploy.test.mjs` → PASSA, sem mudar asserções.
- [ ] **Testes que falham** (`publicar(commit, modo = 'manter')`):

| Teste | Asserções |
|---|---|
| publica um commit fora da `main`, com a configuração da `main` | status 0; `head()` é `v2`; `.env` termina em `TAG=homolog-<fora>`; `pull` das três `:homolog-<fora>`; os `compose` usam `compose.yml` e `compose.homolog.yml` |
| recusa um `.env` sem `COMPOSE_PROJECT_NAME=env-homolog` | status ≠ 0; `/env-homolog/`; nenhuma chamada ao docker |
| recusa commit que não é inteiro, e modo diferente de `manter` e `zerar` | status ≠ 0; nenhuma chamada ao docker |
| sem imagem, não muda nada nem zera | `FAKE_FALHA: 'dotenv-web:'` com `zerar`; sem `down` e sem `volume rm`; `.env` igual |
| `manter` não apaga o banco | nenhuma chamada com `down` ou `volume rm` |
| `zerar` apaga só o banco da homologação, antes de migrar | as chamadas com `volume rm` são exatamente `volume rm env-homolog_banco`, e vêm antes de `run migrate` |
| migração que falha | status ≠ 0; `.env` igual; sem `up`; a saída da migração está no log e não na saída |
| a limpeza só apaga imagens de homologação antigas | com `FAKE_TAGS` de uma produção e duas homologações, o `image rm` cita só a homologação antiga |
| não imprime token nem `.env`; não deixa credencial no disco | como nos dois testes de mesmo nome da produção |

- [ ] `node --test infra/producao/__tests__/dotenv-deploy-homolog.test.mjs` → FALHA.
- [ ] Implementar o script, no estilo do de produção (mesmas mensagens curtas, `no_repo`, `no_log`, `umask 022`, credencial em pasta temporária). O `down` é sem `-v`: o `-v` apagaria também os certificados.
- [ ] Rodar os dois arquivos de teste de deploy → PASSAM.
- [ ] Commit: `chore(fase 3): script de deploy da homologação`.

### Tarefa 5: o campo Ambiente nos workflows

**Arquivos:** `.github/workflows/build.yml`, `deploy.yml`; teste em `infra/producao/__tests__/workflows.test.mjs`.

**Consome:** o contrato da tarefa 4 e `--sem-www` (tarefa 1).

**Produz:**
- Campos `ambiente` (`choice`: `homolog`, `producao`; padrão `homolog`) e `zerar` (`boolean`) no Build e no Deploy, passados do Build ao Deploy.
- `environment: ${{ inputs.ambiente }}` e `concurrency.group: deploy-${{ inputs.ambiente }}`.
- No trabalho `imagens`: `PREFIXO_ETIQUETA` (`homolog-` ou vazio) e `PREFIXO_DOMINIO` (`homolog.` ou vazio), nas `tags` e nos `VITE_*`.

- [ ] **Testes que falham**, rodando o `run:` dos passos como os testes atuais:

```js
for (const [workflow, nome] of [[BUILD, 'Build'], [DEPLOY, 'Deploy']]) {
  test(`${nome}: produção só na main e sem zerar o banco`, () => {
    const passo = comandos(workflow, 'Conferir o pedido');
    comPasta((_, rodar) => {
      for (const [AMBIENTE, REF, ZERAR, esperado] of [
        ['producao', 'refs/heads/main', 'false', 0],
        ['producao', 'refs/heads/feat/x', 'false', 1],
        ['producao', 'refs/heads/main', 'true', 1],
        ['homolog', 'refs/heads/feat/x', 'true', 0],
        ['', 'refs/heads/main', 'false', 1],
        ['outro', 'refs/heads/main', 'false', 1],
      ]) {
        assert.equal(rodar(passo, { AMBIENTE, REF, ZERAR }).status, esperado, `${AMBIENTE} ${REF}`);
      }
    });
  });
}
```

Somar aos testes existentes:
  - `Escolher a versão` com `AMBIENTE=homolog`: aceita o commit `fora`, e vazio resolve para `ATUAL` (o `github.sha`); com `producao`, as asserções atuais continuam.
  - As três `tags` usam `${{ env.PREFIXO_ETIQUETA }}${{ github.sha }}`; os `VITE_API_URL` e `VITE_SUPABASE_URL` levam `${{ env.PREFIXO_DOMINIO }}`, e o teste dos `VITE_*` retira esse trecho antes de comparar com o compose.
  - A conferência do CI tem `if: inputs.ambiente == 'producao'`.
  - A entrada do SSH leva a terceira linha só em homologação; o usuário é `publicador-homolog` nela.
  - Em homologação, a conferência de fora usa `origin/main`, `homolog.$DOMINIO` e `--sem-www`; as máscaras incluem os três nomes `homolog.`.

- [ ] `node --test infra/producao/__tests__/workflows.test.mjs` → FALHA.
- [ ] Implementar. Os passos "Só sobre a main" viram "Conferir o pedido", o primeiro de cada workflow. O ramo de produção mantém as linhas de hoje.
- [ ] Rodar → PASSA.
- [ ] Commit: `chore(fase 3): Build e Deploy com escolha de ambiente`.

### Tarefa 6: guia, ADR e backlog

**Arquivos:** `docs/operacao/vps.md`, `docs/adr/NNNN-homologacao-na-mesma-vps.md` (próximo número livre: a spec de arquitetura do web também reserva o 0019), este arquivo, `fase-3/README.md`, `docs/backlog/README.md`.

- [ ] ADR novo, no formato do 0011: homologação na mesma máquina, configuração da `main`, imagens da branch, chave própria; alternativas da spec; o limite dos pacotes do GHCR.
- [ ] `vps.md`, seção "Homologação" com os passos abaixo, como usar o botão, o atalho `dchomolog` (os dois `-f`) e como desligar (`dchomolog down` e apagar `HOMOLOG_CADDY`).
- [ ] `pnpm gates` → verde.
- [ ] Commit: `docs(fase 3): guia e ADR da homologação`.

## Passos do usuário (depois do merge)

Na ordem, porque a homologação usa o que a produção passa a ter:

1. **Build** com `producao` e deploy: a produção ganha a rede compartilhada.
2. Na VPS, reinstalar o `dotenv-deploy` (tarefa 3) e instalar o `dotenv-deploy-homolog`, com o `.conf` e a linha em `sudoers.d`. O `.conf` leva o `REPO=` com o caminho real do clone: o padrão do script supõe o usuário `deploy`.
3. Criar o usuário `publicador-homolog`, com chave própria restrita ao script novo.
4. Clonar em `~/dotenv-homolog`, gerar o `.env` com `chaves.mjs` e preencher `DOMINIO=homolog.…`, `COMPOSE_PROJECT_NAME=env-homolog`, `OWNER_EMAIL` e o Google.
5. DNS: `homolog`, `api.homolog` e `auth.homolog`. Google: origem e redirecionamento novos.
6. GitHub: environment `homolog`, sem restrição de branch, com `VPS_HOST`, `VPS_SSH_KEY` e `VPS_KNOWN_HOSTS`.
7. No `.env` da produção, `HOMOLOG_CADDY=./homolog.caddy` e recriar o `caddy`.
8. **Build** com `homolog` a partir de uma branch e conferir o login no navegador.

**Recursos medidos na VPS em 2026-12-30**, com a produção no ar: 7,7 GiB de memória (7,0 GiB disponíveis), sem swap; disco de 96 GB com 88 GB livres. Os limites da tarefa 2, cerca de 1,7 GB somados, cabem com folga. Não é preciso swap: as imagens são construídas no GitHub.
