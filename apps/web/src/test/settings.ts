// Cadastros fictícios e uma API de configurações de mentira para os testes de tela.
import type { Rules } from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

const BASE_URL = 'http://localhost:3333/projects/:project';

export const SERVICES_URL = `${BASE_URL}/services`;
export const ENVIRONMENTS_URL = `${BASE_URL}/environments`;
export const RULES_URL = `${BASE_URL}/rules`;

/** As regras de um projeto recém-criado. */
export const DEFAULT_RULES: Rules = {
  ticketRegex: '[A-Z]+-\\d+',
  defaultDuration: 'D1',
  validateConsistency: true,
};

type Settings = { rules?: Rules };

/** Uma API que guarda os cadastros do projeto, anota o que recebeu para gravar e conta leituras. */
export function settingsBackend(initial: Settings = {}) {
  const data = { rules: DEFAULT_RULES, ...initial };
  const writes: { method: string; path: string; body: unknown }[] = [];
  const reads = { rules: 0 };

  async function record(request: Request) {
    const text = await request.text();
    const body: unknown = text ? JSON.parse(text) : null;
    writes.push({ method: request.method, path: new URL(request.url).pathname, body });
    return body;
  }

  server.use(
    http.get(RULES_URL, () => {
      reads.rules += 1;
      return HttpResponse.json(data.rules);
    }),
    http.put(RULES_URL, async ({ request }) => {
      data.rules = (await record(request)) as Rules;
      return HttpResponse.json(data.rules);
    }),
  );

  return {
    writes,
    reads,
    /** Muda os cadastros por fora, como se outra pessoa tivesse mexido. */
    set: (next: Settings) => {
      Object.assign(data, next);
    },
  };
}
