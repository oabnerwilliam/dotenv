import { loadEnv } from '../env';

// 32 bytes fictícios em base64.
const KEY = Buffer.alloc(32, 7).toString('base64');

const VALID = {
  DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/env_test',
  WEB_ORIGIN: 'http://localhost:5173',
  SUPABASE_URL: 'https://supabase.acme.example',
  SUPABASE_SECRET_KEY: 'chave-ficticia',
  OWNER_EMAIL: 'dono@acme.example',
  CONNECTION_ENCRYPTION_KEY: KEY,
};

function messageOf(source: NodeJS.ProcessEnv): string {
  try {
    loadEnv(source);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('loadEnv deveria ter falhado');
}

describe('loadEnv', () => {
  it('cita as variáveis ausentes', () => {
    const message = messageOf({});

    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('WEB_ORIGIN');
    expect(message).toContain('SUPABASE_URL');
    expect(message).toContain('SUPABASE_SECRET_KEY');
    expect(message).toContain('OWNER_EMAIL');
  });

  it('usa a porta 3333 por padrão', () => {
    expect(loadEnv(VALID).PORT).toBe(3333);
  });

  it('converte PORT para número', () => {
    expect(loadEnv({ ...VALID, PORT: '4000' }).PORT).toBe(4000);
  });

  it('nunca repete os valores na mensagem de erro', () => {
    const message = messageOf({ ...VALID, PORT: 'porta-secreta', WEB_ORIGIN: 'origem-secreta' });

    expect(message).toContain('PORT');
    expect(message).toContain('WEB_ORIGIN');
    expect(message).not.toContain('secreta');
  });

  it.each(['localhost:5173', 'ftp://localhost', '*'])('recusa WEB_ORIGIN %s', (value) => {
    expect(() => loadEnv({ ...VALID, WEB_ORIGIN: value })).toThrow('WEB_ORIGIN');
  });

  it('reduz WEB_ORIGIN à origem, que é o que o navegador compara no CORS', () => {
    expect(loadEnv({ ...VALID, WEB_ORIGIN: 'http://localhost:5173/' }).WEB_ORIGIN).toBe(
      'http://localhost:5173',
    );
  });

  it.each(['supabase.acme.example', 'ftp://supabase.acme.example'])(
    'recusa SUPABASE_URL %s',
    (value) => {
      expect(() => loadEnv({ ...VALID, SUPABASE_URL: value })).toThrow('SUPABASE_URL');
    },
  );

  // O emissor do token é montado a partir dela e comparado texto a texto.
  it('tira a barra no fim de SUPABASE_URL', () => {
    expect(loadEnv({ ...VALID, SUPABASE_URL: 'http://127.0.0.1:54321/' }).SUPABASE_URL).toBe(
      'http://127.0.0.1:54321',
    );
  });

  it('aceita a falta de SUPABASE_JWT_ISSUER', () => {
    expect(loadEnv(VALID).SUPABASE_JWT_ISSUER).toBeUndefined();
  });

  // O emissor é comparado texto a texto: o valor não pode ser reescrito.
  it('mantém SUPABASE_JWT_ISSUER como foi escrito', () => {
    const issuer = 'http://127.0.0.1:54321/auth/v1';

    expect(loadEnv({ ...VALID, SUPABASE_JWT_ISSUER: issuer }).SUPABASE_JWT_ISSUER).toBe(issuer);
  });

  it.each(['', '127.0.0.1:54321/auth/v1', 'ftp://supabase.acme.example/auth/v1'])(
    'recusa SUPABASE_JWT_ISSUER "%s"',
    (value) => {
      expect(() => loadEnv({ ...VALID, SUPABASE_JWT_ISSUER: value })).toThrow(
        'SUPABASE_JWT_ISSUER',
      );
    },
  );

  it('normaliza OWNER_EMAIL', () => {
    expect(loadEnv({ ...VALID, OWNER_EMAIL: '  Dono@Acme.Example ' }).OWNER_EMAIL).toBe(
      'dono@acme.example',
    );
  });

  it.each(['', '   ', 'dono'])('recusa OWNER_EMAIL "%s"', (value) => {
    expect(() => loadEnv({ ...VALID, OWNER_EMAIL: value })).toThrow('OWNER_EMAIL');
  });

  it('usa o modo de teste desligado e 300 requisições por minuto por padrão', () => {
    expect(loadEnv(VALID)).toMatchObject({ AUTH_TEST_MODE: false, RATE_LIMIT_PER_MINUTE: 300 });
  });

  it.each(['0', '-1', '1.5', 'muitas'])('recusa RATE_LIMIT_PER_MINUTE %s', (value) => {
    expect(() => loadEnv({ ...VALID, RATE_LIMIT_PER_MINUTE: value })).toThrow(
      'RATE_LIMIT_PER_MINUTE',
    );
  });

  it('aceita AUTH_TEST_MODE=true somente com NODE_ENV=test', () => {
    const env = loadEnv({ ...VALID, AUTH_TEST_MODE: 'true', NODE_ENV: 'test' });

    expect(env.AUTH_TEST_MODE).toBe(true);
  });

  it.each([undefined, '', 'development', 'production', 'TEST'])(
    'AUTH_TEST_MODE=true falha com NODE_ENV %s',
    (nodeEnv) => {
      expect(() => loadEnv({ ...VALID, AUTH_TEST_MODE: 'true', NODE_ENV: nodeEnv })).toThrow(
        'AUTH_TEST_MODE',
      );
    },
  );

  it.each(['1', 'TRUE', 'sim'])('recusa AUTH_TEST_MODE %s', (value) => {
    expect(() => loadEnv({ ...VALID, AUTH_TEST_MODE: value, NODE_ENV: 'test' })).toThrow(
      'AUTH_TEST_MODE',
    );
  });

  it('exige a chave de cifra das conexões e cita só o nome', () => {
    expect(messageOf({ ...VALID, CONNECTION_ENCRYPTION_KEY: undefined })).toContain(
      'CONNECTION_ENCRYPTION_KEY',
    );
    const message = messageOf({ ...VALID, CONNECTION_ENCRYPTION_KEY: 'chave-curta-secreta' });
    expect(message).toContain('CONNECTION_ENCRYPTION_KEY');
    expect(message).not.toContain('secreta');
  });

  it('versão da chave: padrão 1, e as chaves antigas são conferidas', () => {
    expect(loadEnv(VALID).CONNECTION_ENCRYPTION_KEY_VERSION).toBe(1);
    const old = Buffer.alloc(32, 9).toString('base64');
    expect(
      loadEnv({
        ...VALID,
        CONNECTION_ENCRYPTION_KEY_VERSION: '2',
        CONNECTION_ENCRYPTION_OLD_KEYS: `1:${old}`,
      }).CONNECTION_ENCRYPTION_KEY_VERSION,
    ).toBe(2);
    expect(() => loadEnv({ ...VALID, CONNECTION_ENCRYPTION_OLD_KEYS: `1:${KEY}` })).toThrow(
      'CONNECTION_ENCRYPTION_OLD_KEYS',
    );
  });

  it('endereços privados só com opt-in explícito', () => {
    expect(loadEnv(VALID).ALLOW_PRIVATE_BASE_URLS).toBe(false);
    expect(loadEnv({ ...VALID, ALLOW_PRIVATE_BASE_URLS: 'true' }).ALLOW_PRIVATE_BASE_URLS).toBe(
      true,
    );
    expect(() => loadEnv({ ...VALID, ALLOW_PRIVATE_BASE_URLS: 'sim' })).toThrow(
      'ALLOW_PRIVATE_BASE_URLS',
    );
  });
  it('o endereço público da API é opcional, sem barra no fim e só http(s)', () => {
    expect(loadEnv(VALID).PUBLIC_API_URL).toBeUndefined();
    expect(loadEnv({ ...VALID, PUBLIC_API_URL: 'https://api.acme.example//' }).PUBLIC_API_URL).toBe(
      'https://api.acme.example',
    );
    expect(() => loadEnv({ ...VALID, PUBLIC_API_URL: 'ftp://api.acme.example' })).toThrow(
      'PUBLIC_API_URL',
    );
  });

  it('TRUST_PROXY é o número de proxies na frente, com padrão 0', () => {
    expect(loadEnv(VALID).TRUST_PROXY).toBe(0);
    expect(loadEnv({ ...VALID, TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);
  });

  it.each(['-1', '11', '1.5', 'true'])('recusa TRUST_PROXY %s', (value) => {
    expect(() => loadEnv({ ...VALID, TRUST_PROXY: value })).toThrow('TRUST_PROXY');
  });

  it.each([
    'https://api.acme.example?',
    'https://api.acme.example/?a=1',
    'https://api.acme.example#',
    'https://api.acme.example/#topo',
  ])('recusa PUBLIC_API_URL com "?" ou "#" (%s)', (value) => {
    expect(() => loadEnv({ ...VALID, PUBLIC_API_URL: value })).toThrow('PUBLIC_API_URL');
  });

  // Fase 4: a criação de equipes por qualquer pessoa vem desligada e com limite de 3 por conta.
  it('a criação aberta de equipes vem desligada, com limite de 3 equipes por conta', () => {
    expect(loadEnv(VALID)).toMatchObject({ OPEN_TEAMS: false, TEAM_CREATION_LIMIT: 3 });
  });

  it.each([undefined, 'development', 'test'])(
    'aceita OPEN_TEAMS=true com NODE_ENV %s',
    (nodeEnv) => {
      expect(loadEnv({ ...VALID, OPEN_TEAMS: 'true', NODE_ENV: nodeEnv }).OPEN_TEAMS).toBe(true);
    },
  );

  it.each(['1', 'TRUE', 'sim', ''])('recusa OPEN_TEAMS %j', (value) => {
    expect(() => loadEnv({ ...VALID, OPEN_TEAMS: value })).toThrow('OPEN_TEAMS');
  });

  it('TEAM_CREATION_LIMIT é um número inteiro de 1 em diante', () => {
    expect(loadEnv({ ...VALID, TEAM_CREATION_LIMIT: '5' }).TEAM_CREATION_LIMIT).toBe(5);
  });

  it.each(['0', '-1', '1.5', 'muitas', ''])('recusa TEAM_CREATION_LIMIT %j', (value) => {
    expect(() => loadEnv({ ...VALID, TEAM_CREATION_LIMIT: value })).toThrow('TEAM_CREATION_LIMIT');
  });
});

describe('loadEnv em produção', () => {
  const PRODUCTION = {
    ...VALID,
    NODE_ENV: 'production',
    WEB_ORIGIN: 'https://acme.example',
    PUBLIC_API_URL: 'https://api.acme.example',
  };

  it('aceita a configuração com https', () => {
    expect(loadEnv(PRODUCTION).PUBLIC_API_URL).toBe('https://api.acme.example');
  });

  // Esquecer o `https://` tem de citar a variável, e não derrubar a validação com "Invalid URL".
  it.each([
    ['WEB_ORIGIN', 'acme.example'],
    ['WEB_ORIGIN', ''],
    ['PUBLIC_API_URL', 'api.acme.example'],
  ])('%s=%j, que nem é uma URL, é recusada pelo nome', (name, value) => {
    expect(() => loadEnv({ ...PRODUCTION, [name]: value })).toThrow(
      `ausentes ou inválidas: ${name}.`,
    );
  });

  it('exige PUBLIC_API_URL', () => {
    expect(messageOf({ ...PRODUCTION, PUBLIC_API_URL: undefined })).toContain('PUBLIC_API_URL');
  });

  it('recusa PUBLIC_API_URL em http', () => {
    expect(messageOf({ ...PRODUCTION, PUBLIC_API_URL: 'http://api.acme.example' })).toContain(
      'PUBLIC_API_URL',
    );
  });

  it('recusa WEB_ORIGIN em http', () => {
    expect(messageOf({ ...PRODUCTION, WEB_ORIGIN: 'http://acme.example' })).toContain('WEB_ORIGIN');
  });

  // Um endereço que só parece local não vale.
  it('recusa http num domínio que começa com localhost', () => {
    expect(messageOf({ ...PRODUCTION, WEB_ORIGIN: 'http://localhost.acme.example' })).toContain(
      'WEB_ORIGIN',
    );
  });

  it.each(['http://localhost:3333', 'http://127.0.0.1:3333', 'http://[::1]:3333'])(
    'aceita %s, para rodar as imagens no próprio computador',
    (url) => {
      const env = loadEnv({ ...PRODUCTION, PUBLIC_API_URL: url, WEB_ORIGIN: url });

      expect(env.PUBLIC_API_URL).toBe(url);
      expect(env.WEB_ORIGIN).toBe(url);
    },
  );

  // Trava da fase 4 (01b): até a 01c trocar o aceite de convite por consentimento, qualquer
  // admin puxaria qualquer e-mail para a equipe dele, e abrir a criação de equipes em produção
  // tornaria isso possível com desconhecidos. A API recusa subir assim.
  it('recusa OPEN_TEAMS=true', () => {
    expect(messageOf({ ...PRODUCTION, OPEN_TEAMS: 'true' })).toContain('OPEN_TEAMS');
  });

  it('aceita OPEN_TEAMS=false, a criação continua só para o dono', () => {
    expect(loadEnv({ ...PRODUCTION, OPEN_TEAMS: 'false' }).OPEN_TEAMS).toBe(false);
    expect(loadEnv(PRODUCTION).OPEN_TEAMS).toBe(false);
  });

  it('fora de produção nada disso é exigido', () => {
    const env = loadEnv({ ...VALID, NODE_ENV: 'development', WEB_ORIGIN: 'http://acme.example' });

    expect(env.WEB_ORIGIN).toBe('http://acme.example');
    expect(env.PUBLIC_API_URL).toBeUndefined();
  });
});
