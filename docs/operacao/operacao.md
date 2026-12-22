# Operar o app no ar

O dia a dia da produção, em um lugar só. Os passos longos estão em [vps.md](vps.md) (preparar, publicar e voltar versão) e [backup.md](backup.md) (backup e restauração). Aqui ficam o resumo e o que não cabe lá.

Nos comandos, `seudominio.example` é o seu domínio e `dc` é o atalho do [passo 8 do guia da VPS](vps.md#8-subir-pela-primeira-vez): `dc() { sudo docker compose -f infra/producao/compose.yml "$@"; }`, dentro da pasta `dotenv`. **O domínio, o IP e os segredos nunca vão para o git.**

## Quero…

| Quero | Faço |
|---|---|
| Ver se está tudo de pé | `dc ps`: todos `healthy` (o `migrate` não aparece, porque já terminou). De fora: `node infra/producao/conferir-publico.mjs seudominio.example`, tudo `OK` |
| Publicar ou voltar uma versão | Actions → **Build** ou **Deploy** ([guia](vps.md#publicar-e-voltar-versão)). Nada de `git pull` nem `dc build` na VPS |
| Ler os logs | [Logs](#logs) |
| Saber se o certificado está bom | [Certificados](#certificados) |
| Trocar um segredo | [Segredos](#segredos) |
| Saber se o backup está rodando | `sudo cat /var/lib/dotenv-backup/ultimo-sucesso` ([backup](backup.md#saber-se-está-rodando)) |
| Restaurar o banco | [backup.md](backup.md#restaurar) |
| Atender um pedido de exclusão de dados | [excluir-dados.md](excluir-dados.md), em até 15 dias |
| Reiniciar a VPS | `sudo reboot`: tudo volta sozinho (`restart: unless-stopped`) em um ou dois minutos |

**Nunca use `dc down -v`:** apaga o banco e os certificados.

## Logs

```sh
dc logs --tail 100 api          # os últimos 100 do serviço
dc logs -f --since 1h caddy     # seguindo, só da última hora
```

Serviços: `api`, `auth`, `caddy`, `db`, `web` e `migrate`. Há mais dois lugares:

| O quê | Onde |
|---|---|
| Saída do último Deploy (migração, subida) | `sudo cat /var/log/dotenv-deploy.log` (cada Deploy a reescreve) |
| Backup | `sudo journalctl -u dotenv-backup --no-pager -n 50` |

**Rotação:** o Docker guarda no máximo 5 arquivos de 10 MB por serviço (`json-file`, no [compose](../../infra/producao/compose.yml)). Os mais antigos somem sozinhos, e os logs de um contêiner **recriado** (Deploy, `up --force-recreate`) começam do zero. Para um problema que já passou, guarde o log antes de recriar.

Não cole logs inteiros em chat, issue ou PR: podem ter e-mails, IPs e trechos de consulta.

## Certificados

O Caddy pede e renova os três certificados (`seudominio.example`, `api.` e `auth.`) ao Let's Encrypt, sozinho, por volta de 30 dias antes de vencerem. **Você só precisa conferir**, de vez em quando:

```sh
echo | openssl s_client -connect seudominio.example:443 -servername seudominio.example 2>/dev/null | openssl x509 -noout -dates
dc logs caddy | grep -iE 'obtained|renew|error' | tail
```

`notAfter` tem de estar a mais de 15 dias. Repita com `api.` e `auth.` no lugar do domínio.

Se a renovação falhar, as causas são as do primeiro certificado: o DNS não aponta mais para a VPS (nem tem registro AAAA, ver o [passo 2](vps.md#2-dns)), as portas 80 e 443 foram fechadas, ou o volume `caddy_dados` foi apagado (aí o Let's Encrypt limita as tentativas seguidas). Corrija a causa e espere: o Caddy tenta de novo sozinho.

## Segredos

Todos ficam no `infra/producao/.env` da VPS, **com uma cópia fora dela** (gerenciador de senhas), junto da chave privada do backup. Depois de trocar qualquer um, atualize a cópia.

| Segredo | Quando trocar e como |
|---|---|
| `SUPABASE_SECRET_KEY` (chave de serviço) | **Vence em um ano.** `chaves.mjs validade` mostra a data; `chaves.mjs servico` reemite só ela; depois `dc up -d api`. Passo a passo em [producao-local.md](producao-local.md#chave-de-serviço), com o `docker run` do [passo 6](vps.md#6-o-env-de-produção). Vencida, o app continua para quem é membro, mas ninguém consegue remover um membro nem criar equipe |
| `GOOGLE_CLIENT_SECRET` | No Google Auth Platform, gere o novo segredo do cliente, troque no `.env` e rode `dc up -d auth`. Quem está logado não cai |
| `POSTGRES_PASSWORD` e `AUTH_DB_PASSWORD` | A senha também está **dentro do banco** (o `01-auth.sql` só roda na criação): mudar só o `.env` quebra a conexão. Troque o papel (`dc exec db psql -U postgres -c "ALTER ROLE postgres PASSWORD 'nova'"` e o mesmo para `supabase_auth_admin`), edite o `.env` com os mesmos valores e rode `dc up -d`. Os valores com `$` ou aspas pedem cuidado: use só letras e números ao trocar à mão |
| `GOTRUE_JWT_KEYS` e `GOTRUE_JWT_SECRET` | **Derruba todas as sessões** e invalida a chave de serviço ([ADR 0009](../adr/0009-gotrue-isolado.md)): gere tudo de novo e reemita a chave de serviço. Só em caso de vazamento |
| `CONNECTION_ENCRYPTION_KEY` | Suba `CONNECTION_ENCRYPTION_KEY_VERSION` e ponha a chave antiga em `CONNECTION_ENCRYPTION_OLD_KEYS` (`versão:chave`), senão as conexões já cadastradas deixam de abrir. Os backups guardam as conexões cifradas com a chave **da época**: guarde as antigas enquanto houver backup que as use |
| Chave privada do backup (`age`) | [backup.md](backup.md#trocar-a-chave-do-backup) |
| Chave de acesso ao balde | Crie outra no provedor, rode `sudo rclone config` para trocar a do remoto `dotenv`, teste com `sudo systemctl start dotenv-backup` e só então apague a antiga |
| Chave SSH do Deploy | [vps.md, passos 3, 5 e 7 do Deploy](vps.md#deploy-pelo-github) |

## O aviso do pipeline: 409

O `notify-deploy` (a action que o CI dos projetos chama) responde **409 `CONFLICT`** quando outro processo do mesmo projeto está mexendo nos ambientes e a API não conseguiu a trava no prazo. Nada é gravado. **A resposta pede uma nova tentativa**: rode o passo de novo (re-run do job).

Desde a v2.1.0, a action **repete o aviso sozinha** quando recebe 409: até 3 tentativas, com 2 s de espera. O `curl --retry 3` continua cuidando de timeouts, 429 e 5xx. Se as três tentativas falharem, o passo falha (ou avisa, com `fail-on-error: 'false'`) e só então o job é refeito à mão.

## O aviso do pipeline sem token (OIDC)

Quem usa o GitHub Actions pode avisar sem guardar token: o job prova de qual repositório vem pela identidade que o GitHub assina ([ADR 0014](../adr/0014-aviso-do-pipeline-por-oidc.md)). Para isso funcionar na instalação:

- **A API precisa alcançar `token.actions.githubusercontent.com`** (saída https) para buscar as chaves públicas do GitHub. Sem isso, o aviso por identidade responde 500 (a action tenta de novo) e o aviso por token segue normal. As chaves ficam em cache em memória, por instância.
- **`PUBLIC_API_URL` precisa estar definida** (em produção ela já é obrigatória): é a audiência do JWT. Sem ela, o painel mostra a seção como indisponível. Ela precisa ser igual à `url` que os workflows usam.
- **O endereço oficial está embutido na action** (`PADRAO_URL`, no `notify.sh` do repositório `dotenv-actions`) e vale quando o workflow não informa `url` nem `ENV_API_URL`. Ele precisa ser igual à `PUBLIC_API_URL`. **Se o domínio da API mudar**, publique uma nova versão da action com o endereço novo e mova a tag `v2`; quem fixou por SHA ou não atualizou precisa passar `url` até lá. Quem hospeda outro .env informa `url` (sem ela, o token ou o JWT iria ao endereço oficial; o log da action avisa quando isso acontece).
- **O `project` é opcional no aviso por identidade** ([ADR 0015](../adr/0015-action-com-endereco-embutido-e-projeto-opcional.md)): sem o cabeçalho `X-Project-Id`, a API só aceita um repositório **já confirmado** (que já fez um primeiro aviso com o projeto), em um único projeto ativo. Um 401 sem `project` costuma ser isto: o repositório ainda não foi confirmado, ou está confirmado em mais de um projeto (então o workflow precisa citar o projeto). Só uma API com esta versão aceita o aviso sem `project`: faça o deploy da API **antes** de tirar o `project` dos workflows. O 401 também aparece de repente quando um projeto arquivado que tinha o mesmo repositório confirmado é **desarquivado**: o repositório passa a estar em dois projetos ativos, e os workflows de ambos precisam citar o `project`.
- Só o GitHub Actions na nuvem (`github.com`) é aceito; GitHub Enterprise Server fica de fora.
- Repositório **renomeado** continua valendo (vale o número). Repositório **transferido para outro dono** ou apagado e recriado com o mesmo nome recebe 401: remova-o no painel e autorize de novo.

## Abrir a criação de equipes

Por padrão só o `OWNER_EMAIL` cria equipe. Com `OPEN_TEAMS=true` no `.env` da VPS (e `dc up -d`), qualquer pessoa com e-mail verificado e sem equipe cria a sua, até `TEAM_CREATION_LIMIT` (3) por conta.

**Antes de ligar:** a tela de consentimento do Google precisa aceitar qualquer conta, e não só os usuários de teste ([google-oauth.md](google-oauth.md)).

**Limites por conta (busca por nome e pedidos de entrada)** ficam na memória da API, e valem **por instância**: com uma API só (o caso do compose de produção), o limite é o configurado; com mais de uma, cada uma conta a sua e o limite real fica multiplicado. Antes de subir uma segunda instância, a contagem precisa passar para o banco. O limite por IP (`RATE_LIMIT_PER_MINUTE`) tem a mesma característica.

## Rotina

| Quando | O quê |
|---|---|
| Toda semana | `sudo cat /var/lib/dotenv-backup/ultimo-sucesso`: a data tem de ser de hoje ou de ontem; e `sudo journalctl -u dotenv-backup --since "7 days ago" | grep -F "! "` não pode mostrar avisos de limpeza (o balde estaria crescendo). Com o aviso externo ligado, ele avisa por você o dia que falhar |
| Todo mês | `df -h /` (Docker e imagens velhas ocupam disco) e `dc ps`; se existir `/var/run/reboot-required`, reinicie numa hora calma |
| **A cada 3 meses** | **Ensaiar a restauração** do backup mais recente ([backup.md](backup.md#ensaiar-a-restauração)) e anotar a data aqui, no seu lembrete. Backup que ninguém restaurou não conta |
| Todo ano | Chave de serviço (acima) e o certificado do Google, se o painel avisar |
