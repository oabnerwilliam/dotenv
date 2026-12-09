import { providerListSchema, validateTicketRegex } from '@env/shared';
import { createProviders, ProviderRegistry } from '../registry';

describe('ProviderRegistry', () => {
  const registry = new ProviderRegistry();

  it('lista as plataformas no formato que a API devolve', () => {
    expect(() => providerListSchema.parse(registry.list())).not.toThrow();
    expect(registry.list().map((p) => p.id)).toEqual(['github', 'jira']);
  });

  it('acha por identificador e confere o tipo', () => {
    expect(registry.get('github')?.meta.displayName).toBe('GitHub');
    expect(registry.get('github', 'code')).toBeDefined();
    expect(registry.get('github', 'tracker')).toBeUndefined();
    expect(registry.get('desconhecida')).toBeUndefined();
  });

  it('a plataforma de tarefas sem endereço único exige o endereço base', () => {
    expect(registry.get('jira')?.meta.requiresBaseUrl).toBe(true);
    expect(registry.get('github')?.meta.requiresBaseUrl).toBe(false);
  });

  it('só a plataforma de tarefas sugere padrão de ticket, e o padrão é válido', () => {
    expect(registry.get('github')?.meta.defaultTicketRegex).toBeNull();
    const pattern = registry.get('jira')?.meta.defaultTicketRegex;
    expect(pattern).toBeTruthy();
    expect(validateTicketRegex(pattern ?? '')).toBeNull();
  });

  it('sem o safeFetch não há adaptador; com ele, GitHub e Jira testam a conexão', () => {
    expect(registry.list().every((p) => !p.canTest)).toBe(true);
    const wired = new ProviderRegistry(
      createProviders(async () => ({ status: 200, headers: {}, body: '' })),
    );
    expect(wired.list().map((p) => [p.id, p.canTest])).toEqual([
      ['github', true],
      ['jira', true],
    ]);
  });

  it('as plataformas com leitura: de código e de tarefas, cada uma na sua lista', () => {
    expect(registry.readableCodeProviderIds()).toEqual([]);
    expect(registry.readableTrackerProviderIds()).toEqual([]);
    const wired = new ProviderRegistry(
      createProviders(async () => ({ status: 200, headers: {}, body: '' })),
    );
    expect(wired.readableCodeProviderIds()).toEqual(['github']);
    expect(wired.readableTrackerProviderIds()).toEqual(['jira']);
  });
});
