// No navegador, o react-router escreve cada navegação no `window.history`. O roteador em
// memória dos testes não faz isso, e o adaptador do nuqs lê o endereço de `window.location`:
// sem esta ponte, o estado de URL ficaria parado no endereço do jsdom.
import { createPath, type createMemoryRouter, type Location } from 'react-router';

export function syncWindowUrl(router: ReturnType<typeof createMemoryRouter>): void {
  let written: Location | undefined;

  function write(location: Location) {
    // O roteador avisa também de mudanças que não trocam o endereço.
    if (location === written) return;
    written = location;
    // O mesmo formato de estado do roteador do navegador: o nuqs o devolve ao navegar.
    window.history.replaceState(
      { usr: location.state, key: location.key },
      '',
      createPath(location),
    );
  }

  write(router.state.location);
  router.subscribe((state) => write(state.location));
}
