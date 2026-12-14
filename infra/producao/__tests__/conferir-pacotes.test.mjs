import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exigirPacotePrivado } from '../conferir-pacotes.mjs';

const CREDENCIAL = 'alguem:ghs_ficticio';
const NOME = 'acme/app-web';

/**
 * Um GHCR de mentira. `anonimo` e `comLogin` dizem o status de cada pedido: o do token e, se ele
 * sair, o da lista de tags.
 */
function ghcr({ anonimo = [403], comLogin = [200, 200] } = {}) {
  return async (url, { headers = {} } = {}) => {
    const autorizacao = headers.Authorization ?? '';
    if (url.includes('/token?')) {
      const basico = `Basic ${Buffer.from(CREDENCIAL).toString('base64')}`;
      const [status] = autorizacao === basico ? comLogin : anonimo;
      const token = autorizacao === basico ? 'com-login' : 'anonimo';
      return { status, json: async () => ({ token }) };
    }
    const [, status] = autorizacao === 'Bearer com-login' ? comLogin : anonimo;
    return { status };
  };
}

const conferir = (opcoes) => exigirPacotePrivado(NOME, CREDENCIAL, ghcr(opcoes));

test('aceita o pacote que existe e não abre sem login', async () => {
  await conferir();
  // Há registros que dão um token a qualquer um e só recusam na hora de listar.
  await conferir({ anonimo: [200, 401] });
});

test('recusa o pacote público', async () => {
  await assert.rejects(conferir({ anonimo: [200, 200] }), /acme\/app-web é PÚBLICO/);
});

test('recusa o pacote que não existe, ou a que o repositório não tem acesso', async () => {
  await assert.rejects(conferir({ comLogin: [403] }), /não existe/);
  await assert.rejects(conferir({ comLogin: [200, 404] }), /não existe/);
});

test('na dúvida, recusa: erro do GHCR não vale como "privado"', async () => {
  for (const anonimo of [[429], [500], [200, 502]]) {
    await assert.rejects(conferir({ anonimo }), /GHCR respondeu/, String(anonimo));
  }
  const semRede = async () => {
    throw new Error('ECONNRESET');
  };
  await assert.rejects(exigirPacotePrivado(NOME, CREDENCIAL, semRede), /ECONNRESET/);
});
