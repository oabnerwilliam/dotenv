# Homologação na mesma VPS: design

Data: 2026-12-30. Estado: **aprovado** pelo usuário em 2026-12-30.

## Intenção

Hoje só existe produção: o código chega à VPS pela `main` e vai direto para quem usa. O usuário quer **testar um PR no servidor, antes do merge**, escolhendo nos botões Build e Deploy se o destino é homologação ou produção.

## Objetivos

- Um ambiente de homologação fixo, na mesma VPS, em `homolog.seudominio.example`, `api.homolog.seudominio.example` e `auth.homolog.seudominio.example`.
- Publicar nele qualquer branch do repositório pelos botões que já existem.
- Produção continua aceitando só a `main`.
- O código de uma branch não alcança o banco, os arquivos nem a configuração da produção.
- Sem homologação configurada (instalação própria), a produção sobe como hoje.

## Fora de escopo

- Um ambiente por PR.
- Publicar sozinho a cada push ou PR.
- PR de fork.
- Backup da homologação. O banco é de teste: começa vazio, guarda só o que for cadastrado durante os testes e pode ser apagado e refeito. O que for cadastrado e apagado não volta.
- Limpar imagens antigas de homologação no GHCR.
- Mudar a action `notify-deploy`: para a homologação, informa-se `url`.

## Anti-objetivos

- A homologação derrubar a produção ou tocar nos dados dela.
- Copiar o banco de produção para a homologação (levaria e-mails reais e credenciais das conexões).

## Como se usa

```
Actions → Build → Run workflow

  Use workflow from:  [ feat/... ▾ ]     branch a testar
  Ambiente:           [ homolog ▾ ]      homolog (padrão) ou producao
  [ ] Fazer deploy também
  [ ] Zerar o banco                      só vale para homolog
```

O **Deploy** sozinho tem os mesmos campos Ambiente e Zerar o banco, além de "versão". Em homologação, "versão" vazia é o último commit da branch escolhida; em produção, o da `main`, como hoje.

| | Produção | Homologação |
|---|---|---|
| Branch | só `main` | qualquer uma |
| CI verde | exigido | não exigido |
| Environment do GitHub | `producao` (só `main`) | `homolog` (qualquer branch) |
| Chave SSH e usuário na VPS | `publicador` | outro, só para homologação |

Uma branch criada antes desta mudança não tem os campos: atualize-a com a `main`.

## Desenho

```
Internet ── 443 ─► Caddy da produção
                    ├─ seudominio, api., auth.              → web, api, auth da produção
                    └─ homolog., api.homolog., auth.homolog.            → Caddy interno da homologação
                                                               └─ web, api, auth, db da homologação
```

### Isolamento

1. **Configuração sempre da `main`.** Na homologação, `compose.yml`, o arquivo de ajustes dela e os Caddyfiles vêm do último commit da `main`. Da branch vêm só as três imagens (API, migração e front).
2. **Uma rede compartilhada, com uma ponta só.** Os dois proxies se enxergam por ela. Nenhum contêiner com código da branch entra nela. Isso também evita que os nomes `web`, `api` e `auth` das duas montagens se confundam.
3. **Projeto, volumes e `.env` próprios.** Pasta separada na VPS (um segundo clone), segredos gerados de novo e `COMPOSE_PROJECT_NAME=env-homolog` no `.env` dela, para um comando manual ali não agir na produção.
4. **Sem privilégios e com limites.** Limite de memória em cada serviço da homologação e `cap_drop: ALL` também na migração. Medido na VPS em 2026-12-30: 7,0 GiB de memória disponíveis e 88 GB de disco livres; os limites do plano cabem com folga.
5. **Chave própria.** O script chamado pela chave de homologação só mexe na pasta e no projeto dela.

### Imagens

As de homologação têm a etiqueta `homolog-<commit>`. Sem isso, o front construído para `homolog.` sobrescreveria o da produção do mesmo commit, porque o domínio é gravado dentro dele. A produção continua construindo as próprias imagens, com a etiqueta do commit.

