import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { useAccountNotice } from '../lib/useAccountNotice';
import { useSubmitFailure } from '../lib/useSubmitFailure';
import { useSidebarStore } from '../lib/useSidebar';
import { useSigningOut } from '../lib/useSigningOut';
import { installMatchMedia, setNarrow, setReducedMotion } from './matchMedia';
import { server } from './server';

// Prazo do `findBy*` e do `waitFor`. O padrão de 1 s estoura com a máquina ocupada: o primeiro
// teste de cada arquivo monta o app a frio. Só quem falha espera o prazo todo.
configure({ asyncUtilTimeout: 5000 });

// O jsdom não implementa estas APIs de navegador, e o Radix (select, radio, diálogo) as usa.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
// Este o jsdom declara, mas só para avisar que não faz nada.
window.scrollTo = () => {};

installMatchMedia();

// Requisição sem resposta declarada é erro: nenhum teste chama a API de verdade.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  // O menu lateral guarda a escolha num store do módulo, que vive entre os testes do arquivo.
  setNarrow(false);
  setReducedMotion(false);
  useSidebarStore.setState(useSidebarStore.getInitialState(), true);
  // O mesmo para o aviso de conta e a saída em andamento.
  useAccountNotice.setState(useAccountNotice.getInitialState(), true);
  useSubmitFailure.setState(useSubmitFailure.getInitialState(), true);
  useSigningOut.setState(useSigningOut.getInitialState(), true);
  // A sessão do Supabase e o destino do login ficam no armazenamento do navegador.
  localStorage.clear();
  sessionStorage.clear();
  // O react-router guarda as posições de rolagem num objeto do módulo, que passaria de um teste
  // para o outro. Com algo no armazenamento, ele o troca por isso ao montar a casca.
  sessionStorage.setItem('react-router-scroll-positions', '{}');
  // O endereço do jsdom, que o `renderApp` mantém igual ao do roteador (estado de URL).
  window.history.replaceState(null, '', '/');
});

afterAll(() => server.close());
