import { INGEST_REPOSITORIES_MAX } from '@env/shared';
import { SignJWT } from 'jose';
import type { PipelineIdentity, PipelineIdentityVerifier } from '../../adapters/types';
import { ProviderRegistry } from '../../adapters/registry';
import type { Env } from '../../config/env';
import type { PrismaService } from '../../prisma/prisma.service';
import { IngestAuthService } from '../ingest-auth.service';
import { generateIngestToken, hashIngestToken } from '../ingest-token';

const PROJECT = '3f2b8c1e-5d4a-4e7b-9c6d-1a2b3c4d5e6f';
const ISSUER = 'https://emissor.acme.example';
const IDENTITY: PipelineIdentity = {
  provider: 'a',
  repositoryId: '10',
  ownerId: '20',
  repository: 'Acme/Atlas-API',
};

async function jwtFrom(issuer: string | undefined): Promise<string> {
  // Sem verificação nenhuma: só interessa o `iss`, que a API lê para escolher o verificador.
  return new SignJWT(issuer ? { iss: issuer } : {})
    .setProtectedHeader({ alg: 'HS256' })
    .sign(new TextEncoder().encode('segredo-de-teste-com-32-bytes-ou-mais!!'));
}

const CONFIRMED_ROW = { id: 'r1', teamId: 'team', projectId: 'proj-1' };

function setup(
  options: {
    verify?: PipelineIdentityVerifier['verify'];
    publicUrl?: string;
    confirmed?: (typeof CONFIRMED_ROW)[];
  } = {},
) {
  const calls: string[] = [];
  const record =
    <T>(name: string, value: T) =>
    async () => {
      calls.push(name);
      return value;
    };
  const prisma = {
    ingestToken: { findUnique: record('ingestToken.findUnique', null) },
    project: {
      findUnique: record('project.findUnique', { teamId: 'team', archivedAt: null }),
    },
    ingestRepository: {
      findMany: record('ingestRepository.findMany', options.confirmed ?? [CONFIRMED_ROW]),
      findFirst: record('ingestRepository.findFirst', {
        id: 'r1',
        teamId: 'team',
        externalId: null,
      }),
    },
  } as unknown as PrismaService;
  const verifier: PipelineIdentityVerifier = {
    issuer: ISSUER,
    verify: options.verify ?? (async () => IDENTITY),
    parseRepository: () => null,
  };
  const registry = new ProviderRegistry([
    {
      meta: {
        id: 'a',
        kind: 'code',
        displayName: 'Plataforma A',
        acceptsBaseUrl: false,
        requiresBaseUrl: false,
        defaultTicketRegex: null,
        tokenHint: null,
      },
      identity: verifier,
    },
  ]);
  const env = { PUBLIC_API_URL: options.publicUrl ?? 'https://env.acme.example' } as Env;
  return { service: new IngestAuthService(prisma, registry, env), calls, prisma };
}

const unauthorized = { code: 'UNAUTHENTICATED' };

