import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { comoTexto, PG_DUMP } from '../backup-comandos.mjs';

const ler = (nome) => readFileSync(new URL(`../${nome}`, import.meta.url), 'utf8');

test('o timer roda todo dia e recupera o dia perdido com a VPS desligada', () => {
  const timer = ler('dotenv-backup.timer');
  assert.match(timer, /^OnCalendar=\*-\*-\* \d{2}:\d{2}:00$/m);
  assert.match(timer, /^Persistent=true$/m);
  assert.match(timer, /^WantedBy=timers\.target$/m);
});

test('o serviço roda o script instalado, uma vez, sem privilégio novo', () => {
  const servico = ler('dotenv-backup.service');
  assert.match(servico, /^Type=oneshot$/m);
  assert.match(servico, /^ExecStart=\/usr\/local\/bin\/dotenv-backup$/m);
  assert.match(servico, /^NoNewPrivileges=true$/m);
  // Sem `User=`, o systemd não define o HOME: o rclone não acharia a configuração do root.
  assert.match(servico, /^Environment=HOME=\/root$/m);
  assert.match(servico, /^Environment=RCLONE_CONFIG=\/root\/\.config\/rclone\/rclone\.conf$/m);
  // O docker precisa do soquete e do repositório: nada que o isole disso.
  assert.doesNotMatch(servico, /^(PrivateDevices|ProtectKernel\w+|InaccessiblePaths)=/m);
});

test('o script faz o mesmo dump que o smoke:stack restaura', () => {
  assert.ok(ler('dotenv-backup.sh').includes(`exec -T db ${comoTexto(PG_DUMP)} `));
});

test('as unidades e o script não têm chave privada, domínio nem endereço', () => {
  for (const nome of ['dotenv-backup.timer', 'dotenv-backup.service', 'dotenv-backup.sh']) {
    const texto = ler(nome);
    assert.doesNotMatch(texto, /AGE-SECRET-KEY-1[A-Z0-9]{20}/, nome);
    assert.doesNotMatch(texto, /https?:\/\//, nome);
  }
});
