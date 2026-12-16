# Backup e restauração do banco

O banco da VPS é um volume do Docker: se o disco morrer ou um `down -v` escapar, o app perde tudo. Este guia prepara um backup **diário, cifrado e enviado para fora da VPS**, e ensina a restaurá-lo. O desenho e as alternativas estão no [ADR 0012](../adr/0012-backup-cifrado-para-fora-da-vps.md).

```text
VPS:  pg_dump ──► age (chave PÚBLICA) ──► rclone ──► balde (B2 ou R2)
                                                      ├─ diario/   14 dias
                                                      └─ semanal/  8 semanas (os de domingo)
Você: chave PRIVADA do age + cópia do .env, no gerenciador de senhas
```

> **Backup que ninguém restaurou não conta.** Faça o [ensaio](#ensaiar-a-restauração) antes de dar a produção como pronta e repita a cada trimestre.

## O que há no backup, e o que não há

| Está no dump | Fica de fora (guarde à parte) |
|---|---|
| O schema `public`: equipes, projetos, ambientes, reservas, histórico, conexões (os tokens **já cifrados**) | O `.env` inteiro (senhas do banco, `CONNECTION_ENCRYPTION_KEY`, `GOTRUE_JWT_KEYS`, chave de serviço) |
| O schema `auth`: as contas do login (sem elas, ninguém entra) | A **chave privada** do `age`, que abre os dumps |
| | Os papéis do Postgres (`supabase_auth_admin`): nascem no `01-auth.sql`, na criação do banco vazio |
| | Os certificados do Caddy: o Let's Encrypt emite de novo |

**Sem a `CONNECTION_ENCRYPTION_KEY` do `.env`, a restauração devolve as conexões inutilizadas** (os tokens estão no dump, mas ninguém os abre). Guarde o `.env` e a chave do `age` **no mesmo lugar seguro**, e atualize a cópia sempre que trocar um segredo. Quem perder a chave privada perde todos os backups.

## Preparar (uma vez)

Depende de o app já estar no ar ([vps.md](vps.md)). Os passos 1 e 2 são no seu computador; o resto, na VPS.

### 1. A chave do backup (no seu computador)

Instale o [age](https://github.com/FiloSottile/age) (`winget install FiloSottile.age` ou, pelo scoop, `scoop bucket add extras` e `scoop install age` no Windows; `brew install age` no Mac) e gere o par **numa pasta fora do repositório**, para a chave privada não ir parar num commit:

```powershell
age-keygen -pq=false -o chave-backup.txt
```

O `-pq=false` pede a chave comum. Sem ele, o age 1.4 gera uma chave pós-quântica (`age1pq1…`, com quase 2 mil caracteres), que o script recusa e que o `age` do `apt` na VPS não conhece. Versões antigas do age não têm a opção: nelas, rode sem.

O comando mostra `Public key: age1…` (62 caracteres): **é a chave pública**, que vai para a VPS. O arquivo `chave-backup.txt` tem a **privada** (`AGE-SECRET-KEY-…`): guarde o conteúdo no gerenciador de senhas, junto da cópia do `.env`, e **não a copie para a VPS nem para o git**. Apague o arquivo solto depois de guardar.

### 2. O balde (no site do provedor)

Crie, no **Backblaze B2** ou no **Cloudflare R2**:

1. Um balde **privado** (nome qualquer, por exemplo `dotenv-backups`).
2. Uma chave de acesso **só desse balde**, com leitura, escrita e permissão de listar e apagar (a limpeza da retenção apaga). Anote o ID e o segredo da chave, que o provedor mostra uma vez.
3. **B2:** o `rclone delete` do B2 só **esconde** a versão; sem uma regra, o espaço nunca é liberado. Em *Lifecycle Settings*, use uma regra personalizada que apague as versões escondidas depois de **7 dias** (`daysFromHidingToDeleting`). Esses 7 dias dão tempo de recuperar um apagamento **por engano**, mas não seguram quem invadir a VPS (ver [Limites](#limites)). **R2:** nada a ajustar.
4. **B2, opcional e recomendado: Object Lock.** Ative-o no balde e defina a **retenção padrão de 14 dias** (só ativar, sem o prazo, não trava nada). Um dump com menos de 14 dias não pode ser apagado de vez, nem por quem tem a chave. Saiba antes: o Object Lock **não pode ser desativado** depois, pelo painel o modo é o *compliance* (nem você apaga antes do prazo) e os arquivos enviados antes de ativar não ficam travados. A limpeza do script continua funcionando, porque só esconde arquivos mais velhos que o prazo.

### 3. Programas e acesso ao balde (na VPS)

```sh
sudo apt update && sudo apt install age rclone
rclone version
sudo rclone config
```

No `rclone config`: `n` (novo remoto), nome **`dotenv`**, e o tipo:

- **B2:** `b2`; o *account* é o ID **da chave** (`keyID`, e não o Account ID da conta) e o *key* é o segredo. Deixe `hard_delete` no padrão (`false`).
- **R2:** `s3`, provedor `Cloudflare`, o ID e o segredo da chave, e o `endpoint` do balde (`https://<ID-DA-CONTA>.r2.cloudflarestorage.com`, que o painel do R2 mostra). Em "Edit advanced config", responda `y` e ligue `no_check_bucket` (`true`): uma chave de um balde só não pode criar nem listar balde, e o rclone falharia com `AccessDenied`. **O R2 pede um rclone recente** (o provedor `Cloudflare` entrou na série 1.60): o do `apt` do Ubuntu 22.04 é mais velho, então use o [método oficial](https://rclone.org/install/) se a lista do `rclone config` não mostrar `Cloudflare`.

**Confira onde a chave ficou:** o serviço do backup lê `/root/.config/rclone/rclone.conf` (está no `.service`), que só o `root` acessa.

```sh
sudo rclone config file     # tem de dizer /root/.config/rclone/rclone.conf
```

Teste o que o backup vai fazer, escrever, listar e apagar (troque `dotenv-backups` pelo nome do balde):

```sh
echo teste | sudo rclone rcat dotenv:dotenv-backups/copias/teste.txt
sudo rclone lsf dotenv:dotenv-backups/copias
sudo rclone deletefile dotenv:dotenv-backups/copias/teste.txt
```

Os três têm de dar certo. Não use `rclone lsd dotenv:`: listar balde é permissão que a chave restrita não tem.

### 4. A configuração do backup (na VPS)

```sh
sudo install -m 600 -o root -g root /dev/null /etc/dotenv-backup.conf
sudoedit /etc/dotenv-backup.conf
```

Com este conteúdo (troque a chave pública pela do passo 1 e o caminho, se o repositório não estiver em `/home/deploy/dotenv`):

```ini
REPO=/home/deploy/dotenv
AGE_RECIPIENTE=age1…a-chave-pública-do-passo-1
DESTINO=dotenv:dotenv-backups/copias
# Opcional: um verificador externo que avisa quando o aviso NÃO chega (ver "Saber se está rodando").
# BACKUP_PING_URL=
```

O script recusa tudo o que não for uma chave pública (`age1…`): uma chave privada colada aqui seria um erro, e ele nem a repete na tela.

### 5. Instalar o script e o timer (na VPS)

**Os arquivos chegam à VPS pelo Deploy**, e não por `git pull` (que o [guia da VPS](vps.md#na-vps-depois-do-primeiro-deploy) proíbe): publique uma versão que já os contenha e, na VPS, em `~/dotenv` (o repositório fica no commit publicado):

```sh
sudo install -o root -g root -m 755 infra/producao/dotenv-backup.sh /usr/local/bin/dotenv-backup
sudo install -o root -g root -m 644 infra/producao/dotenv-backup.service infra/producao/dotenv-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dotenv-backup.timer
systemctl list-timers dotenv-backup.timer       # a próxima execução (03:30, com uns minutos de folga)
```

O script é do `root` e fica fora do repositório: um merge não o altera. **Quando ele mudar, reinstale** depois do Deploy que o trouxe (o primeiro e o segundo `install`, e `daemon-reload`).

### 6. O primeiro backup (na VPS)

```sh
sudo systemctl start dotenv-backup.service      # espera terminar
sudo journalctl -u dotenv-backup --no-pager -n 20
sudo cat /var/lib/dotenv-backup/ultimo-sucesso
sudo rclone ls dotenv:dotenv-backups/copias
```

O log termina com `✔ Backup dotenv-…dump.age (… bytes) enviado`, e o arquivo aparece em `diario/`. Se aparecer `! não consegui limpar semanal/` (a pasta só existe depois do primeiro domingo, e alguns provedores reclamam de limpar pasta inexistente), é só ruído até lá. Qualquer outro `!` merece atenção: a limpeza não está funcionando e o balde vai crescer. Se falhar, a mensagem diz a etapa (dump, cifra ou envio); nada é apagado do balde numa falha.

Agora faça o [ensaio da restauração](#ensaiar-a-restauração).

## Saber se está rodando

```sh
sudo cat /var/lib/dotenv-backup/ultimo-sucesso    # a data de hoje ou de ontem, e o nome do arquivo
systemctl list-timers dotenv-backup.timer
sudo journalctl -u dotenv-backup --no-pager -n 30
```

**Uma falha do timer não avisa ninguém.** Por isso a conferência semanal ([operacao.md](operacao.md#rotina)) e, se quiser, um aviso externo: crie num serviço de verificação de rotinas (o plano gratuito do healthchecks.io serve) um check com período de **1 dia** e tolerância de algumas horas, e ponha o endereço em `BACKUP_PING_URL`. O script o chama ao terminar com sucesso (e `/fail` no fim do endereço, ao falhar); se o aviso não chegar no dia, o serviço escreve para você. O endereço é um segredo (quem o tem pode fingir sucesso): fica só no `/etc/dotenv-backup.conf`. Erros de configuração e a trava ("há outro backup em andamento") não chamam o `/fail`: quem os revela é o aviso do dia que não chegou.

## Restaurar

A restauração **sempre começa num banco recém-criado pelo compose**, porque é o `01-auth.sql` que cria o papel `supabase_auth_admin` e o schema do login, e o `pg_dump` não os leva. Com o `.env` certo (as mesmas senhas, chaves e `CONNECTION_ENCRYPTION_KEY`), os passos são os mesmos no ensaio, numa VPS nova ou no mesmo servidor.

### Ensaiar a restauração

No seu computador, com o Docker, **sem tocar na produção**. Tudo acontece dentro de uma pasta nova, **fora de outro clone do repositório**, que no fim é apagada:

```powershell
git clone https://github.com/oabnerwilliam/dotenv.git ensaio
cd ensaio
function ensaio { docker compose -p ensaio -f infra/producao/compose.yml @args }
```

O `-p ensaio` dá ao ensaio volumes próprios: nada do que está abaixo alcança a produção.

1. **Baixe e abra o dump, dentro da pasta `ensaio`.** Pelo painel do provedor, ou pelo `rclone` (com o mesmo remoto configurado). Recrie o arquivo `chave-backup.txt` a partir do gerenciador de senhas, também aqui dentro:

   ```powershell
   rclone ls dotenv:dotenv-backups/copias/diario
   rclone copyto dotenv:dotenv-backups/copias/diario/dotenv-AAAAMMDDTHHMMSSZ.dump.age backup.dump.age
   age -d -i chave-backup.txt -o backup.dump backup.dump.age
   ```

   O `age` pode avisar que um computador quântico poderia decifrar o arquivo: é esperado com a chave comum. O `backup.dump` está **sem cifra**, e o `chave-backup.txt` é a chave de tudo: os dois saem no último passo.
2. Ponha em `infra/producao/.env` a **cópia do `.env` de produção** (do gerenciador de senhas), sem rodar o `chaves.mjs`: o ensaio tem de usar os segredos de verdade. Ajuste **só essa cópia**, nunca o `.env` da VPS: apague as linhas `REGISTRO=` e `TAG=`, se houver (as imagens privadas do GHCR não baixam aqui; serão construídas), troque `CADDY_CERTS=` por `CADDY_CERTS=local_certs` e acrescente no fim:

   ```ini
   PORTA_HTTP=127.0.0.1:18080
   PORTA_HTTPS=127.0.0.1:18443
   CODE_SYNC_INTERVAL_SECONDS=0
   TRACKER_SYNC_INTERVAL_SECONDS=0
   RELEASE_CHECK_INTERVAL_SECONDS=0
   ```

   As duas primeiras evitam as portas 80 e 443. **As três últimas desligam as leituras automáticas:** a API restaurada tem as conexões reais e a chave que as abre, e sem isso ela chamaria o GitHub e o gerenciador de tarefas, de verdade, a partir do seu computador.
3. Suba só o banco, vazio (cria o papel e o schema do login):

   ```powershell
   ensaio up -d --wait db
   ```
4. Restaure (o arquivo entra no contêiner por `cp`, que funciona igual no Windows):

   ```powershell
   ensaio cp backup.dump db:/tmp/backup.dump
   ensaio exec -T db pg_restore -U postgres -d postgres --clean --if-exists --exit-on-error /tmp/backup.dump
   ensaio exec -T db rm /tmp/backup.dump
   ```

   Sem nenhuma saída e sem erro, a restauração terminou. Qualquer erro para tudo: **não siga com um banco pela metade**. Recomece do passo 3 (`ensaio down -v` zera o ensaio).
5. Suba o resto, **a API contra o banco restaurado** (a primeira vez constrói as imagens, e demora):

   ```powershell
   ensaio up -d --build --wait
   ensaio ps
   ensaio exec -T api node -e "fetch('http://127.0.0.1:3333/health').then(async (r) => console.log(r.status, await r.text()))"
   ```

   Todos `healthy`, e a API responde `200` com `"database":"up"`. O `migrate` roda de novo e não aplica nada.
6. Compare com a produção. Rode o mesmo comando aqui e na VPS (`dc exec -T db psql …`): os números têm de bater, a menos das mudanças do dia:

   ```powershell
   ensaio exec -T db psql -U postgres -c "select (select count(*) from auth.users) contas, (select count(*) from public.users) pessoas, (select count(*) from public.teams) equipes, (select count(*) from public.connections) conexoes"
   ```
7. Limpe tudo, **inclusive a cópia do `.env`, a chave e o dump sem cifra** (estão todos dentro da pasta):

   ```powershell
   ensaio down -v
   cd ..
   Remove-Item -Recurse -Force ensaio
   ```

Anote a data do ensaio no seu lembrete. O `pnpm smoke:stack` repete o mesmo ciclo a cada CI, com dados fictícios, para garantir que o procedimento deste guia continua valendo.

### Restaurar de verdade

**Depois de restaurar, repita as exclusões de dados** atendidas desde a data do dump ([excluir-dados.md](excluir-dados.md)): o backup traz de volta o que foi apagado.

**Banco perdido ou corrompido, na mesma VPS.** É destrutivo: confira o dump no [ensaio](#ensaiar-a-restauração) antes. **Leve o dump para a VPS e confira-o antes de apagar qualquer coisa**: se a cópia falhar, a produção ainda tem banco.

Do computador, com o `backup.dump` aberto (o download e o `age -d` do passo 1 do ensaio valem em qualquer pasta, não só dentro do clone): `scp backup.dump deploy@203.0.113.10:dotenv/`. Na VPS, em `~/dotenv`, **um bloco de cada vez**:

```sh
chmod 600 backup.dump      # o scp do Windows costuma deixá-lo legível por todos
sha256sum backup.dump      # compare com Get-FileHash backup.dump, no computador
# Se o banco atual ainda abrir, guarde uma cópia (sem cifra: só para você, e apague depois):
(umask 077; dc exec -T db pg_dump -U postgres -Fc postgres > ../antes.dump)

dc down                                  # sem -v
sudo docker volume rm env-producao_banco # apaga o banco atual
dc up -d --wait db                       # banco novo e vazio, com o papel do login
```

Só então, restaure e, **se o `pg_restore` não terminar sem erro, pare aqui**: não suba o app com um banco pela metade. Recomece do `dc down` e do `volume rm`.

```sh
dc cp backup.dump db:/tmp/backup.dump
dc exec -T db pg_restore --list /tmp/backup.dump > /dev/null    # o arquivo abre? Se der erro, o dump está estragado: pare
dc exec -T db pg_restore -U postgres -d postgres --clean --if-exists --exit-on-error /tmp/backup.dump
dc exec -T db rm /tmp/backup.dump
```

Sem erro, suba tudo:

```sh
dc up -d --wait
```

Confira com o roteiro do [passo 8 da VPS](vps.md#8-subir-pela-primeira-vez) e entre no app. Por fim, apague os dumps abertos da VPS (`rm backup.dump ../antes.dump`).

**VPS nova.** Siga o [guia da VPS](vps.md) do passo 1 ao 5, **ponha o `.env` guardado no lugar** (em vez de gerar um) e, no lugar do passo 8, restaure como acima: `dc up -d --wait db`, os três comandos de restauração e `dc up -d --build --wait`. Se o `.env` tiver `REGISTRO` e `TAG`, apague-as até refazer o [preparo do Deploy](vps.md#deploy-pelo-github). Aponte o DNS para o IP novo.

**Código e dump de versões diferentes.** O `migrate` aplica o que faltar ao subir. Um dump **mais novo** que o código (voltou-se de versão) segue o mesmo limite do Deploy: a versão antiga sobe contra o banco já migrado.

## Trocar a chave do backup

Gere outro par (passo 1), troque `AGE_RECIPIENTE` em `/etc/dotenv-backup.conf` e rode `sudo systemctl start dotenv-backup.service` para confirmar. **Guarde a chave privada antiga** até saírem da retenção (8 semanas) os dumps que ela abre.

## Limites

- **Um dia de perda, no pior caso.** O dump é diário; o que foi gravado depois dele se perde.
- **A cópia semanal é a do dia em que o script roda num domingo.** Com a VPS desligada num domingo, essa semana fica sem ela (os diários seguem).
- **Reinstalar o script depois de voltar versão** só funciona se o commit voltado ainda tiver os arquivos do backup; se não tiver, o `install` falha e o script instalado continua valendo.
- **A chave do balde na VPS também apaga backups.** Quem invadir a VPS pode apagá-los **de vez**: a regra de 7 dias do passo 2 não impede isso, porque só vale para o que foi escondido. No B2, o Object Lock do passo 2 segura os dumps com menos de 14 dias; os mais antigos seguem expostos. Outro caminho é uma chave **sem** permissão de apagar (ainda pode escondê-los, e você tem os 7 dias para notar), com a retenção feita por uma regra do próprio balde (apagar `diario/` depois de ~15 dias e `semanal/` depois de ~60). O backup continua valendo com essa chave: a limpeza do script só avisa no journal (`! não consegui limpar`).
- O backup lê o banco enquanto o app roda (um `pg_dump` consistente, sem parar nada). Em dias muito movimentados ele pode demorar um pouco mais; o timer espera até 2 horas.
- O dump tem e-mails. **Nunca o cole** em chat, issue ou PR, e apague as cópias abertas quando acabar.
