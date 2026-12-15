# Montagem de produção

Um só [compose](../../infra/producao/compose.yml) sobe o app inteiro. É o mesmo no computador, no CI e na VPS: só o `infra/producao/.env` muda. As decisões estão nos ADRs [0009](../adr/0009-gotrue-isolado.md) e [0010](../adr/0010-imagens-de-producao.md).

```
internet ─ 80/443 ─► caddy ─┬─► web:8080     seudominio.example (o www redireciona)
                            ├─► api:3333     api.seudominio.example
                            └─► auth:9999    auth.seudominio.example/auth/v1
api ─► caddy:8000 ─► auth          (porta interna, para a Admin API do login)
api, auth, migrate ─► db           (rede sem saída para a internet)
```

Para publicar num servidor, siga o [guia da VPS](vps.md). Os comandos rodam na raiz do repositório. Troque `seudominio.example` pelo seu domínio. **O domínio, os segredos e o `.env` nunca vão para o git.**

## Criar o `.env`

```sh
node infra/producao/chaves.mjs
```

Onde não houver Node (a VPS), rode num contêiner. No Linux, o `--user` faz o arquivo ser seu, e não do `root`:

```sh
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/infra/producao:/producao" node:22.24.0-alpine node /producao/chaves.mjs
```

Depois preencha no arquivo `DOMINIO`, `OWNER_EMAIL`, `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. Os segredos já vêm gerados; guarde uma cópia do `.env` fora da máquina.

No Google Cloud, o cliente OAuth precisa de:

| Campo | Valor |
|---|---|
| Origem JavaScript autorizada | `https://seudominio.example` |
| URI de redirecionamento autorizado | `https://auth.seudominio.example/auth/v1/callback` |

## Subir

```sh
docker compose -f infra/producao/compose.yml up -d --build --wait
```

O `--build` é necessário porque o domínio entra no JavaScript e na CSP do front.

## Atualizar

