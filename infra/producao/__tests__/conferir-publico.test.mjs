import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  codigoDoErro,
  enderecoPublico,
  exigirEnderecoPublico,
  exigirSemIpv6,
  normalizarDominio,
  portaAberta,
  rodar,
} from '../conferir-publico.mjs';

const SCRIPT = fileURLToPath(new URL('../conferir-publico.mjs', import.meta.url));

/** O comando como o usuário o roda: a saída inteira e o código de saída. */
async function comando(...args) {
  const processo = spawn(process.execPath, [SCRIPT, ...args]);
  let saida = '';
  processo.stdout.on('data', (parte) => (saida += parte));
  processo.stderr.on('data', (parte) => (saida += parte));
  const [codigo] = await once(processo, 'close');
  return { codigo, saida };
}

test('o domínio pode vir com https, barra no fim, espaços e maiúsculas', () => {
  for (const texto of [
    'seudominio.example',
    'https://SeuDominio.example/',
    'http://seudominio.example',
    ' seudominio.example ',
  ]) {
    assert.equal(normalizarDominio(texto), 'seudominio.example', texto);
  }
});

test('o domínio com caminho, porta, espaço no meio ou sem ponto é recusado com a forma de uso', () => {
  for (const texto of [
    undefined,
    '',
    'localhost',
    'https://seudominio.example/projetos',
    'seudominio.example:443',
    'seu dominio.example',
  ]) {
    assert.throws(() => normalizarDominio(texto), /Uso:/, String(texto));
  }
});

test('endereço da própria máquina ou de rede local não é público', () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.18.0.1', '192.168.0.1', '169.254.1.1', '::1']) {
    assert.equal(enderecoPublico(ip), false, ip);
  }
  for (const ip of ['203.0.113.7', '172.32.0.1', '2001:db8::1']) {
    assert.equal(enderecoPublico(ip), true, ip);
  }
});

test('domínio apontado para o próprio computador: o motivo cita o arquivo hosts', async () => {
  const procurar = async () => [{ address: '127.0.0.1' }];
  await assert.rejects(exigirEnderecoPublico('seudominio.example', procurar), /hosts/);
});

test('domínio com endereço público passa', async () => {
  const procurar = async () => [{ address: '203.0.113.7' }];
  await exigirEnderecoPublico('seudominio.example', procurar);
});

test('falha do DNS diz qual nome não respondeu', async () => {
  const procurar = async () => {
    throw Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' });
  };
  await assert.rejects(
    exigirEnderecoPublico('www.seudominio.example', procurar),
    /www\.seudominio\.example: ENOTFOUND/,
  );
});

/** Um servidor de DNS que sempre falha com este código. */
const dnsQueFalha = (codigo) => async () => {
  throw Object.assign(new Error(codigo), { code: codigo });
};

test('basta um servidor de DNS ver o IPv6 para o nome ser recusado', async () => {
  // O roteador (ou um cache) pode dizer que não há, enquanto o resto do mundo ainda recebe.
  const servidores = [dnsQueFalha('ENODATA'), async () => ['2001:db8::1']];
  await assert.rejects(
    exigirSemIpv6('api.seudominio.example', servidores),
    /api\.seudominio\.example.*2001:db8::1/,
  );
});

test('nome sem registro IPv6 em nenhum servidor passa', async () => {
  await exigirSemIpv6('api.seudominio.example', [dnsQueFalha('ENODATA'), dnsQueFalha('ENOTFOUND')]);
});

test('DNS que não respondeu não prova que falta o IPv6', async () => {
  await assert.rejects(
    exigirSemIpv6('api.seudominio.example', [dnsQueFalha('ESERVFAIL')]),
    /ESERVFAIL/,
  );
});

test('resposta de erro sem JSON não vira erro de leitura', async () => {
  assert.equal(await codigoDoErro(new Response('Bad Gateway', { status: 502 })), undefined);
});

test('porta com programa escutando está aberta; fechada, não', async () => {
  const servidor = createServer().listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const { port } = servidor.address();

  assert.equal(await portaAberta('127.0.0.1', port), true);
  servidor.close();
  await once(servidor, 'close');
  assert.equal(await portaAberta('127.0.0.1', port), false);
});

test('porta que não responde conta como fechada, depois do prazo', async () => {
  // 203.0.113.0/24 é reservado para documentação: ninguém responde.
  assert.equal(await portaAberta('203.0.113.1', 49999, 200), false);
});

test('um item que falha diz o motivo, e os outros rodam mesmo assim', async () => {
  const linhas = [];
  const passou = await rodar(
    {
      async Primeiro() {
        throw new Error('quebrou');
      },
      async Segundo() {},
    },
    (linha) => linhas.push(linha),
  );

  assert.equal(passou, false);
  assert.deepEqual(linhas, ['FALHOU  Primeiro: quebrou', 'OK      Segundo']);
});

test('o prazo estourado aparece como "sem resposta", não como o código interno', async () => {
  const linhas = [];
  await rodar(
    {
      // O mesmo erro que o `fetch` lança quando o prazo do `AbortSignal` acaba.
      async Lento() {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      },
    },
    (linha) => linhas.push(linha),
  );

  assert.deepEqual(linhas, ['FALHOU  Lento: sem resposta']);
});

test('todos os itens passando, o resultado é verdadeiro', async () => {
  assert.equal(await rodar({ async Um() {} }, () => {}), true);
});

test('o comando sem domínio mostra a forma de uso e sai com erro', async () => {
  const { codigo, saida } = await comando();
  assert.equal(codigo, 1);
  assert.match(saida, /Uso:/);
});

test('o comando com um domínio que não existe para no DNS, com o motivo', async () => {
  const { codigo, saida } = await comando('sem-servidor.invalid');
  assert.equal(codigo, 1);
  assert.match(
    saida,
    /FALHOU {2}O domínio aponta para o servidor: sem-servidor\.invalid: ENOTFOUND/,
  );
  assert.equal(saida.match(/FALHOU/g).length, 1, saida);
});
