import type { apiClient } from './api-client';

type Send = ReturnType<typeof apiClient>;
type Person = { supabaseId: string };

// Liga ao projeto uma conexão da plataforma falsa de tarefas, criada pela API como na vida real
// (o token fica cifrado). O app do teste precisa trocar o `BASE_URL_RESOLVER` por um endereço
// público e o `ProviderRegistry` pelo de `fake-providers`.
export async function connectTracker(
  send: Send,
  admin: Person,
  projectSlug: string,
  token = 'valido',
): Promise<string> {
  const created = await send(admin, 'post', '/connections', {
    kind: 'tracker',
    provider: 'falsa_tarefas',
    name: 'Tarefas da equipe',
    baseUrl: 'https://tarefas.acme.example',
    token,
  });
  if (created.status !== 201) throw new Error(`conexão não criada: ${created.status}`);
  const chosen = await send(admin, 'put', `/projects/${projectSlug}/connections`, {
    codeConnectionId: null,
    trackerConnectionId: created.body.id,
  });
  if (chosen.status !== 200) throw new Error(`conexão não escolhida: ${chosen.status}`);
  return created.body.id as string;
}
