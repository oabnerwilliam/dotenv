// Segredos da montagem de produção, gravados no `.env` ao lado deste arquivo (fora do git).
//   node infra/producao/chaves.mjs            cria o `.env` a partir do `.env.example`
//   node infra/producao/chaves.mjs servico    emite outra chave de serviço, com a mesma assinatura
//   node infra/producao/chaves.mjs validade   mostra até quando a chave de serviço vale
// Sem dependências: onde não houver Node, roda num contêiner (docs/operacao/producao-local.md).
import { createPrivateKey, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const UM_DIA = 86400;

const base64url = (valor) => Buffer.from(JSON.stringify(valor)).toString('base64url');
const hexadecimal = () => randomBytes(32).toString('hex');

/**
 * A "chave secreta" do Supabase vira um token nosso com o papel de administrador, assinado com a
 * mesma chave que assina as sessões. É o que a API usa na Admin API do GoTrue.
 */
function assinarChaveDeServico(jwk, { agora = Date.now(), validadeDias = 365 } = {}) {
  const iat = Math.floor(agora / 1000);
  const cabecalho = base64url({ alg: 'ES256', kid: jwk.kid, typ: 'JWT' });
  const claims = base64url({
    role: 'service_role',
    iss: 'env',
    iat,
    exp: iat + validadeDias * UM_DIA,
  });
  const assinado = `${cabecalho}.${claims}`;
  // `ieee-p1363` é o formato de assinatura do JWT; o padrão do Node (DER) seria recusado.
  const assinatura = sign('sha256', Buffer.from(assinado), {
    key: createPrivateKey({ key: jwk, format: 'jwk' }),
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  return `${assinado}.${assinatura}`;
}

export function gerarSegredos(opcoes) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  // ES256: a chave privada assina e só o GoTrue a tem; a pública é a que a API baixa (JWKS).
  const jwk = {
    ...privateKey.export({ format: 'jwk' }),
    kid: randomUUID(),
    alg: 'ES256',
    use: 'sig',
    key_ops: ['sign', 'verify'],
  };

  return {
    POSTGRES_PASSWORD: hexadecimal(),
    AUTH_DB_PASSWORD: hexadecimal(),
    GOTRUE_JWT_KEYS: JSON.stringify([jwk]),
    GOTRUE_JWT_SECRET: hexadecimal(),
    SUPABASE_SECRET_KEY: assinarChaveDeServico(jwk, opcoes),
    CONNECTION_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  };
}

/** Troca o valor da linha `NOME=...`, sem tocar em mais nada (nem no fim de linha do Windows). */
function trocarLinha(texto, nome, valor) {
  const linha = new RegExp(`^${nome}=[^\\r\\n]*`, 'm');
  if (!linha.test(texto)) throw new Error(`Falta a linha ${nome}= no arquivo.`);
  // Função, e não texto: um `$` no valor não é interpretado. Aspas simples: o compose não interpola.
  return texto.replace(linha, () => `${nome}='${valor}'`);
}

export function preencherEnv(modelo, valores) {
  return Object.entries(valores).reduce(
    (texto, [nome, valor]) => trocarLinha(texto, nome, valor),
    modelo,
  );
}

/** Recusa sobrescrever: trocar as chaves derruba as sessões e a senha do banco já criado. */
export function escreverEnv(caminho, modelo) {
  try {
    writeFileSync(caminho, preencherEnv(modelo, gerarSegredos()), { flag: 'wx', mode: 0o600 });
  } catch (erro) {
    if (erro.code !== 'EEXIST') throw erro;
    throw new Error(`${caminho} já existe. Para trocar só a chave de serviço, use \`servico\`.`);
  }
}

export function validadeDaChave(token) {
  const corpo = token?.split('.')[1];
  if (!corpo) throw new Error('SUPABASE_SECRET_KEY ausente ou não é uma chave de serviço.');
  return new Date(JSON.parse(Buffer.from(corpo, 'base64url').toString()).exp * 1000);
}

/** O texto do `.env` com outra chave de serviço, assinada pela chave que assina as sessões. */
export function reemitirChaveDeServico(texto, opcoes) {
  const chaves = JSON.parse(parseEnv(texto).GOTRUE_JWT_KEYS || '[]');
  const jwk = chaves.find((chave) => chave.key_ops?.includes('sign'));
  if (!jwk) throw new Error('GOTRUE_JWT_KEYS não tem uma chave de assinatura.');

  const token = assinarChaveDeServico(jwk, opcoes);
  return {
    texto: trocarLinha(texto, 'SUPABASE_SECRET_KEY', token),
    expiraEm: validadeDaChave(token),
  };
}

/**
 * Reemite a chave no arquivo. Grava ao lado e troca o nome: disco cheio ou interrupção no meio não
 * deixa o `.env` pela metade, com os outros segredos perdidos.
 */
export function reemitirNoArquivo(caminho) {
  const { texto, expiraEm } = reemitirChaveDeServico(readFileSync(caminho, 'utf8'));
  writeFileSync(`${caminho}.novo`, texto, { mode: 0o600 });
  renameSync(`${caminho}.novo`, caminho);
  return expiraEm;
}

const caminhoDe = (nome) => fileURLToPath(new URL(nome, import.meta.url));
const dia = (data) => data.toISOString().slice(0, 10);

const COMANDOS = {
  criar() {
    const caminho = caminhoDe('.env');
    escreverEnv(caminho, readFileSync(caminhoDe('.env.example'), 'utf8'));
    console.log(`Segredos gravados em ${caminho}. Preencha o que falta nele.`);
  },
  servico() {
    const expiraEm = reemitirNoArquivo(caminhoDe('.env'));
    console.log(`Chave de serviço nova, válida até ${dia(expiraEm)}. Recrie a API para usá-la.`);
  },
  validade() {
    const { SUPABASE_SECRET_KEY } = parseEnv(readFileSync(caminhoDe('.env'), 'utf8'));
    console.log(`A chave de serviço vale até ${dia(validadeDaChave(SUPABASE_SECRET_KEY))}.`);
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const comando = process.argv[2] ?? 'criar';
  try {
    if (!Object.hasOwn(COMANDOS, comando)) throw new Error('Use `servico`, `validade` ou nada.');
    COMANDOS[comando]();
  } catch (erro) {
    console.error(erro.message);
    process.exitCode = 1;
  }
}
