import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, expectTargetSizes, seriousViolations } from './support/a11y';

const ACCENT = 'rgb(190, 242, 100)';
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

test.beforeEach(async ({ page }) => {
  await page.goto('/dev/componentes');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Vitrine de componentes' }),
  ).toBeVisible();
});

async function openSelect(page: Page) {
  await page.getByRole('combobox', { name: 'Motivo', exact: true }).click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  return list;
}

async function openModal(page: Page) {
  await page.getByRole('button', { name: 'Abrir modal', exact: true }).click();
  const modal = page.getByRole('dialog', { name: 'Reservar Vega' });
  await expect(modal).toBeVisible();
  return modal;
}

async function openLargeModal(page: Page) {
  await page.getByRole('button', { name: 'Abrir modal largo' }).click();
  const modal = page.getByRole('dialog', { name: 'Ambiente Lyra' });
  await expect(modal).toBeVisible();
  return modal;
}

test('a vitrine não tem violações sérias de acessibilidade', async ({ page }) => {
  expect(await seriousViolations(page), 'página').toEqual([]);

  // Única exceção. Com a lista aberta, o Radix Select esconde o resto da página (`#root`) com
  // `aria-hidden`, e o axe acusa os controles focáveis que ficaram lá. É falso positivo: o foco
  // fica preso na lista e o Tab é cancelado, o que as linhas abaixo conferem.
  const list = await openSelect(page);
  const selectViolations = (await seriousViolations(page)).filter(
    ({ id, targets }) => !(id === 'aria-hidden-focus' && targets.join() === '#root'),
  );
  expect(selectViolations, 'select aberto').toEqual([]);
  for (const key of ['Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect(list.locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();

  await openModal(page);
  expect(await seriousViolations(page), 'modal aberto').toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await openLargeModal(page);
  expect(await seriousViolations(page), 'modal largo aberto').toEqual([]);
});

test('todo alvo tem pelo menos 44px', async ({ page }) => {
  const targets = await expectTargetSizes(page.locator('body'), 'página');
  expect(targets.some(({ iconOnly }) => iconOnly)).toBe(true);

  await expectTargetSizes(await openSelect(page), 'select aberto');
  await page.keyboard.press('Escape');

  const modal = await openModal(page);
  await expectTargetSizes(modal, 'modal aberto');
  await modal.getByRole('combobox').click();
  await expectTargetSizes(page.getByRole('listbox'), 'select dentro do modal');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await expectTargetSizes(await openLargeModal(page), 'modal largo aberto');
});

/** Anda com Tab até o elemento receber o foco: só assim vale o `:focus-visible` do teclado. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 100; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`O Tab não chegou em ${target.toString()}`);
}

const background = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).backgroundColor);

test('hover e foco dos botões', async ({ page }) => {
  const group = page.getByRole('group', { name: 'Botões padrão' });
  const accent = group.getByRole('button', { name: 'Salvar alterações' });
  const blue = group.getByRole('button', { name: 'Reservar' });
  const red = group.getByRole('button', { name: 'Usar' });
  const green = group.getByRole('button', { name: 'Liberar' });
  const orange = group.getByRole('button', { name: 'Bloquear' });
  const ghost = group.getByRole('button', { name: 'Cancelar' });

  await blue.hover();
  await expect(blue).toHaveCSS('background-color', 'rgb(96, 165, 250)');
  await red.hover();
  await expect(red).toHaveCSS('background-color', 'rgb(248, 113, 113)');
  await green.hover();
  await expect(green).toHaveCSS('background-color', 'rgb(74, 222, 128)');
  await orange.hover();
  await expect(orange).toHaveCSS('background-color', 'rgb(251, 146, 60)');

  for (const button of [accent, ghost]) {
    await page.mouse.move(0, 0);
    await expect(button).toHaveCSS('background-color', TRANSPARENT);
    await button.hover();
    await expect(button).not.toHaveCSS('background-color', TRANSPARENT);
  }

  const disabled = page.getByRole('group', { name: 'Botões desativados' }).getByRole('button');
  await expect(disabled).toHaveCount(4);
  for (const button of await disabled.all()) {
    await page.mouse.move(0, 0);
    const before = await background(button);
    await button.hover();
    expect(await background(button)).toBe(before);
  }

  // Desativado por `aria-disabled`: não reage ao mouse, parece desativado e aceita o foco.
  const off = page.getByRole('button', { name: 'Subir', exact: true });
  await off.hover({ force: true });
  await expect(off).toHaveCSS('background-color', TRANSPARENT);
  await expect(off).toHaveCSS('opacity', '0.5');
  await off.focus();
  await expect(off).toBeFocused();

  // Na ordem em que aparecem na página.
  const focusable = [
    accent,
    green,
    orange,
    ghost,
    page.getByRole('button', { name: 'Sincronizar agora' }),
    page.getByRole('textbox', { name: 'Nome do ambiente' }),
    page.getByRole('textbox', { name: 'Descrição' }),
  ];
  await page.mouse.move(0, 0);
  for (const target of focusable) {
    await tabTo(page, target);
    await expect(target).toHaveCSS('outline-style', 'solid');
    await expect(target).toHaveCSS('outline-color', ACCENT);
  }
});

test('o select aberto fica abaixo do gatilho, com a mesma largura', async ({ page }) => {
  const modal = await openModal(page);
  const trigger = modal.getByRole('combobox', { name: 'Motivo da reserva' });
  // Medido antes de abrir: com a lista aberta, o Radix esconde o resto dos leitores de tela.
  const triggerBox = (await trigger.boundingBox())!;
  await trigger.click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  const listBox = (await list.boundingBox())!;
  expect(listBox.y).toBeGreaterThanOrEqual(triggerBox.y + triggerBox.height);
  expect(Math.abs(listBox.width - triggerBox.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(listBox.x - triggerBox.x)).toBeLessThanOrEqual(1);

  // O clique do Playwright falha se o modal estiver por cima da opção.
  await page.getByRole('option', { name: 'Demonstração' }).click();
  await expect(list).toBeHidden();
  await expect(trigger).toHaveText('Demonstração');
  await expect(modal).toBeVisible();
});

test('em 375px o modal largo ocupa a tela toda e o modal de ação cabe nela', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await pageWidth(), 'sem rolagem horizontal').toBeLessThanOrEqual(375);

  const large = await openLargeModal(page);
  // O `poll` espera a entrada, que começa 24px abaixo.
  await expect.poll(() => large.boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 667 });
  await page.keyboard.press('Escape');
  await expect(large).toBeHidden();

  const modal = await openModal(page);
  const box = (await modal.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(16);
  expect(box.x + box.width).toBeLessThanOrEqual(375 - 16);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(667);
  // O rodapé fica à vista; quem rola é o corpo.
  await expect(modal.getByRole('button', { name: 'Confirmar reserva' })).toBeInViewport({
    ratio: 1,
  });
});

test('movimento reduzido desliga a animação do esqueleto', async ({ page }) => {
  const skeleton = page.locator('.animate-skeleton').first();
  await expect(skeleton).toHaveCSS('animation-name', 'skeleton');

  await page.emulateMedia({ reducedMotion: 'reduce' });

  await expect(skeleton).toHaveCSS('animation-name', 'none');
});

/** O conteúdo do elemento não passa da largura dele. */
async function expectNoOverflow(locator: Locator, where: string) {
  const { content, box } = await locator.evaluate((element) => ({
    content: element.scrollWidth,
    box: element.clientWidth,
  }));
  expect(content, `${where}: rolagem horizontal`).toBeLessThanOrEqual(box);
}

const longGroup = (page: Page, name: string) =>
  page.getByRole('group', { name: `Texto longo: ${name}` });

test('em 375px, texto longo não cria rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });

  for (const name of ['Banner', 'Field', 'Select', 'Switch', 'Chips', 'EnvName']) {
    // `soft`: uma falha mostra todos os componentes que estouram, não só o primeiro.
    await expect.soft(longGroup(page, name)).toBeVisible();
    const { content, box } = await longGroup(page, name).evaluate((element) => ({
      content: element.scrollWidth,
      box: element.clientWidth,
    }));
    expect.soft(content, `${name}: rolagem horizontal`).toBeLessThanOrEqual(box);
  }
  await expectNoHorizontalScroll(page, 'vitrine, 375px');
});

test('em 375px, opção longa do Select quebra e o check aparece', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await longGroup(page, 'Select').getByRole('combobox', { name: 'Opção longa' }).click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  // A opção longa é a escolhida: é nela que o check aparece.
  const option = list.getByRole('option', { selected: true });
  await expectNoOverflow(option, 'opção longa');

  const optionBox = (await option.boundingBox())!;
  expect(optionBox.height, 'o texto quebrou em mais de uma linha').toBeGreaterThan(44);

  const check = option.locator('svg');
  await expect(check).toBeVisible();
  const checkBox = (await check.boundingBox())!;
  expect(checkBox.width, 'o check não encolhe').toBeCloseTo(16, 1);
  expect(checkBox.x + checkBox.width).toBeLessThanOrEqual(optionBox.x + optionBox.width);
});

