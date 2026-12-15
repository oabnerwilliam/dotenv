#!/usr/bin/env bash
# Backup diário do banco: pg_dump, cifra com a chave PÚBLICA (age) e envia para fora da VPS (rclone).
# Instalado à mão em /usr/local/bin/dotenv-backup, do root, e chamado por dotenv-backup.timer (ADR 0012).
# A chave privada nunca está na VPS: quem invadi-la só consegue cifrar, não ler backups.
# Guia: docs/operacao/backup.md. Nada de dump, chave ou conf na saída: ela vai para o journal.
set -euo pipefail
# Tudo o que o script cria (tmp, estado) é só do root.
umask 077

falhar() {
  echo "✖ $*" >&2
  exit 1
}

conf=/etc/dotenv-backup.conf
# O domingo é o do servidor, o mesmo fuso do timer.
dia=$(date +%u)
# Como root, o ambiente de quem chamou não escolhe a configuração nem o dia.
if [ "$(id -u)" -ne 0 ]; then
  conf=${DOTENV_BACKUP_CONF:-$conf}
  dia=${DOTENV_BACKUP_DIA:-$dia}
fi

# Uso: ler_conf CHAVE padrão
ler_conf() {
  local valor=''
  if [ -f "$conf" ]; then valor=$(sed -n "s/^$1=//p" "$conf" | tail -n 1); fi
  printf '%s' "${valor:-$2}"
}

repo=$(ler_conf REPO /home/deploy/dotenv)
estado=$(ler_conf ESTADO /var/lib/dotenv-backup)
recipiente=$(ler_conf AGE_RECIPIENTE '')
destino=$(ler_conf DESTINO '')
minimo=$(ler_conf TAMANHO_MINIMO 4096)
ping=$(ler_conf BACKUP_PING_URL '')

# A chave PÚBLICA do age (age1…). A privada (AGE-SECRET-KEY-…) aqui seria um erro: nem é repetida.
[[ $recipiente =~ ^age1[a-z0-9]{58}$ ]] ||
  falhar "AGE_RECIPIENTE em $conf tem de ser a chave pública do age (começa com age1)"
# `remoto:balde/pasta`, como o rclone escreve.
[[ $destino =~ ^[A-Za-z0-9_.-]+:[^[:space:]]+$ ]] ||
  falhar "DESTINO em $conf tem de ser remoto:balde/pasta, como no rclone"
[[ $minimo =~ ^[0-9]+$ ]] || falhar "TAMANHO_MINIMO em $conf tem de ser um número"
compose=$repo/infra/producao/compose.yml
[ -f "$compose" ] || falhar "não achei $compose"

mkdir -p "$estado"
# Um de cada vez: o timer pode disparar enquanto um backup demorado ainda envia.
if command -v flock >/dev/null; then
  exec 9>"$estado/lock"
  flock -n 9 || falhar 'há outro backup em andamento: espere ele terminar'
fi

trabalho=''
pingar_falha=1
# O que sobra no tmp é cifrado, mas some mesmo assim. Falhou: avisa o ping (se houver), sem imprimi-lo.
limpar() {
  local situacao=$?
  [ -z "$trabalho" ] || rm -rf "$trabalho"
  if [ "$situacao" -ne 0 ] && [ -n "$ping" ] && [ "$pingar_falha" -eq 1 ]; then
    curl -fsS -m 10 --retry 3 -o /dev/null "$ping/fail" 2>/dev/null || true
  fi
}
trap limpar EXIT
trabalho=$(mktemp -d)

nome="dotenv-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
arquivo=$trabalho/$nome

# O dump segue direto para o age: sem cifra, ele nunca toca o disco. Formato próprio (-Fc) do banco
# `postgres` inteiro: o schema `public` do app e o `auth` do login. Os papéis não vão (ver o guia).
docker compose -f "$compose" exec -T db pg_dump -U postgres -Fc postgres </dev/null |
  age -r "$recipiente" -o "$arquivo" ||
  falhar 'o dump ou a cifra falhou: nada foi enviado'

tamanho=$(wc -c <"$arquivo")
[ "$tamanho" -ge "$minimo" ] ||
  falhar "o backup saiu pequeno demais ($tamanho bytes, o mínimo é $minimo): nada foi enviado"

rclone copyto "$arquivo" "$destino/diario/$nome" || falhar 'não consegui enviar o backup'
# Aos domingos, a cópia semanal é feita dentro do próprio balde: não envia de novo.
if [ "$dia" = 7 ]; then
  rclone copyto "$destino/diario/$nome" "$destino/semanal/$nome" ||
    falhar 'não consegui copiar o backup para semanal/'
fi

# Só apaga o antigo depois de ver o novo lá.
grep -Fxq "$nome" < <(rclone lsf "$destino/diario/$nome") ||
  falhar 'o backup não apareceu no balde depois do envio: nada foi apagado'
# O backup já está no balde: uma limpeza que falha (por exemplo, uma chave sem permissão de apagar)
# avisa no journal, mas não faz o dia valer como perdido.
rclone delete "$destino/diario" --min-age 14d || echo '! não consegui limpar diario/ (o backup foi feito)' >&2
rclone delete "$destino/semanal" --min-age 56d || echo '! não consegui limpar semanal/ (o backup foi feito)' >&2

registro=$(mktemp "$estado/ultimo-sucesso.XXXXXX")
printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$nome" >"$registro"
mv -f "$registro" "$estado/ultimo-sucesso"

pingar_falha=0
if [ -n "$ping" ]; then
  curl -fsS -m 10 --retry 3 -o /dev/null "$ping" 2>/dev/null ||
    echo '! o aviso externo não respondeu (o backup foi feito)' >&2
fi

echo "✔ Backup $nome ($tamanho bytes) enviado"
