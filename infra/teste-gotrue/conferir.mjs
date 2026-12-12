// Confere no GoTrue o que a API e o front exigem do login.
//   node infra/teste-gotrue/conferir.mjs                  uma linha OK/FALHOU por item
//   node infra/teste-gotrue/conferir.mjs apagar <email>   apaga uma conta (roteiro, passo 7)
// `BASE` é o endereço do proxy. Sem dependências: também roda num contêiner só com o Node.
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const BASE = `${process.env.BASE ?? 'http://127.0.0.1:54321'}/auth/v1`;
const FRONT = 'http://localhost:5173';
const CALLBACK = 'http://127.0.0.1:54321/auth/v1/callback';

const { SERVICE_ROLE_KEY } = parseEnv(readFileSync(new URL('.env', import.meta.url), 'utf8'));

const pedir = (caminho, opcoes) =>
  fetch(`${BASE}${caminho}`, { redirect: 'manual', signal: AbortSignal.timeout(5000), ...opcoes });

const comoAdmin = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

function exigir(condicao, motivo) {
  if (!condicao) throw new Error(motivo);
}

// O GoTrue manda o código em `error_code` ou em `code`, conforme a versão da API pedida.
async function codigoDoErro(resposta) {
  const corpo = await resposta.json();
  return corpo.error_code ?? corpo.code;
}

/** Um token de administrador assinado por uma chave que o GoTrue não conhece. */
function tokenDeOutraChave() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const parte = (valor) => Buffer.from(JSON.stringify(valor)).toString('base64url');
  const [cabecalho] = SERVICE_ROLE_KEY.split('.');
  const exp = Math.floor(Date.now() / 1000) + 60;
  const assinado = `${cabecalho}.${parte({ role: 'service_role', exp })}`;
  const assinatura = sign('sha256', Buffer.from(assinado), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${assinado}.${assinatura.toString('base64url')}`;
}

const ITENS = {
  async 'No ar'() {
    const resposta = await pedir('/health');
    exigir(resposta.status === 200, `status ${resposta.status}`);
    return (await resposta.json()).version;
  },

  async 'Chaves publicas'() {
    const resposta = await pedir('/.well-known/jwks.json');
    exigir(resposta.status === 200, `status ${resposta.status}`);
    const { keys } = await resposta.json();
    exigir(keys.length === 1, `${keys.length} chaves`);
    exigir(keys[0].kty === 'EC' && keys[0].alg === 'ES256', `${keys[0].kty} ${keys[0].alg}`);
    exigir(!('d' in keys[0]), 'a parte privada vazou');
  },

  async Provedores() {
    const resposta = await pedir('/settings');
    exigir(resposta.status === 200, `status ${resposta.status}`);
    const { external, disable_signup } = await resposta.json();
    exigir(external.google, 'Google desligado');
    exigir(!external.email && !external.phone, 'e-mail ou telefone ligado');
    // Desligado, o convidado não conseguiria criar a conta no primeiro login.
    exigir(!disable_signup, 'cadastro desligado');
  },

  async CORS() {
    const resposta = await pedir('/token', {
      method: 'OPTIONS',
      headers: {
        Origin: FRONT,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers':
          'apikey,authorization,content-type,x-client-info,x-supabase-api-version',
      },
    });
    exigir(resposta.ok, `status ${resposta.status}`);
    const origem = resposta.headers.get('access-control-allow-origin');
    // O GoTrue responde `*` e não deixa restringir. O navegador aceita porque o pedido não leva
    // cookie: o token vai no cabeçalho, e só o nosso front consegue lê-lo.
    exigir(origem === FRONT || origem === '*', `origem liberada: ${origem}`);
    const liberados = (resposta.headers.get('access-control-allow-headers') ?? '').toLowerCase();
    exigir(liberados.includes('apikey'), `cabeçalhos liberados: ${liberados || 'nenhum'}`);
  },

  async Admin() {
    const semToken = await pedir('/admin/users');
    const outraChave = await pedir('/admin/users', comoAdmin(tokenDeOutraChave()));
    const nossa = await pedir('/admin/users', comoAdmin(SERVICE_ROLE_KEY));
    const status = [semToken.status, outraChave.status, nossa.status].join(', ');
    exigir(status === '401, 403, 200', `status ${status}`);

    // A rota que a API usa. Chave errada tem de ser erro, nunca "conta não existe": a API
    // religaria um membro cuja conta está de pé.
    const porId = await pedir(`/admin/users/${randomUUID()}`, comoAdmin(tokenDeOutraChave()));
    exigir(porId.status === 403, `por id: status ${porId.status}`);
    const codigo = await codigoDoErro(porId);
    exigir(codigo !== 'user_not_found', `por id: código ${codigo}`);
  },

  async 'Conta inexistente'() {
    const resposta = await pedir(`/admin/users/${randomUUID()}`, comoAdmin(SERVICE_ROLE_KEY));
    exigir(resposta.status === 404, `status ${resposta.status}`);
    // A API só trata a conta como apagada com este código (ADR 0004).
    const codigo = await codigoDoErro(resposta);
    exigir(codigo === 'user_not_found', `código ${codigo}`);
  },

  async 'Sem senha'() {
    const resposta = await pedir('/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ninguem@acme.example', password: randomUUID() }),
    });
    // O código diz por que recusou: um 404 ou um 429 não provam que a entrada está desligada.
    const codigo = await codigoDoErro(resposta);
    exigir(codigo === 'email_provider_disabled', `status ${resposta.status}, código ${codigo}`);
  },

  async 'Ida ao Google'() {
    const consulta = new URLSearchParams({
      provider: 'google',
      redirect_to: `${FRONT}/auth/callback`,
      code_challenge: 'x'.repeat(43),
      code_challenge_method: 's256',
    });
    const resposta = await pedir(`/authorize?${consulta}`);
    exigir(resposta.status === 302, `status ${resposta.status}`);
    const destino = new URL(resposta.headers.get('location'));
    exigir(destino.host === 'accounts.google.com', `vai para ${destino.host}`);
    const volta = destino.searchParams.get('redirect_uri');
    exigir(volta === CALLBACK, `redirect_uri ${volta}`);
  },
};

async function conferir() {
  console.log(`GoTrue em ${BASE}`);
  for (const [nome, item] of Object.entries(ITENS)) {
    try {
      const detalhe = await item();
      console.log(`OK      ${nome}${detalhe ? ` (${detalhe})` : ''}`);
    } catch (erro) {
      process.exitCode = 1;
      console.log(`FALHOU  ${nome}: ${erro.cause?.code ?? erro.message}`);
    }
  }
}

async function apagar(email) {
  const lista = await pedir('/admin/users?per_page=1000', comoAdmin(SERVICE_ROLE_KEY));
  exigir(lista.ok, `listar contas: status ${lista.status}`);
  const conta = (await lista.json()).users.find((usuario) => usuario.email === email);
  exigir(conta, 'Conta não encontrada.');
  const resposta = await pedir(`/admin/users/${conta.id}`, {
    method: 'DELETE',
    ...comoAdmin(SERVICE_ROLE_KEY),
  });
  exigir(resposta.ok, `apagar: status ${resposta.status}`);
  console.log(`Conta apagada (id ${conta.id}).`);
}

const [comando, email] = process.argv.slice(2);
if (comando === 'apagar') {
  await apagar(email).catch((erro) => {
    console.error(erro.message);
    process.exitCode = 1;
  });
} else {
  await conferir();
}
