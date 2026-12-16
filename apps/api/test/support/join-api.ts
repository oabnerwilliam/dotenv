import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { IdentityVerifier } from '../../src/auth/identity-verifier';
import { JWKS } from '../../src/auth/token-verifier';
import { ENV, type Env } from '../../src/config/env';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createApp } from '../create-app';
import { createIdentityStub, createTestAuth } from './auth';
import { resetDb } from './reset-db';

export type Method = 'get' | 'post' | 'patch' | 'delete';

export type Person = { supabaseId: string; email: string | null; name: string };

// A estrutura comum dos testes de entrada em equipes (fase 4, 01c): a API de verdade, o
// Supabase trocado por um dublê que diz qual é o e-mail verificado de cada pessoa e o banco
// limpo a cada teste. Chamar uma vez por arquivo, dentro do `describe`.
export function useJoinApi() {
  const identity = createIdentityStub();
  const state = {} as {
    auth: Awaited<ReturnType<typeof createTestAuth>>;
    app: INestApplication;
    prisma: PrismaService;
    env: Env;
  };

  beforeAll(async () => {
    state.auth = await createTestAuth(process.env.SUPABASE_URL as string);
    state.app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(state.auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(identity),
    );
    state.prisma = state.app.get(PrismaService);
    state.env = state.app.get<Env>(ENV);
  });

  beforeEach(async () => {
    await resetDb(state.prisma);
    state.env.OPEN_TEAMS = false;
    state.env.TEAM_CREATION_LIMIT = 3;
    identity.reset();
    identity.verifiedEmail.mockClear();
  });

  afterAll(async () => {
    if (state.prisma) await resetDb(state.prisma);
    await state.app?.close();
  });

  /** Uma pessoa com conta no Google. Sem `verified`, o Google não confirmou o e-mail dela. */
  function person(verified: string | null = null, name = 'Pessoa de Teste'): Person {
    const supabaseId = randomUUID();
    if (verified) identity.emails.set(supabaseId, verified);
    return { supabaseId, email: verified, name };
  }

  /** Uma requisição já com o token da pessoa. */
  async function send(who: Person, method: Method, path: string, body?: object) {
    const token = await state.auth.signToken({
      claims: {
        sub: who.supabaseId,
        email: who.email ?? 'sem-verificacao@acme.example',
        user_metadata: { full_name: who.name },
      },
    });
    const agent = request(state.app.getHttpServer());
    const pending = agent[method](path).set('Authorization', `Bearer ${token}`);
    return body ? pending.send(body) : pending;
  }

  return { identity, state, person, send };
}
