import { TEXT_PATTERN } from '@env/shared';
import { platformText } from '../ticket-text';

describe('platformText', () => {
  it('mantém o texto comum', () => {
    expect(platformText('Corrigir o relatório', 200)).toBe('Corrigir o relatório');
  });

  it('troca controle e quebra de linha por espaço e junta os espaços', () => {
    expect(platformText('Linha 1\n\tLinha\u00002', 200)).toBe('Linha 1 Linha 2');
  });

  it('corta no tamanho sem partir um emoji ao meio', () => {
    const cut = platformText('ab😀cd', 3);
    expect(cut).toBe('ab😀');
    expect(TEXT_PATTERN.test(cut)).toBe(true);
  });

  it('corta e apara o espaço que sobrar no fim', () => {
    expect(platformText('abc defg', 4)).toBe('abc');
  });

  it('o que não desenha nada vira vazio', () => {
    expect(platformText('​\n', 200)).toBe('');
  });

  it('o resultado sempre passa na validação de texto', () => {
    const hostile = '<script>‮alert(1)\u0007</script> fim';
    expect(TEXT_PATTERN.test(platformText(hostile, 200))).toBe(true);
  });
});
