# Publicar na VPS

Do servidor recém-contratado ao app no ar, com https. Usa a mesma [montagem de produção](producao-local.md) que roda no computador e no CI; muda só o `infra/producao/.env`.

Pensado para **Ubuntu** (22.04 ou mais novo). Troque nos comandos:

| No texto | Pelo seu |
|---|---|
| `seudominio.example` | domínio |
| `203.0.113.10` | IPv4 da VPS |
| `deploy` | usuário sem root |

**O domínio, o IP, os segredos e o `.env` nunca vão para o git** (o repositório é público). Uma exceção consciente: o endereço público da API (`https://api.<domínio>`) fica embutido na action `notify-deploy`, que é um repositório público à parte ([ADR 0015](../adr/0015-action-com-endereco-embutido-e-projeto-opcional.md)); o domínio é o do site e já é público. Ao pedir ajuda, cole saídas de comandos, nunca o conteúdo do `.env`.

> **O backup é preparado à parte, depois que o app está no ar** ([backup.md](backup.md)); numa VPS nova, a produção fica sem cópia até ele rodar e o ensaio de restauração dar certo. Depois de no ar, o dia a dia está em [operacao.md](operacao.md).

## 1. Proteger o servidor

### Usuário sem root

Como `root`, no primeiro acesso (pule o que o provedor já tiver feito):

```sh
adduser deploy
usermod -aG sudo deploy
```

### Chave SSH

A chave é um par de arquivos: a parte privada fica no seu computador e nunca sai dele; a pública vai para o servidor. No seu computador (PowerShell), crie uma se ainda não tiver:

```powershell
ssh-keygen -t ed25519    # aceite o caminho sugerido e ponha uma senha na chave
```

Depois instale a parte pública na conta `deploy` (os dois comandos pedem a senha criada pelo `adduser`):

```powershell
scp $env:USERPROFILE\.ssh\id_ed25519.pub deploy@203.0.113.10:chave.pub
ssh deploy@203.0.113.10 "umask 077; mkdir -p .ssh; cat chave.pub >> .ssh/authorized_keys; rm chave.pub"
```

Se o `scp` responder `Permission denied`, o provedor já instalou a sua chave no `root` e desligou a senha. Copie-a de lá, **como `root`**: `rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy`.

### SSH só por chave

**Antes de desligar a senha, prove que a chave entra.** Em outro terminal do seu computador, com a senha proibida:

```powershell
ssh -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no deploy@203.0.113.10
```

Entrando (a senha que ele pode pedir é a da chave, não a do servidor), rode `sudo true` lá dentro. **Se não entrar, não siga:** depois do próximo comando, só a chave abre o servidor. Deixe a sessão atual aberta e rode:

```sh
printf 'PermitRootLogin no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\n' \
  | sudo tee /etc/ssh/sshd_config.d/00-endurecimento.conf
sudo sshd -t && sudo systemctl reload ssh
sudo sshd -T | grep -Ei '^(port|permitrootlogin|passwordauthentication|kbdinteractiveauthentication) '
```

O último mostra o que está valendo: `port 22` e as outras três com `no`. O prefixo `00-` importa: o SSH usa o primeiro valor que lê.

**Se a porta não for 22**, o firewall abaixo trancaria você para fora: troque `OpenSSH` pela porta mostrada (`sudo ufw allow 2222/tcp`, por exemplo).

### Firewall

```sh
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH      # antes do enable, senão você se tranca para fora
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

Se o painel do provedor tiver um firewall próprio ativo, libere 22, 80 e 443 lá também.

**O Docker abre as portas que publica por fora do `ufw`.** Um `ufw deny` não protegeria um banco publicado; o que protege é o [compose](../../infra/producao/compose.yml) publicar só 80 e 443.

Para testar a porta 80 antes de ter o app, suba um servidor temporário numa pasta vazia (ele para sozinho em dois minutos) e abra `http://203.0.113.10` no navegador:

```sh
mkdir -p /tmp/teste-porta
sudo timeout 120 python3 -m http.server 80 --directory /tmp/teste-porta
```

Tem de aparecer "Directory listing for /". Não espere "conexão recusada" numa porta liberada e vazia: há provedores que descartam essa resposta, e ela parece igual a um bloqueio.

### Atualizações de segurança automáticas