No computador. **Na VPS, a atualização é pelo [Deploy](vps.md#deploy-pelo-github)**, e não por estes comandos.

Com o código novo já baixado, nesta ordem, para a API antiga continuar no ar se a migração falhar:

```sh
docker compose -f infra/producao/compose.yml build
docker compose -f infra/producao/compose.yml run --rm migrate
docker compose -f infra/producao/compose.yml up -d --wait
docker compose -f infra/producao/compose.yml up -d --force-recreate --no-deps caddy
```

O último é porque o compose não percebe mudança no `Caddyfile`: sem ele, o proxy segue com as regras antigas. Um `up -d` direto, sem os dois primeiros, e com a migração falhando, remove a API antiga e não sobe a nova. As migrações só andam para a frente.

### Se a migração falhar

**Pare no segundo comando e não rode nenhum `up`**, nem o da chave de serviço: as imagens novas já estão construídas, e um `up` removeria a API antiga, que segue no ar.

A migração que falhou **pode ter ficado pela metade** (o banco não a desfaz sozinho), e as anteriores a ela continuam aplicadas. Até resolver, todo `migrate` para com o erro `P3009`, mesmo voltando o código.

1. Anote o nome da migração que o erro mostra e veja o que ela chegou a fazer:
   `docker compose -f infra/producao/compose.yml exec db psql -U postgres`
2. Desfaça à mão o que ficou e marque a migração como desfeita:

   ```sh
   docker compose -f infra/producao/compose.yml run --rm migrate node_modules/.bin/prisma migrate resolve --rolled-back NOME_DA_MIGRACAO
   ```
3. Corrija a migração (ou volte para a versão anterior do código) e repita a atualização do começo.

## Operar

Na VPS, o dia a dia (logs, certificados, segredos, rotina) está em [operacao.md](operacao.md), e o backup em [backup.md](backup.md).

| Para | Comando (acrescente `-f infra/producao/compose.yml` depois de `docker compose`) |
|---|---|
| Ver o que está de pé | `docker compose ps` |
| Ler os logs | `docker compose logs -f api` (ou `auth`, `caddy`, `db`, `web`, `migrate`) |
| Parar | `docker compose down` |

**Nunca use `down -v`:** ele apaga o banco.

### Chave de serviço

É com ela que a API administra o login, e **vence em um ano**. Vencida, quem já é membro continua usando o app, mas falha tudo o que consulta a administração do login, inclusive remover um membro.

```sh
node infra/producao/chaves.mjs validade
node infra/producao/chaves.mjs servico
docker compose -f infra/producao/compose.yml up -d api
```

Não rode o último com uma [migração falhada](#se-a-migração-falhar) pendente.

O `servico` troca só essa chave: sessões e senhas continuam. Sem Node, use o `docker run` de cima, com `validade` ou `servico` no fim.

## Conferir a montagem

```sh
pnpm smoke:stack
```

Sobe tudo do zero com dados fictícios, em outras portas e sem tocar no seu `.env`, confere (https, cabeçalhos, administração do login fechada, limite por IP, a API aceitando uma sessão) e apaga. O CI roda o mesmo.

## Testar no computador, com o seu domínio

É o que prova o login com o Google antes de ter servidor. No PowerShell, **como administrador**:

1. Libere as portas 80 e 443. Com o Apache do XAMPP: `Stop-Service Apache2.4`.
2. Aponte os endereços para o seu computador (enquanto isso, o que houver no domínio não abre aqui):

   ```powershell
   Add-Content "$env:windir\System32\drivers\etc\hosts" "`r`n127.0.0.1 seudominio.example www.seudominio.example api.seudominio.example auth.seudominio.example"
   ```
3. No `.env`, além do que já foi preenchido: `CADDY_CERTS=local_certs` e `HSTS_SEGUNDOS=0`.
4. Suba (comando de [Subir](#subir)).
5. O certificado é do próprio Caddy, e o navegador avisa. Abra os três e, em cada um, escolha **Avançado** e **continuar**:
   `https://api.seudominio.example/health`, `https://auth.seudominio.example/auth/v1/health` e `https://seudominio.example`.

Domínios `.dev` e `.app` não deixam continuar. Nesse caso, instale o certificado do Caddy e **remova depois** (em `certmgr.msc`, Autoridades de Certificação Raiz Confiáveis, "Caddy Local Authority"):

```powershell
docker compose -f infra/producao/compose.yml cp caddy:/data/caddy/pki/authorities/local/root.crt caddy-local.crt
certutil -user -addstore Root caddy-local.crt
Remove-Item caddy-local.crt
```

### Roteiro

| Passo | Esperado |
|---|---|
| Entrar com o Google usando o `OWNER_EMAIL` | abre "Crie a equipe"; crie |
| Recarregar a página | continua logado |
| Convidar uma segunda conta e entrar com ela | entra como membro |
| Trocar entre as duas contas | cada uma com os seus dados |
| Com o app aberto, rodar `docker compose -f infra/producao/compose.yml up -d --force-recreate auth` | continua logado |
| Sair | volta para o login |

### Desfazer

`docker compose -f infra/producao/compose.yml down`, tire a linha do arquivo `hosts` e rode `Start-Service Apache2.4`. Na VPS, o `.env` é outro, sem `CADDY_CERTS` nem `HSTS_SEGUNDOS`.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| `Bind for 0.0.0.0:443 failed` | Outro programa usa a porta (XAMPP, IIS, Skype). |
| `required variable ... is missing a value` | Falta preencher essa linha do `.env`. |
| `redirect_uri_mismatch` no Google | O URI cadastrado difere de `https://auth.seudominio.example/auth/v1/callback`. |
| O front abre, mas o login não sai do lugar | Faltou aceitar o certificado em `api.` ou `auth.` |
| O domínio abre o site antigo | O arquivo `hosts` não foi alterado, ou o navegador guardou o endereço: `ipconfig /flushdns` e reabra o navegador. |
| Mudou o `DOMINIO` e o app chama o antigo | Faltou o `--build`. |
