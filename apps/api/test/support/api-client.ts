import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { createTestAuth } from './auth';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

// Requisições já com o token da pessoa. `app` e `auth` são lidos na hora do envio: nos testes
// eles só existem depois do `beforeAll`.
export function apiClient(
  context: () => { app: INestApplication; auth: Awaited<ReturnType<typeof createTestAuth>> },
) {
  return async function send(
    person: { supabaseId: string },
    method: Method,
    path: string,
    body?: object,
  ) {
    const { app, auth } = context();
    const token = await auth.signToken({ claims: { sub: person.supabaseId } });
    const agent = request(app.getHttpServer());
    const pending = agent[method](path).set('Authorization', `Bearer ${token}`);
    return body ? pending.send(body) : pending;
  };
}