```sh
sudo apt update
sudo apt install unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades    # responda Sim
apt-config dump APT::Periodic
```

`Update-Package-Lists` e `Unattended-Upgrade` têm de estar em `"1"`. Atualização de kernel só vale depois de reiniciar: se o arquivo `/var/run/reboot-required` existir, rode `sudo reboot` numa hora calma.

## 2. DNS

No painel do domínio, em **registros DNS**:

| Tipo | Nome | Aponta para |
|---|---|---|
| A | `@` | `203.0.113.10` |
| A | `api` | `203.0.113.10` |
| A | `auth` | `203.0.113.10` |
| CNAME | `www` | `seudominio.example` |

- **Nenhum registro AAAA** (IPv6). A rede do Docker da montagem não usa IPv6, e quem chegasse por ele apareceria com o IP do Docker, dividindo o mesmo limite de requisições.
- "Child nameservers" é outra coisa (servidor de DNS próprio): não cria endereço nenhum.

Confira os quatro nomes antes de seguir, porque o certificado depende disso (pode levar alguns minutos, e até algumas horas para sumir um registro antigo). Pergunte a um servidor público: o do seu roteador pode responder de memória. Este bloco roda **na VPS** (não funciona no PowerShell):

```sh
for nome in seudominio.example www.seudominio.example api.seudominio.example auth.seudominio.example; do
  nslookup "$nome" 1.1.1.1                 # o IPv4 da VPS
  nslookup -type=AAAA "$nome" 8.8.8.8      # não pode trazer endereço
done
```

## 3. Memória e disco

