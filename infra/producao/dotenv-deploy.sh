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
log_migracao=$(ler_conf LOG_MIGRACAO /var/log/dotenv-deploy-migracao.log)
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

# A credencial vive numa pasta temporária, apagada na saída, dê certo ou não.
credencial=$(mktemp -d)
env_novo=''
trap 'rm -rf "$credencial"; [ -z "$env_novo" ] || rm -f "$env_novo"' EXIT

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

compose() {
  REGISTRO=$registro TAG=$commit docker compose -f "$repo/infra/producao/compose.yml" "$@"
}

# A saída da migração pode ter dado do banco: fica num arquivo do root, na VPS.
(umask 077 && : >"$log_migracao")
if ! compose run --rm -T migrate >"$log_migracao" 2>&1 </dev/null; then
  no_repo checkout --quiet "$ponto"
  falhar "a migração falhou e a versão anterior continua no ar. Detalhes na VPS: $log_migracao"
fi

# Troca atômica, com o mesmo dono, modo e todas as outras linhas.
env_novo=$(mktemp "$env_arquivo.XXXXXX")
cp -p "$env_arquivo" "$env_novo"
{
  grep -Ev '^(REGISTRO|TAG)=' "$env_arquivo" || true
  printf 'REGISTRO=%s\nTAG=%s\n' "$registro" "$commit"
} >"$env_novo"
mv -f "$env_novo" "$env_arquivo"
env_novo=''

subir() {
  compose up -d --wait --wait-timeout 300 --no-build "$@" </dev/null
}
subir || falhar "o app não ficou saudável com a versão nova. Publique a anterior (${anterior:-ver o guia})."
# O compose não percebe mudança no Caddyfile.
subir --force-recreate --no-deps caddy || falhar 'o proxy não voltou'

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
