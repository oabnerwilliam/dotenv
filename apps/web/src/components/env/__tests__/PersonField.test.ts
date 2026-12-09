import { describe, expect, it } from 'vitest';
import { filterSuggestions } from '../PersonField';

const NAMES = ['Alex Souza', 'Bruno Lima', 'Carla Nunes', 'Alex Souza'];

describe('filterSuggestions', () => {
  it('sem texto, todos, sem repetir', () => {
    expect(filterSuggestions(NAMES, '')).toEqual(['Alex Souza', 'Bruno Lima', 'Carla Nunes']);
  });

  it('ignora caixa e pontas do texto', () => {
    expect(filterSuggestions(NAMES, '  LIMA ')).toEqual(['Bruno Lima']);
    expect(filterSuggestions(NAMES, 'ú')).toEqual([]);
  });

  it('o nome inteiro já digitado não abre a lista', () => {
    expect(filterSuggestions(NAMES, 'carla nunes')).toEqual([]);
  });

  it('texto que não combina com ninguém é texto livre', () => {
    expect(filterSuggestions(NAMES, 'Pessoa Sem Conta')).toEqual([]);
  });
});
