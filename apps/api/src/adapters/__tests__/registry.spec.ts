import { providerListSchema, validateTicketRegex } from '@env/shared';
import { ProviderRegistry } from '../registry';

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

  it('as plataformas ainda não têm adaptador (o teste de conexão fica indisponível)', () => {
    expect(registry.list().every((p) => registry.get(p.id)?.adapter === undefined)).toBe(true);
  });
});