O domínio da homologação é `homolog.` + o segredo `DOMINIO`; não há segredo novo para ele.

### Banco

Fica de uma publicação para a outra. Se a branch anterior deixou uma migração que a nova não tem, marque **Zerar o banco**: apaga o volume do banco da homologação e migra do zero. Na produção a caixa é recusada.

### Login

O mesmo cliente OAuth do Google, com a origem e o redirecionamento de `homolog.` adicionados. O segredo do Google só chega ao GoTrue, que usa a imagem oficial: o código da branch não o recebe.

### Ligar e desligar

A homologação é ligada por uma variável no `.env` da produção, que faz o Caddy carregar os endereços `homolog.`. Sem ela, nada muda. Antes do primeiro deploy de homologação, esses endereços respondem erro 502.

## Casos de borda

| Caso | Esperado | Como conferir |
|---|---|---|
| Instalação própria sem homologação | Produção sobe como hoje, sem pedir certificado `homolog.` | Teste do compose sem a variável |
| Deploy de produção a partir de outra branch | Recusado com mensagem; o environment também nega os segredos | Teste do workflow; uma tentativa real |
| "Zerar o banco" com produção escolhida | Recusado antes de conectar à VPS | Teste do workflow |
| Falta a imagem daquele commit | Para antes de mexer no que está no ar | Teste do script |
| Migração da branch falha | Sem zerar, a versão anterior segue no ar; zerando, a homologação fica fora até o próximo deploy | Teste do script |
| Homologação fora do ar | Produção não muda | Parar a montagem e rodar a conferência de fora |
| Comando manual na pasta de homologação | Age só no projeto `env-homolog` | `docker compose ps` na VPS |
| Aviso de deploy de um CI | Vai para a produção, salvo se `url` for informada | Documentado no guia |

Os casos "usuário sem permissão" e "nomes de marca fora dos adaptadores" não se aplicam: o produto não muda.

## Limites conhecidos

- Os dois ambientes dividem a máquina e o proxy. Disco cheio ou um erro no Caddy da `main` atingem os dois.
- Quem pode criar uma branch no repositório pode alterar o workflow dela e, com isso, escrever nos pacotes do GHCR, inclusive nas etiquetas de produção. Isso já vale hoje; o environment protege os segredos da VPS, não os pacotes.
- O front testado em homologação não é a mesma imagem que vai para a produção.
- Uma mudança no compose ou no proxy não é testada na homologação: use a [montagem local](../../operacao/producao-local.md).

## Abordagens consideradas

| Decisão | Escolhida | Descartadas |
|---|---|---|
| O que testar | PRs, antes do merge | Só a `main`: mais simples, mas o erro aparece depois do merge. |
| Onde | Mesma VPS | Segunda VPS: isolamento total, com o custo e a manutenção de dois servidores. |
| Quantos | Um fixo | Um por PR: vários ao mesmo tempo, mas exige DNS e certificado por PR, login do Google sem endereço curinga, limpeza e mais memória. |
| Escolha da branch | Seletor de branch do **Run workflow** | Campo com o número do PR: repete o que o GitHub já oferece. |

O usuário escolheu cada uma na conversa.

## Fica para quem constrói

- Como o Caddy da produção carrega os endereços `homolog.` só quando ligados.
- Um script de deploy com duas configurações ou dois scripts, sem afrouxar o da produção.
- Como o IP real do visitante chega à API e ao GoTrue passando por dois proxies.
- A conferência de fora na homologação, que não tem `www`.
- Conferir na versão instalada do Docker Compose a precedência de `COMPOSE_PROJECT_NAME` e como retirar as portas publicadas num arquivo de ajustes.
- Atualizar os testes de `infra/producao/__tests__/`, o guia `docs/operacao/vps.md` e registrar um ADR (no próximo número livre), que estende o [ADR 0011](../../adr/0011-deploy-por-botao.md).
