#!/usr/bin/env bash
# Publica na VPS a versão pedida pelo workflow Deploy (ADR 0011).
# Entrada padrão: linha 1, o commit inteiro; linha 2, o token que baixa as imagens do GHCR.
# Instalado à mão em /usr/local/bin/dotenv-deploy, do root: um merge não o altera.
# Guia: docs/operacao/vps.md. O log do Actions é público: nada de token, .env ou log de contêiner.
set -euo pipefail
# O `Caddyfile` que o git baixa tem de ser legível pelo proxy, seja qual for o `umask` do root.
umask 022

falhar() {
  echo "✖ $*" >&2
  exit 1
}

conf=/etc/dotenv-deploy.conf
# Como root, o ambiente de quem chamou não escolhe de onde vem a configuração.
if [ "$(id -u)" -ne 0 ]; then conf=${DOTENV_DEPLOY_CONF:-$conf}; fi

# Uso: ler_conf CHAVE padrão
ler_conf() {
  local valor=''
  if [ -f "$conf" ]; then valor=$(sed -n "s/^$1=//p" "$conf" | tail -n 1); fi
  printf '%s' "${valor:-$2}"
}

repo=$(ler_conf REPO /home/deploy/dotenv)
log=$(ler_conf LOG /var/log/dotenv-deploy.log)
registro=ghcr.io/oabnerwilliam/dotenv
env_arquivo=$repo/infra/producao/.env

commit=''
token=''
IFS= read -r commit || true
IFS= read -r token || true
[[ $commit =~ ^[0-9a-f]{40}$ ]] || falhar 'a versão tem de ser o commit inteiro (40 caracteres)'
[ -n "$token" ] || falhar 'faltou o token do GHCR'
[ -d "$repo/.git" ] || falhar "não achei o repositório em $repo"
[ -f "$env_arquivo" ] || falhar 'não achei o infra/producao/.env'

# Um de cada vez: um Deploy cancelado no GitHub pode continuar rodando aqui.
if command -v flock >/dev/null; then
  exec 9>"$repo/.git/dotenv-deploy.lock"
  flock -n 9 || falhar 'há outro deploy em andamento na VPS: espere ele terminar'
fi

# O git roda como o dono da pasta: como root ele recusaria o repositório, ou deixaria arquivos do root.
dono=$(stat -c %U "$repo")
no_repo() {
  if [ "$(id -u)" -eq 0 ] && [ "$dono" != root ]; then
    runuser -u "$dono" -- env HOME="$(getent passwd "$dono" | cut -d: -f6)" git -C "$repo" "$@"
  else
    git -C "$repo" "$@"
  fi
}

alterados=$(no_repo status --porcelain --untracked-files=no)
[ -z "$alterados" ] || falhar "há arquivos alterados no repositório da VPS:
$alterados"

no_repo fetch --quiet origin main || falhar 'não consegui atualizar a main'
no_repo merge-base --is-ancestor "$commit" origin/main 2>/dev/null ||
  falhar 'esse commit não está na main'

anterior=$(sed -n 's/^TAG=//p' "$env_arquivo" | tail -n 1)
echo "Versão anterior: ${anterior:-local}"
echo "Versão nova: $commit"

credencial=''
env_novo=''
voltar_para=''
# Saindo antes de trocar o .env, o código volta ao que era. A credencial some, dê certo ou não.
limpar() {
  if [ -n "$voltar_para" ]; then
    no_repo checkout --quiet "$voltar_para" || echo '✖ o código ficou na versão nova' >&2
  fi
  [ -z "$credencial" ] || rm -rf "$credencial"
  [ -z "$env_novo" ] || rm -f "$env_novo"
}
trap limpar EXIT
credencial=$(mktemp -d)

printf '%s' "$token" |
  docker --config "$credencial" login ghcr.io -u oabnerwilliam --password-stdin >/dev/null 2>&1 ||
  falhar 'o GHCR recusou o token'
# Pelo nome completo, antes de mexer em qualquer coisa: o compose que está na VPS pode ser antigo.
for servico in api migrate web; do
  docker --config "$credencial" pull --quiet "$registro-$servico:$commit" >/dev/null ||
    falhar "não achei a imagem $servico dessa versão: o Build dela rodou?"
done

# O nome da branch, se houver uma, para voltar para ela.
ponto=$(no_repo symbolic-ref --quiet --short HEAD || no_repo rev-parse HEAD)
no_repo checkout --quiet --detach "$commit" || falhar 'não consegui trocar o código'
voltar_para=$ponto

compose() {
  REGISTRO=$registro TAG=$commit docker compose -f "$repo/infra/producao/compose.yml" "$@"
}

# O que o compose escreve fica num arquivo do root, na VPS: a saída da migração pode ter dado do
# banco, e uma conexão cortada no meio não derruba o compose na hora de escrever.
(umask 077 && : >"$log")
no_log() {
  compose "$@" >>"$log" 2>&1 </dev/null
}

# As imagens do Docker Hub também antes de migrar: uma queda lá não deixa a troca pela metade.
no_log pull --policy missing db auth caddy ||
  falhar "não consegui baixar as imagens do banco, do login ou do proxy. Detalhes na VPS: $log"
no_log run --rm -T migrate ||
  falhar "a migração falhou e a versão anterior continua no ar. Detalhes na VPS: $log"

# Troca atômica, com o mesmo dono, modo e todas as outras linhas.
env_novo=$(mktemp "$env_arquivo.XXXXXX")
cp -p "$env_arquivo" "$env_novo"
{
  # O `grep` sai com 1 quando não sobra linha nenhuma; 2 é erro de leitura.
  grep -Ev '^(REGISTRO|TAG)=' "$env_arquivo" || [ $? -eq 1 ]
  printf 'REGISTRO=%s\nTAG=%s\n' "$registro" "$commit"
} >"$env_novo"
mv -f "$env_novo" "$env_arquivo"
env_novo=''
voltar_para=''

subir() {
  no_log up -d --wait --wait-timeout 300 --no-build "$@"
}
# Repetindo uma versão que não subiu, o `.env` já a tinha: a boa está no log da primeira vez.
if [ "$anterior" = "$commit" ]; then
  volta='publique a anterior (está no log da primeira publicação desta versão)'
else
  volta="publique a anterior (${anterior:-ver o guia})"
fi
subir || falhar "o app não ficou saudável com a versão nova: $volta. Detalhes na VPS: $log"
# O compose não percebe mudança no Caddyfile.
subir --force-recreate --no-deps caddy ||
  falhar "o proxy não voltou: $volta. Detalhes na VPS: $log"

# Ficam a imagem atual e a anterior. Republicar a mesma versão não apaga nada.
if [ "$anterior" != "$commit" ]; then
  for servico in api migrate web; do
    for tag in $(docker image ls --format '{{.Tag}}' "$registro-$servico"); do
      case $tag in
        "$commit" | "$anterior" | '<none>') ;;
        *) docker image rm "$registro-$servico:$tag" >/dev/null || true ;;
      esac
    done
  done
fi

echo "✔ Publicada a versão $commit (antes: ${anterior:-local})"