No primeiro deploy, as imagens são construídas na própria VPS, e a do front é a que mais pede memória. Depois, ela só as baixa ([Deploy pelo GitHub](#deploy-pelo-github)).

```sh
free -h     # coluna "available" e a linha "Swap"
df -h /     # pelo menos 10 GB livres
```

Com menos de 4 GB disponíveis e sem swap, crie 2 GB (um pedaço do disco que serve de reserva de memória):

```sh
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 4. Docker

Pelo repositório oficial ([documentação](https://docs.docker.com/engine/install/ubuntu/)):

```sh
sudo apt update
sudo apt install ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo docker run --rm hello-world
sudo docker compose version
```

**Não ponha o usuário no grupo `docker`:** quem está nele manda no servidor como `root`, sem senha. Os comandos deste guia usam `sudo`.

## 5. Baixar o código

```sh
git clone https://github.com/oabnerwilliam/dotenv.git
cd dotenv
ls -l infra/producao/Caddyfile infra/producao/01-auth.sql
```

Os dois têm de ser legíveis por todos (o último `r` em `-rw-r--r--`). Se não forem, o proxy não lê as regras e o banco nasce sem o papel do login: `chmod a+r` nos dois antes de subir.

Todos os comandos daqui em diante rodam dentro da pasta `dotenv`.

## 6. O `.env` de produção

Os segredos são gerados na própria VPS, novos, sem reaproveitar os do computador:

```sh
sudo docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/infra/producao:/producao" node:22.24.0-alpine node /producao/chaves.mjs
nano infra/producao/.env
```

O `--user` faz o arquivo ser seu, e não do `root`. Preencha só:

| Variável | O quê |
|---|---|
| `DOMINIO` | `seudominio.example`, sem `https://` |
| `OWNER_EMAIL` | e-mail Google de quem vai criar a primeira equipe |
| `GOOGLE_CLIENT_ID` | do cliente OAuth |
| `GOOGLE_CLIENT_SECRET` | entre as aspas simples que já estão lá |
| `CONTATO_NOME` | nome de quem responde pelo app, entre as aspas simples; fica público em `/privacidade` |
| `CONTATO_EMAIL` | e-mail de contato, também público. Os dois só são usados quando a imagem do front é construída na VPS |

Deixe `CADDY_CERTS` vazio e `HSTS_SEGUNDOS` comentado: são só para o computador.

Depois:

1. **Guarde uma cópia fora da VPS**, num gerenciador de senhas. Perdê-lo derruba as sessões e inutiliza as conexões já cadastradas. Não cole o conteúdo em chat, issue ou PR.
2. **Anote quando a chave de serviço vence** (um ano), com um lembrete:

   ```sh
   sudo docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/infra/producao:/producao" node:22.24.0-alpine node /producao/chaves.mjs validade
   ```

   Para trocá-la, ver [Chave de serviço](producao-local.md#chave-de-serviço).

## 7. Google

No [Google Auth Platform](https://console.cloud.google.com/auth/overview), no projeto do cliente OAuth ([como criar](google-oauth.md)):

1. **Clients:** origem `https://seudominio.example` e URI de redirecionamento `https://auth.seudominio.example/auth/v1/callback`.
2. **Audience:** **Publish app**, depois de preencher o Branding ([como](google-oauth.md#produção-páginas-e-publicação)). Com os escopos básicos (e-mail e perfil), o Google deixa entrar contas fora da lista de teste mesmo em "Testing": o login funcionar não prova que o app foi publicado, confira o estado na tela. Não há verificação do Google para esperar.

## 8. Subir pela primeira vez

Para não repetir o caminho do compose, crie o atalho `dc` (vale para o terminal aberto):

```sh
dc() { sudo docker compose -f infra/producao/compose.yml "$@"; }

dc up -d --build --wait     # só na primeira vez: constrói as imagens, migra o banco e sobe; demora
dc ps                       # todos "healthy"; o migrate não aparece porque já terminou
dc logs caddy | grep -i certificate
```

O Caddy pede os certificados ao Let's Encrypt sozinho. Se não vierem, confira o DNS e as portas 80 e 443, e espere: o Let's Encrypt limita tentativas seguidas.

### Conferir de fora

**No seu computador**, no repositório atualizado (não na VPS: de dentro dela, a conferência das portas não prova nada):

```sh
node infra/producao/conferir-publico.mjs seudominio.example
```

Tudo tem de sair `OK`. Depois, no navegador, com duas contas: entrar, criar a equipe, convidar, reservar, bloquear, ver o histórico, trocar de conta. Uma conta não convidada é recusada.

### Conferir na VPS

Entre pelo navegador e veja com que IP o login te registrou:

```sh
dc logs auth | grep '"path":"/token"' | tail -3
```

O `remote_addr` tem de ser o IP público de quem entrou. Se vier `172.x`, o limite por IP é um só para todo mundo: investigue antes de convidar.

Com o app aberto e logado, faça os três testes abaixo, **um de cada vez**. Depois de cada um, recarregue a página: você tem de continuar logado.

```sh
dc down && dc up -d --wait
```

```sh
dc up -d --force-recreate auth
```

```sh
sudo reboot    # o app volta sozinho em um ou dois minutos
```

**Nunca use `dc down -v`:** apaga o banco e os certificados.

## Deploy pelo GitHub

Depois do primeiro deploy, o app se atualiza por dois botões em **Actions** ([ADR 0011](../adr/0011-deploy-por-botao.md)):

- **Build** → **Run workflow** envia ao GHCR as imagens do último commit da `main`. A caixa **"Fazer deploy também"** publica em seguida.
- **Deploy** → **Run workflow** publica uma versão que já teve o Build, ou volta para ela. A VPS não constrói nada.

A preparação abaixo é feita **uma vez**, depois de o código do Build e do Deploy estar na `main`. Ela supõe o app já no ar (passos 1 a 8), a VPS com `uname -m` igual a `x86_64` e o SSH na porta 22.

### 1. Criar os pacotes privados (no seu computador)

A imagem do front leva o domínio dentro. Um pacote criado pelo workflow pode nascer público, porque o repositório é público, e **pacote público não volta a ser privado**. Por isso os três são criados antes, à mão, com uma imagem de teste. O Build se recusa a enviar se um deles não existir ou abrir sem login.

Gere um token clássico por [este link](https://github.com/settings/tokens/new?scopes=write:packages), com validade de um dia. Pelo link, só o `write:packages` vem marcado; marcando na tela comum, o GitHub costuma marcar junto o `repo`, que dá acesso a muito mais. Depois, no PowerShell, com o Docker ligado:

```powershell
docker login ghcr.io -u oabnerwilliam    # a senha pedida é o token
docker pull hello-world
foreach ($nome in 'api', 'migrate', 'web') {
  docker tag hello-world "ghcr.io/oabnerwilliam/dotenv-${nome}:vazio"
  docker push "ghcr.io/oabnerwilliam/dotenv-${nome}:vazio"
}
docker logout ghcr.io
```

No GitHub, no seu perfil → **Packages**, abra cada um dos três → **Package settings**:

1. Confira que está **Private**.
2. Em **Manage Actions access** → **Add Repository**, escolha `dotenv` e dê o papel **Write**.

Por fim, apague o token.

### 2. Trazer o script para a VPS

Na VPS, como `deploy`. É a última vez que se baixa o código à mão:

```sh
cd ~/dotenv && git pull
```

### 3. Usuário e chave só para o GitHub

Na VPS:

```sh
sudo adduser --disabled-password --gecos "" publicador
id publicador    # só o grupo dele: nada de sudo nem docker
```

No seu computador, gere um par de chaves só para isso. Quando pedir a senha da chave, **só Enter, duas vezes**: o GitHub não tem como digitar senha.

```powershell
ssh-keygen -t ed25519 -C dotenv-deploy -f $env:USERPROFILE\dotenv-deploy
Get-Content $env:USERPROFILE\dotenv-deploy.pub    # a parte pública, numa linha
```

Na VPS, autorize a parte **pública** (troque `COLE-A-CHAVE-PUBLICA` pela linha inteira, mantendo as aspas):

```sh
sudo install -d -m 700 -o publicador -g publicador /home/publicador/.ssh
echo 'restrict,command="sudo /usr/local/bin/dotenv-deploy" COLE-A-CHAVE-PUBLICA' \
  | sudo tee /home/publicador/.ssh/authorized_keys
sudo chown publicador:publicador /home/publicador/.ssh/authorized_keys
sudo chmod 600 /home/publicador/.ssh/authorized_keys
```

`command=` faz a chave rodar sempre o script, o que quer que o cliente peça. `restrict` tira terminal e encaminhamento de portas.

### 4. O script e a permissão dele

Na VPS, em `~/dotenv`:

```sh
sudo install -o root -g root -m 755 infra/producao/dotenv-deploy.sh /usr/local/bin/dotenv-deploy
echo "REPO=$PWD" | sudo tee /etc/dotenv-deploy.conf

echo 'publicador ALL=(root) NOPASSWD: /usr/local/bin/dotenv-deploy ""' > /tmp/dotenv-deploy.sudoers
sudo visudo -cf /tmp/dotenv-deploy.sudoers \
  && sudo install -o root -g root -m 440 /tmp/dotenv-deploy.sudoers /etc/sudoers.d/dotenv-deploy
rm /tmp/dotenv-deploy.sudoers
```

O `visudo -cf` confere antes de instalar, porque um arquivo errado em `sudoers.d` tira o `sudo` de todo mundo. O `""` proíbe argumentos.

O script é do `root` e fica fora do repositório: um merge não o altera. Quando ele mudar, publique a versão nova e repita o primeiro comando.

### 5. Conferir a chave

No seu computador:

```powershell
ssh -n -i $env:USERPROFILE\dotenv-deploy publicador@203.0.113.10 id
```

A resposta é `✖ a versão tem de ser o commit inteiro (40 caracteres)`, e **não** pode aparecer `uid=`. Para o encaminhamento de portas, rode num terminal:

```powershell
ssh -N -i $env:USERPROFILE\dotenv-deploy -L 18022:127.0.0.1:22 publicador@203.0.113.10
```

e em outro `curl.exe http://127.0.0.1:18022`. O primeiro tem de mostrar `administratively prohibited`. Encerre com Ctrl+C.

### 6. A identidade da VPS

O Deploy só conecta se a VPS apresentar esta impressão digital. No seu computador:

```powershell
ssh-keyscan -t ed25519 203.0.113.10                  # a linha que vai para o segredo
ssh-keyscan -t ed25519 203.0.113.10 | ssh-keygen -lf -
```

Na VPS, `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. O trecho `SHA256:…` dos dois tem de ser **igual**.

Se o `ssh-keyscan` do Windows falhar com `choose_kex: unsupported KEX method`, rode os dois comandos no Git Bash.

### 7. Environment e segredos

No repositório, **Settings** → **Environments** → **New environment**, com o nome `producao`. Em **Deployment branches and tags**, escolha **Selected branches and tags** e adicione só `main`. Dentro dele, em **Environment secrets**:

| Segredo | Valor |
|---|---|
| `VPS_HOST` | o IPv4 da VPS, o mesmo que começa a linha do `ssh-keyscan` |
| `VPS_SSH_KEY` | o arquivo `dotenv-deploy` inteiro (a chave **privada**), das linhas `BEGIN` à `END` |
| `VPS_KNOWN_HOSTS` | a linha do `ssh-keyscan` (sem as que começam com `#`) |

Em **Settings** → **Secrets and variables** → **Actions**, os segredos do **repositório**:

| Segredo | Valor |
|---|---|
| `DOMINIO` | `seudominio.example`, igual ao do `.env`: sem `https://` e em minúsculas |
| `CONTATO_NOME` | nome de quem responde pelo app; fica público nas páginas `/sobre`, `/privacidade` e `/termos` |
| `CONTATO_EMAIL` | e-mail de contato, também público. Sem os dois, o Build falha na imagem do front |

Depois, apague a chave do computador. Se precisar de novo, gere outra e repita os passos 3, 5 e 7.

```powershell
Remove-Item $env:USERPROFILE\dotenv-deploy, $env:USERPROFILE\dotenv-deploy.pub
```

## Publicar e voltar versão

| Quero | Faço |
|---|---|
| Publicar o que está na `main` | **Build** com "Fazer deploy também" |
| Só gerar as imagens | **Build** sem a caixa |
| Publicar imagens já geradas | **Deploy** com "versão" vazia |
| Voltar | **Deploy** com o commit anterior em "versão" (está no log da primeira publicação da versão atual) |

O log do passo "Pedir a publicação à VPS" diz a versão anterior e a nova. Depois vem a conferência de fora, a mesma do passo 8: o Deploy só fica verde com tudo `OK`. A troca derruba o app por alguns segundos.

- **Voltar não desfaz migração.** A versão antiga sobe contra o banco já migrado.
- Só dá para voltar a versões que tiveram o Build. A que foi construída na VPS não está no GHCR.
- O Build recusa código que não passou no CI. Logo depois do merge não é preciso esperar o CI da `main`: se o conteúdo é idêntico ao do PR e o CI do PR está verde, ele constrói na hora ([ADR 0018](../adr/0018-build-aproveita-o-ci-do-pr.md)). Se o CI da `main` falhar depois, o GitHub avisa, e a versão pode já estar no ar.
- Merge e PR não enviam nem publicam nada.
- Os três pacotes têm de continuar **privados**: nunca mude a visibilidade deles.

Se uma versão sobe mas não fica saudável, o Deploy fica vermelho e **não volta sozinho**: publique a anterior. **Antes, guarde o motivo**, porque o próximo Deploy apaga o arquivo e recria os contêineres: `sudo cat /var/log/dotenv-deploy.log` e `dc logs --tail 50 api`.

Um Deploy cancelado no GitHub pode continuar rodando na VPS. O seguinte responde "há outro deploy em andamento": espere alguns minutos.

Se o **primeiro** Deploy der errado, não há anterior no GHCR. Na VPS, apague as linhas `REGISTRO=` e `TAG=` do `.env`, rode `git checkout main`, `dc up -d --wait` e `dc up -d --force-recreate --no-deps caddy` (o compose não percebe mudança no `Caddyfile`): as imagens construídas lá continuam no disco. Depois de confirmar que o primeiro Deploy deu certo, elas podem ser apagadas: `sudo docker image rm env-producao-api:local env-producao-migrate:local env-producao-web:local`.

### Na VPS, depois do primeiro Deploy

O `.env` passa a ter `REGISTRO` e `TAG`, e o atalho `dc` continua valendo para a versão publicada, inclusive depois de reiniciar o servidor.

- **Não rode `git pull` nem `git checkout`:** quem escolhe o código é o Deploy.
- **Não rode `dc build` nem `dc up --build`:** trocaria a imagem publicada por uma construída ali.
- Não edite arquivos do repositório lá: o Deploy para se encontrar um alterado.

```sh
grep -E '^(REGISTRO|TAG)=' infra/producao/.env    # a versão no ar
dc ps                                             # as imagens vêm de ghcr.io
```

### Se a migração falhar no Deploy

A versão anterior continua no ar. O motivo fica só na VPS, porque pode citar dados do banco:

```sh
sudo cat /var/log/dotenv-deploy.log
```

**Não rode `dc up`** até resolver. A migração pode ter ficado pela metade, e todo `migrate` para com o erro `P3009`, inclusive o de um Deploy da versão anterior. Desfaça à mão o que ficou (`dc exec db psql -U postgres`) e marque-a como desfeita **com a imagem da versão nova**, que já está baixada:

```sh
sudo env REGISTRO=ghcr.io/oabnerwilliam/dotenv TAG=COMMIT-DA-VERSAO-NOVA \
  docker compose -f infra/producao/compose.yml run --rm --no-deps migrate \
  node_modules/.bin/prisma migrate resolve --rolled-back NOME_DA_MIGRACAO
```

Depois corrija a migração e publique a versão corrigida, ou volte com o Deploy.

### Comandos do guia local

Nas seções do [guia local](producao-local.md), na VPS, use `dc` onde houver `docker compose -f infra/producao/compose.yml`, e o `docker run` do passo 6 onde houver `node infra/producao/chaves.mjs` (trocando o `validade` do fim pelo comando pedido). Sem isso, o Docker responde "permission denied". A seção "Atualizar" de lá **não** vale na VPS.

## Membro que perdeu o acesso

Se a conta de um membro foi excluída no login e criada de novo, o app religa pelo e-mail verificado ([ADR 0004](../adr/0004-religar-membro-pelo-email.md)). Se ele vê "sem permissão", a conta antiga ainda existe, e a saída é excluí-la de vez. **Antes, confirme quem controla o e-mail:** quem o controlar entra com o papel daquele membro. Quem saiu da equipe deve ser removido dela.

O id da conta antiga está no banco do app. **Não procure pelo e-mail no banco do login:** a conta excluída fica lá com o e-mail embaralhado, e a busca só acha a nova.

```sh
dc exec db psql -U postgres -c "select supabase_id from public.users where email = 'pessoa@acme.example';"
```

O app grava o e-mail em minúsculas: escreva-o assim na busca. Com esse `supabase_id`:

```sh
dc exec api node -e "fetch(process.env.SUPABASE_URL+'/auth/v1/admin/users/'+process.argv[1],{method:'DELETE',headers:{Authorization:'Bearer '+process.env.SUPABASE_SECRET_KEY}}).then(r=>console.log(r.status))" COLE-O-ID
```

A resposta é `200`. No próximo acesso, a pessoa volta como membro.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Sem certificado, navegador recusa o site | DNS ainda não aponta para a VPS, AAAA sobrando, ou 80/443 fechadas. Ver `dc logs caddy`. |
| `redirect_uri_mismatch` no Google | O URI cadastrado difere de `https://auth.seudominio.example/auth/v1/callback`. |
| "Acesso bloqueado" no Google para uma conta convidada | O administrador do Google Workspace da pessoa bloqueia apps de terceiros. |
| O build morre sem mensagem ou com `Killed` | Faltou memória: ver o passo 3. |
| `required variable ... is missing a value` | Falta preencher essa linha do `.env`. |
| Build: "O CI da main não passou nesse commit" | Veja a execução do CI na `main`. Falha passageira: rode de novo os trabalhos que falharam e espere terminar. |
| Build: "O CI da main ainda não terminou e ..." | O CI do PR não serve para este commit (a mensagem diz por quê): espere o da `main`. |
| Build: o pacote "não existe ou o repositório não tem acesso" | Falta o passo 1 do [Deploy pelo GitHub](#deploy-pelo-github). |
| Build: o pacote "é PÚBLICO" | Apague o pacote no GitHub e refaça o passo 1. O domínio que estava nele já pode ter sido visto. |
| Deploy: "não achei a imagem" | Essa versão não teve o Build. |
| Deploy: "há arquivos alterados" | Alguém editou o repositório na VPS: `git status` e `git restore`. |
| Deploy: `Permission denied (publickey)` | `VPS_SSH_KEY` incompleta, ou a parte pública não está em `authorized_keys`. |
| Deploy: `Host key verification failed` | `VPS_KNOWN_HOSTS` não começa pelo mesmo endereço de `VPS_HOST`, ou a VPS foi reinstalada. |
| `permission denied` ao ler o `.env` | Ele ficou do `root`: `sudo chown "$(id -u):$(id -g)" infra/producao/.env`. |

Logs: `dc logs -f api` (ou `auth`, `caddy`, `db`, `web`, `migrate`).