test('em 375px, o modal com textos longos não rola na horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.getByRole('button', { name: 'Abrir textos longos' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();

  // A medida do documento não serve: o modal é fixo e o corpo tem rolagem própria.
  await expectNoOverflow(modal.getByRole('heading'), 'título do modal');
  await expectNoOverflow(modal.getByRole('alert').locator('..'), 'corpo do modal');
});

test('o ponto do EnvName inline mantém 7px quando o nome quebra', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const dot = longGroup(page, 'EnvName').locator('[aria-hidden="true"]');

  const box = (await dot.boundingBox())!;

  expect(box.width).toBeCloseTo(7, 1);
  expect(box.height).toBeCloseTo(7, 1);
});

test('os cards mostram os quatro status, a divergência e o bloqueio, sem estourar', async ({
  page,
}) => {
  const section = page.getByRole('region', { name: 'Cards do ambiente' });
  const cards = section.getByRole('article');
  // Reservado e bloqueado só existem aqui até as histórias que criam reservas e bloqueios.
  await expect(cards).toHaveText([
    /vega.*Livre.*3\/3 alinhados/i,
    /lyra.*Reservado · há 3 horas.*AC-1301/i,
    /hydra.*Em uso.*2\/3 · batch diverge.*não combina com feat\/AC-88-recorrencia/i,
    /atlas.*Bloqueado.*Migração de banco em andamento\./i,
  ]);
  const statuses = await cards.evaluateAll((all) => all.map((card) => card.dataset.status));
  expect(statuses).toEqual(['livre', 'reservado', 'uso', 'bloqueado']);

  await page.setViewportSize({ width: 375, height: 667 });
  for (const card of await cards.all()) await expectNoOverflow(card, 'card, 375px');
  await expectTargetSizes(section, 'cards, 375px');
});

test('o mouse não apaga o destaque do chip marcado', async ({ page }) => {
  const group = page.getByRole('radiogroup', { name: 'Prazo', exact: true });
  const checked = group.getByRole('radio', { checked: true });
  const unchecked = group.getByRole('radio', { name: '3 dias' });

  const checkedBefore = await background(checked);
  await checked.hover();
  expect(await background(checked)).toBe(checkedBefore);

  const uncheckedBefore = await background(unchecked);
  await unchecked.hover();
  expect(await background(unchecked)).not.toBe(uncheckedBefore);
});
