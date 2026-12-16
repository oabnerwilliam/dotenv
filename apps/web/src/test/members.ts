// Pessoas fictícias e uma API de membros de mentira para os testes de tela.
import type {
  ApproveJoinRequestInput,
  InviteInput,
  JoinRequest,
  Member,
  Members,
  PendingInvite,
  UpdateMemberInput,
} from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const MEMBERS_URL = 'http://localhost:3333/members';
export const INVITES_URL = 'http://localhost:3333/invites';
export const JOIN_REQUESTS_URL = 'http://localhost:3333/join-requests';

/** A própria pessoa: o `userId` é o do `MEMBER` que o `/me` de teste responde. */
export const ALEX: Member = {
  id: 'm1',
  userId: 'u1',
  name: 'Alex Souza',
  email: 'alex@acme.example',
  role: 'admin',
};
export const BRUNO: Member = {
  id: 'm2',
  userId: 'u2',
  name: 'Bruno Lima',
  email: 'bruno@acme.example',
  role: 'member',
};
export const CARLA: Member = {
  id: 'm3',
  userId: 'u3',
  name: 'Carla Nunes',
  email: 'carla@acme.example',
  role: 'admin',
};

// Meio-dia em UTC: o dia é o mesmo em qualquer fuso em que os testes rodem.
export const DAVI: PendingInvite = {
  id: 'i1',
  email: 'davi@acme.example',
  role: 'member',
  createdAt: '2026-11-24T12:00:00.000Z',
};
export const ELISA: PendingInvite = {
  id: 'i2',
  email: 'elisa@acme.example',
  role: 'admin',
  createdAt: '2026-11-27T12:00:00.000Z',
};

export const DIANA: JoinRequest = {
  id: 'r1',
  user: { name: 'Diana Mota', email: 'diana@lyra.example', avatarUrl: null },
  createdAt: '2026-12-14T12:00:00.000Z',
};
export const ENZO: JoinRequest = {
  id: 'r2',
  user: { name: 'Enzo Vaz', email: 'enzo@vega.example', avatarUrl: null },
  createdAt: '2026-12-15T12:00:00.000Z',
};

const TEAM: Members = { members: [ALEX, BRUNO, CARLA], invites: [DAVI, ELISA] };

/** Uma API que guarda as duas listas e anota o que recebeu para gravar. */
export function membersBackend(initial: Members = TEAM, initialRequests: JoinRequest[] = []) {
  let data = initial;
  let requests = initialRequests;
  const writes: { method: string; path: string; body: unknown }[] = [];
  const reads = { count: 0 };

  async function record(request: Request) {
    const text = await request.text();
    const body: unknown = text ? JSON.parse(text) : null;
    writes.push({ method: request.method, path: new URL(request.url).pathname, body });
    return body;
  }

  const notFound = (message: string) =>
    HttpResponse.json({ code: 'NOT_FOUND', message }, { status: 404 });

  server.use(
    http.get(MEMBERS_URL, () => {
      reads.count += 1;
      return HttpResponse.json(data);
    }),
    http.get(JOIN_REQUESTS_URL, () => HttpResponse.json(requests)),
    http.post(`${JOIN_REQUESTS_URL}/:id/approve`, async ({ request, params }) => {
      const { role } = (await record(request)) as ApproveJoinRequestInput;
      const found = requests.find(({ id }) => id === params.id);
      if (!found) return notFound('Pedido não encontrado.');
      requests = requests.filter((item) => item !== found);
      const member: Member = {
        id: `novo-${found.id}`,
        userId: `user-${found.id}`,
        name: found.user.name,
        email: found.user.email,
        role,
      };
      data = { ...data, members: [...data.members, member] };
      return HttpResponse.json(found);
    }),
    http.post(`${JOIN_REQUESTS_URL}/:id/reject`, async ({ request, params }) => {
      await record(request);
      const found = requests.find(({ id }) => id === params.id);
      if (!found) return notFound('Pedido não encontrado.');
      requests = requests.filter((item) => item !== found);
      return HttpResponse.json(found);
    }),
    http.post(INVITES_URL, async ({ request }) => {
      const { email, role } = (await record(request)) as InviteInput;
      const invite = { id: `novo-${email}`, email, role, createdAt: '2026-11-28T12:00:00.000Z' };
      data = { ...data, invites: [...data.invites, invite] };
      return HttpResponse.json(invite, { status: 201 });
    }),
    http.delete(`${INVITES_URL}/:id`, async ({ request, params }) => {
      await record(request);
      const found = data.invites.find(({ id }) => id === params.id);
      if (!found) return notFound('Convite não encontrado.');
      data = { ...data, invites: data.invites.filter((invite) => invite !== found) };
      return HttpResponse.json(found);
    }),
    http.patch(`${MEMBERS_URL}/:id`, async ({ request, params }) => {
      const { role } = (await record(request)) as UpdateMemberInput;
      const found = data.members.find(({ id }) => id === params.id);
      if (!found) return notFound('Membro não encontrado.');
      const changed = { ...found, role };
      data = {
        ...data,
        members: data.members.map((member) => (member === found ? changed : member)),
      };
      return HttpResponse.json(changed);
    }),
    http.delete(`${MEMBERS_URL}/:id`, async ({ request, params }) => {
      await record(request);
      const found = data.members.find(({ id }) => id === params.id);
      if (!found) return notFound('Membro não encontrado.');
      data = {
        members: data.members.filter((member) => member !== found),
        invites: data.invites.filter(({ email }) => email !== found.email),
      };
      return HttpResponse.json(found);
    }),
  );

  return {
    writes,
    reads,
    /** Muda as listas por fora, como se outra pessoa tivesse mexido. */
    set: (next: Members) => {
      data = next;
    },
    /** Muda os pedidos por fora, como se alguém tivesse pedido ou outro admin tivesse decidido. */
    setRequests: (next: JoinRequest[]) => {
      requests = next;
    },
  };
}
