# Publicar na VPS

Do servidor recém-contratado ao app no ar, com https. Usa a mesma [montagem de produção](producao-local.md) que roda no computador e no CI; muda só o `infra/producao/.env`.

Pensado para **Ubuntu** (22.04 ou mais novo). Troque nos comandos:

| No texto | Pelo seu |
|---|---|
| `seudominio.example` | domínio |
| `203.0.113.10` | IPv4 da VPS |
| `deploy` | usuário sem root |

**O domínio, o IP, os segredos e o `.env` nunca vão para o git** (o repositório é público). Ao pedir ajuda, cole saídas de comandos, nunca o conteúdo do `.env`.

> **Ainda não há backup** (é a história 06). Até lá, não guarde no app nada que você não possa perder.

## 1. Proteger o servidor

### Usuário sem root e SSH só por chave

Como `root`, no primeiro acesso (pule o que o provedor já tiver feito):

```sh
adduser deploy
usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy   # a mesma chave SSH
```

**Antes de fechar o `root`, entre como `deploy` em outro terminal** e rode `sudo true`. Depois:

```sh
printf 'PermitRootLogin no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\n' \
  | sudo tee /etc/ssh/sshd_config.d/00-endurecimento.conf
sudo sshd -t && sudo systemctl reload ssh
sudo sshd -T | grep -Ei '^(port|permitrootlogin|passwordauthentication|kbdinteractiveauthentication) '
```

O último mostra o que está valendo: `port 22` e as outras três com `no`. O prefixo `00-` importa: o SSH usa o primeiro valor que lê.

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

Confira antes de seguir, porque o certificado depende disso (pode levar alguns minutos, e até algumas horas para sumir um registro antigo):

```sh
nslookup api.seudominio.example 1.1.1.1
nslookup -type=AAAA seudominio.example 1.1.1.1    # não pode trazer endereço
```

## 3. Memória e disco

As imagens são construídas na própria VPS, e a do front é a que mais pede memória.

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
2. **Audience:** **Publish app**. Em "Testing", só entram os usuários de teste. Com os escopos básicos (e-mail e perfil), não há verificação do Google para esperar.

## 8. Subir

Para não repetir o caminho do compose, crie o atalho `dc` (vale para o terminal aberto):

```sh
dc() { sudo docker compose -f infra/producao/compose.yml "$@"; }

dc up -d --build --wait     # constrói as imagens, migra o banco e sobe; a primeira vez demora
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

Com o app aberto e logado, depois de cada passo abaixo você tem de continuar logado:

```sh
dc down && dc up -d --wait
dc up -d --force-recreate auth
sudo reboot                  # o app volta sozinho em um ou dois minutos
```

**Nunca use `dc down -v`:** apaga o banco e os certificados.

## Atualizar o app

```sh
cd dotenv
dc() { sudo docker compose -f infra/producao/compose.yml "$@"; }

git pull
dc build
dc run --rm migrate
dc up -d --wait
dc up -d --force-recreate --no-deps caddy    # o compose não percebe mudança no Caddyfile
```

Nesta ordem, a API antiga continua no ar se a migração falhar; nesse caso, **pare** e siga [Se a migração falhar](producao-local.md#se-a-migração-falhar). Ao terminar, rode de novo a conferência de fora, do seu computador.

## Membro que perdeu o acesso

Se a conta de um membro foi excluída no login e criada de novo, o app religa pelo e-mail verificado ([ADR 0004](../adr/0004-religar-membro-pelo-email.md)). Se ele vê "sem permissão", a conta antiga ainda existe, e a saída é excluí-la de vez. **Antes, confirme quem controla o e-mail:** quem o controlar entra com o papel daquele membro. Quem saiu da equipe deve ser removido dela.

```sh
dc exec db psql -U postgres -c "select id, email, created_at from auth.users where email = 'pessoa@acme.example';"
```

Com o `id` da conta **antiga** (a mais velha):

```sh
dc exec api node -e "fetch(process.env.SUPABASE_URL+'/auth/v1/admin/users/'+process.argv[1],{method:'DELETE',headers:{Authorization:'Bearer '+process.env.SUPABASE_SECRET_KEY}}).then(r=>console.log(r.status))" COLE-O-ID
```

A resposta é `200`. No próximo acesso, a pessoa volta como membro.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Sem certificado, navegador recusa o site | DNS ainda não aponta para a VPS, AAAA sobrando, ou 80/443 fechadas. Ver `dc logs caddy`. |
| `redirect_uri_mismatch` no Google | O URI cadastrado difere de `https://auth.seudominio.example/auth/v1/callback`. |
| "Acesso bloqueado" no Google para uma conta convidada | O app continua em "Testing" (passo 7). |
| O build morre sem mensagem ou com `Killed` | Faltou memória: ver o passo 3. |
| `required variable ... is missing a value` | Falta preencher essa linha do `.env`. |
| `permission denied` ao ler o `.env` | Ele ficou do `root`: `sudo chown "$(id -u):$(id -g)" infra/producao/.env`. |

Logs: `dc logs -f api` (ou `auth`, `caddy`, `db`, `web`, `migrate`).