describe('IngestAuthService', () => {
  describe('token do projeto', () => {
    it('procura pelo hash e recusa o desconhecido', async () => {
      const { service, calls } = setup();
      const { token } = generateIngestToken();

      await expect(service.authenticate(`Bearer ${token}`, undefined)).rejects.toMatchObject(
        unauthorized,
      );
      expect(calls).toEqual(['ingestToken.findUnique']);
    });

    it('entrega o chamador, e o touch confere o hash na gravação', async () => {
      const { service, prisma } = setup();
      const { token } = generateIngestToken();
      const updateMany = jest.fn(async () => ({ count: 1 }));
      (prisma.ingestToken as unknown as { findUnique: unknown }).findUnique = async (args: {
        where: { tokenHash: string };
      }) => {
        expect(args.where.tokenHash).toBe(hashIngestToken(token));
        return { id: 't1', teamId: 'team', projectId: 'proj', project: { archivedAt: null } };
      };

      const caller = await service.authenticate(`Bearer ${token}`, 'lixo-que-o-token-ignora');
      const now = new Date();
      const ok = await caller.touch({ ingestToken: { updateMany } } as never, now);

      expect(caller).toMatchObject({ teamId: 'team', projectId: 'proj' });
      expect(ok).toBe(true);
      expect(updateMany).toHaveBeenCalledWith({
        where: { id: 't1', tokenHash: hashIngestToken(token) },
        data: { lastUsedAt: now },
      });
      const lost = await caller.touch(
        { ingestToken: { updateMany: async () => ({ count: 0 }) } } as never,
        now,
      );
      expect(lost).toBe(false);
    });

    it('projeto arquivado: recusa', async () => {
      const { service, prisma } = setup();
      const { token } = generateIngestToken();
      (prisma.ingestToken as unknown as { findUnique: unknown }).findUnique = async () => ({
        id: 't1',
        teamId: 'team',
        projectId: 'proj',
        project: { archivedAt: new Date() },
      });

      await expect(service.authenticate(`Bearer ${token}`, undefined)).rejects.toMatchObject(
        unauthorized,
      );
    });
  });

  describe('identidade do job (JWT)', () => {
    it('sem credencial legível: recusa sem consultar o banco', async () => {
      const { service, calls } = setup();

      for (const header of [undefined, '', 'Bearer', 'Bearer a.b']) {
        await expect(service.authenticate(header, PROJECT)).rejects.toMatchObject(unauthorized);
      }
      expect(calls).toEqual([]);
    });

    it('emissor desconhecido: recusa sem consultar o banco nem verificar', async () => {
      const verify = jest.fn(async () => IDENTITY);
      const { service, calls } = setup({ verify });
      const jwt = await jwtFrom('https://outro.example');

      await expect(service.authenticate(`Bearer ${jwt}`, PROJECT)).rejects.toMatchObject(
        unauthorized,
      );
      expect(calls).toEqual([]);
      expect(verify).not.toHaveBeenCalled();
    });

    it('JWT sem emissor: recusa sem consultar o banco', async () => {
      const { service, calls } = setup();

      await expect(
        service.authenticate(`Bearer ${await jwtFrom(undefined)}`, PROJECT),
      ).rejects.toMatchObject(unauthorized);
      expect(calls).toEqual([]);
    });

    it.each(['', 'abc', '3f2b8c1e-5d4a-4e7b-9c6d-1a2b3c4d5e6', `${PROJECT}x`])(
      'cabeçalho de projeto %j que não é um UUID: recusa sem consultar o banco',
      async (projectId) => {
        const verify = jest.fn(async () => IDENTITY);
        const { service, calls } = setup({ verify });
        const jwt = await jwtFrom(ISSUER);

        await expect(service.authenticate(`Bearer ${jwt}`, projectId)).rejects.toMatchObject(
          unauthorized,
        );
        expect(calls).toEqual([]);
        expect(verify).not.toHaveBeenCalled();
      },
    );

    it('sem PUBLIC_API_URL não há audiência: recusa', async () => {
      const { service, calls } = setup({ publicUrl: '' });
      const jwt = await jwtFrom(ISSUER);

      await expect(service.authenticate(`Bearer ${jwt}`, PROJECT)).rejects.toMatchObject(
        unauthorized,
      );
      expect(calls).toEqual([]);
    });

    it('o verificador recusa (nulo): recusa sem consultar o banco', async () => {
      const { service, calls } = setup({ verify: async () => null });
      const jwt = await jwtFrom(ISSUER);

      await expect(service.authenticate(`Bearer ${jwt}`, PROJECT)).rejects.toMatchObject(
        unauthorized,
      );
      expect(calls).toEqual([]);
    });

    it('erro de rede do verificador propaga (vira 500, não 401)', async () => {
      const { service } = setup({
        verify: async () => {
          throw new Error('chaves fora do ar');
        },
      });
      const jwt = await jwtFrom(ISSUER);

      await expect(service.authenticate(`Bearer ${jwt}`, PROJECT)).rejects.toThrow(
        'chaves fora do ar',
      );
    });

    it('confere a audiência da instalação ao verificar', async () => {
      const verify = jest.fn(async () => IDENTITY);
      const { service } = setup({ verify });
      const jwt = await jwtFrom(ISSUER);

      await service.authenticate(`Bearer ${jwt}`, PROJECT);

      expect(verify).toHaveBeenCalledWith(jwt, 'https://env.acme.example');
    });

    it('projeto inexistente ou arquivado, ou repositório não cadastrado: recusa', async () => {
      const jwt = await jwtFrom(ISSUER);
      const missingProject = setup();
      (missingProject.prisma.project as unknown as { findUnique: unknown }).findUnique = async () =>
        null;
      const archived = setup();
      (archived.prisma.project as unknown as { findUnique: unknown }).findUnique = async () => ({
        teamId: 'team',
        archivedAt: new Date(),
      });
      const unknownRepo = setup();
      (unknownRepo.prisma.ingestRepository as unknown as { findFirst: unknown }).findFirst =
        async () => null;

      for (const { service } of [missingProject, archived, unknownRepo]) {
        await expect(service.authenticate(`Bearer ${jwt}`, PROJECT)).rejects.toMatchObject(
          unauthorized,
        );
      }
    });

    it('a busca do repositório é dentro do projeto citado, pelo número ou, antes do primeiro uso, pelo nome', async () => {
      const { service, prisma } = setup();
      const findFirst = jest.fn(async () => ({ id: 'r1', teamId: 'team', externalId: null }));
      (prisma.ingestRepository as unknown as { findFirst: unknown }).findFirst = findFirst;
      const jwt = await jwtFrom(ISSUER);

      await service.authenticate(`Bearer ${jwt}`, PROJECT);

      expect(findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            projectId: PROJECT,
            provider: 'a',
            OR: [
              { externalId: '10', ownerId: '20' },
              { externalId: null, nameKey: 'acme/atlas-api' },
            ],
          },
        }),
      );
    });

    it('o touch grava os números no primeiro uso e depois confere o número', async () => {
      const { service } = setup();
      const jwt = await jwtFrom(ISSUER);
      const caller = await service.authenticate(`Bearer ${jwt}`, PROJECT);
      const updateMany = jest.fn(async () => ({ count: 1 }));
      const now = new Date();

      const ok = await caller.touch({ ingestRepository: { updateMany } } as never, now);

      expect(caller).toMatchObject({ teamId: 'team', projectId: PROJECT });
      expect(ok).toBe(true);
      expect(updateMany).toHaveBeenNthCalledWith(1, {
        where: { id: 'r1', externalId: null },
        data: { externalId: '10', ownerId: '20' },
      });
      expect(updateMany).toHaveBeenNthCalledWith(2, {
        where: { id: 'r1', externalId: '10' },
        data: { lastUsedAt: now },
      });
    });

    describe('sem o cabeçalho do projeto', () => {
      it('procura só repositórios confirmados pelo número, em projetos ativos, e não consulta o projeto nem o nome', async () => {
        const { service, calls, prisma } = setup();
        const findMany = jest.fn(async () => [CONFIRMED_ROW]);
        (prisma.ingestRepository as unknown as { findMany: unknown }).findMany = findMany;
        const jwt = await jwtFrom(ISSUER);

        const caller = await service.authenticate(`Bearer ${jwt}`, undefined);

        expect(caller).toMatchObject({ teamId: 'team', projectId: 'proj-1' });
        expect(findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              provider: 'a',
              externalId: '10',
              ownerId: '20',
              project: { archivedAt: null },
            },
            take: INGEST_REPOSITORIES_MAX + 1,
          }),
        );
        expect(calls).toEqual([]);
      });

      it('nenhum projeto ou mais de um: recusa', async () => {
        const jwt = await jwtFrom(ISSUER);
        const none = setup({ confirmed: [] });
        const two = setup({
          confirmed: [CONFIRMED_ROW, { id: 'r2', teamId: 'team-b', projectId: 'proj-2' }],
        });

        for (const { service } of [none, two]) {
          await expect(service.authenticate(`Bearer ${jwt}`, undefined)).rejects.toMatchObject(
            unauthorized,
          );
        }
      });

      it('dois cadastros do mesmo número no mesmo projeto não tornam o aviso ambíguo', async () => {
        const { service } = setup({
          confirmed: [CONFIRMED_ROW, { ...CONFIRMED_ROW, id: 'r2' }],
        });

        const caller = await service.authenticate(`Bearer ${await jwtFrom(ISSUER)}`, undefined);

        expect(caller).toMatchObject({ projectId: 'proj-1' });
      });

      it('dois cadastros no mesmo projeto e um terceiro em outro: continua ambíguo', async () => {
        const { service } = setup({
          confirmed: [
            CONFIRMED_ROW,
            { ...CONFIRMED_ROW, id: 'r2' },
            { id: 'r3', teamId: 'team-b', projectId: 'proj-2' },
          ],
        });

        await expect(
          service.authenticate(`Bearer ${await jwtFrom(ISSUER)}`, undefined),
        ).rejects.toMatchObject(unauthorized);
      });

      it('com o cabeçalho, nada muda: a busca é dentro do projeto citado', async () => {
        const { service, prisma } = setup();
        const findMany = jest.fn(async () => [CONFIRMED_ROW]);
        const findFirst = jest.fn(async () => ({ id: 'r1' }));
        (prisma.ingestRepository as unknown as { findMany: unknown }).findMany = findMany;
        (prisma.ingestRepository as unknown as { findFirst: unknown }).findFirst = findFirst;
        const jwt = await jwtFrom(ISSUER);

        await service.authenticate(`Bearer ${jwt}`, PROJECT);

        expect(findMany).not.toHaveBeenCalled();
        expect(findFirst).toHaveBeenCalledWith(
          expect.objectContaining({ where: expect.objectContaining({ projectId: PROJECT }) }),
        );
      });

      it('o touch é o mesmo: confere o número e marca o uso', async () => {
        const { service } = setup();
        const jwt = await jwtFrom(ISSUER);
        const caller = await service.authenticate(`Bearer ${jwt}`, undefined);
        const updateMany = jest.fn(async () => ({ count: 1 }));
        const now = new Date();

        const ok = await caller.touch({ ingestRepository: { updateMany } } as never, now);

        expect(ok).toBe(true);
        expect(updateMany).toHaveBeenLastCalledWith({
          where: { id: 'r1', externalId: '10' },
          data: { lastUsedAt: now },
        });
        await expect(
          caller.touch(
            { ingestRepository: { updateMany: async () => ({ count: 0 }) } } as never,
            now,
          ),
        ).resolves.toBe(false);
      });

      it('erro de rede do verificador propaga (500)', async () => {
        const { service } = setup({
          verify: async () => {
            throw new Error('chaves fora do ar');
          },
        });

        await expect(
          service.authenticate(`Bearer ${await jwtFrom(ISSUER)}`, undefined),
        ).rejects.toThrow('chaves fora do ar');
      });

      it('sem PUBLIC_API_URL não há audiência: recusa sem consultar o banco', async () => {
        const { service, calls } = setup({ publicUrl: '' });

        await expect(
          service.authenticate(`Bearer ${await jwtFrom(ISSUER)}`, undefined),
        ).rejects.toMatchObject(unauthorized);
        expect(calls).toEqual([]);
      });
    });

    it('o touch recusa quando o repositório sumiu ou ganhou outra identidade', async () => {
      const { service } = setup();
      const jwt = await jwtFrom(ISSUER);
      const caller = await service.authenticate(`Bearer ${jwt}`, PROJECT);
      const updateMany = jest.fn(async () => ({ count: 0 }));

      await expect(
        caller.touch({ ingestRepository: { updateMany } } as never, new Date()),
      ).resolves.toBe(false);
    });
  });
});
