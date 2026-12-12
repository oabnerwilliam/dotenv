import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../healthcheck.mjs', import.meta.url));

/** Roda o script como o Docker roda, e devolve o código de saída. */
async function exitCodeFor(port) {
  const child = spawn(process.execPath, [SCRIPT], { env: { ...process.env, PORT: String(port) } });
  const [code] = await once(child, 'exit');
  return code;
}

async function withServer(status, body, work) {
  const server = createServer((request, response) => {
    response.statusCode = request.url === '/health' ? status : 404;
    response.end(JSON.stringify(body));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await work(server.address().port);
  } finally {
    server.close();
  }
}

test('saudável com o banco de pé', async () => {
  const code = await withServer(200, { status: 'ok', database: 'up' }, exitCodeFor);
  assert.equal(code, 0);
});

test('não é saudável com o banco fora', async () => {
  const code = await withServer(200, { status: 'ok', database: 'down' }, exitCodeFor);
  assert.equal(code, 1);
});

test('não é saudável quando a rota responde com erro', async () => {
  const code = await withServer(500, { status: 'ok', database: 'up' }, exitCodeFor);
  assert.equal(code, 1);
});

test('não é saudável sem ninguém ouvindo', async () => {
  // Uma porta que acabou de ser liberada.
  const port = await withServer(200, {}, async (free) => free);
  assert.equal(await exitCodeFor(port), 1);
});
