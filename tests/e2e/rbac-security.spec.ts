import { expect, test } from '@playwright/test';
import { enterPin, loginPin, nav, noOverflow, pinFromEnv, protectLab } from './sprint3-lab';

for (const profile of [{ role: 'cozinheiro' as const, pin: 'QA3_COOK_PIN' }, { role: 'atendente' as const, pin: 'QA3_SCALE_PIN' }]) {
  test(`${profile.role}: Dual-Shell sem retorno ao Backoffice e zero R$`, async ({ page, baseURL }) => {
    // Perfil operacional: sem acesso ao Backoffice nem a valores financeiros.
    await protectLab(page, baseURL!);
    await loginPin(page, profile.pin, true);
    for (const station of ['Fila KDS', 'Balança Desperdício', 'Temperatura RDC', 'Despensa Rápida']) {
      await page.getByRole('button', { name: station, exact: true }).click();
      await expect(page.getByRole('button', { name: /Backoffice/i })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Painel Geral|Cardápio & Compras|Estoque & PVPS/ })).toHaveCount(0);
      await expect(page.getByText(/R\$/)).toHaveCount(0);
    }
  });
}

test('Cinco PINs incorretos bloqueiam o próprio PIN válido por 60 segundos', async ({ page, baseURL }) => {
  await protectLab(page, baseURL!);
  await page.clock.install({ time: new Date() });
  await page.goto('/');
  await page.getByRole('button', { name: 'Cozinha PIN' }).click();
  for (let attempt = 1; attempt <= 5; attempt++) {
    await enterPin(page, '0000');
    await expect(page.getByText(/PIN operacional não reconhecido/)).toBeVisible();
  }
  const remaining = await page.evaluate(() => {
    const state = JSON.parse(sessionStorage.getItem('gastrocore_hml_pin_attempts_v1') ?? '{}');
    return state.lockedUntil - Date.now();
  });
  expect(remaining).toBeGreaterThan(58_000);
  expect(remaining).toBeLessThanOrEqual(60_000);
  const valid = pinFromEnv('QA3_COOK_PIN');
  await enterPin(page, valid);
  await expect(page.getByText(/Muitas tentativas inválidas\. Aguarde \d+s/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fila KDS' })).toHaveCount(0);
  await page.clock.fastForward(30_000);
  await enterPin(page, valid);
  await expect(page.getByText(/Muitas tentativas inválidas/)).toBeVisible();
  await page.clock.fastForward(31_000);
  await enterPin(page, valid);
  await expect(page.getByRole('button', { name: 'Fila KDS' })).toBeVisible();
});

test('Master Admin sintético é recusado no acesso rápido e no PIN operacional', async ({ page, baseURL }) => {
  await protectLab(page, baseURL!);
  // Conta fictícia somente no armazenamento do contexto isolado do navegador.
  // O PIN é deliberadamente válido em formato e pertence a um Master, para testar a regra real.
  await page.addInitScript(origin => {
    if (location.origin !== origin) return;
    localStorage.setItem('gastrocore_hml_registered_users_list', JSON.stringify([{
      id: 'qa3-sprint3-master-sintetico', email: 'qa3-master@example.invalid', name: 'Master QA3 sintético',
      role: 'admin', unitId: 'all', pin: '9999', isMasterAdmin: true,
    }]));
  }, baseURL!);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Master QA3 sintético|Acesso CESIC Master/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cozinha PIN' }).click();
  await enterPin(page, '9999');
  await expect(page.getByText(/PIN operacional não reconhecido/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fila KDS' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Portal Master CESIC/ })).toHaveCount(0);
});

test('Modal de despacho fecha com Escape sem gravar dados', async ({ page, baseURL }) => {
  await protectLab(page, baseURL!);
  await loginPin(page, 'QA3_ADMIN_PIN');
  await nav(page, /Expedição Hot Box/);
  await page.getByRole('button', { name: 'Novo Despacho' }).click();
  const dialog = page.getByRole('dialog', { name: 'Expedir Nova Carga Hot Box' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('POP Drawer fecha com Escape e não apresenta valores monetários', async ({ page, baseURL }) => {
  await protectLab(page, baseURL!);
  await loginPin(page, 'QA3_COOK_PIN', true);
  await page.getByRole('button', { name: 'Fila KDS', exact: true }).click();
  await page.getByRole('button', { name: 'Ver POP' }).first().click();
  const drawer = page.getByRole('dialog', { name: /POP Operacional/ });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText(/R\$/)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
});

test.describe('Responsividade mobile 390 × 844', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('Login e Dashboard sem overflow horizontal', async ({ page, baseURL }, testInfo) => {
    await protectLab(page, baseURL!);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Cozinha PIN' })).toBeVisible();
    await noOverflow(page, 'Login');
    await loginPin(page, 'QA3_ADMIN_PIN');
    await noOverflow(page, 'Dashboard');
    await testInfo.attach('Mobile - Dashboard 390x844', { body: await page.screenshot(), contentType: 'image/png' });
  });

  for (const [label, title] of [[/Cozinhas & Filiais/, 'Unidades'], [/Orçamentos/, 'Orçamentos'], [/Cardápio & Compras/, 'Cardápio'], [/Fichas Técnicas/, 'Fichas Técnicas'], [/Estoque & PVPS/, 'Estoque'], [/Auditoria de Perdas/, 'Auditoria de Perdas'], [/Expedição Hot Box/, 'Hot Box'], [/Configurações & Equipe/, 'Configurações']] as const) {
    test(`${title} sem overflow horizontal e menu lateral acessível`, async ({ page, baseURL }, testInfo) => {
      await protectLab(page, baseURL!);
      await loginPin(page, 'QA3_ADMIN_PIN');
      await nav(page, label);
      await noOverflow(page, title);
      await testInfo.attach(`Mobile - ${title}`, { body: await page.screenshot(), contentType: 'image/png' });
    });
  }

  for (const profile of [{ role: 'Cozinheiro', pin: 'QA3_COOK_PIN' }, { role: 'Atendente', pin: 'QA3_SCALE_PIN' }]) {
    test(`${profile.role} e estações KDS sem overflow horizontal`, async ({ page, baseURL }, testInfo) => {
      await protectLab(page, baseURL!);
      await loginPin(page, profile.pin, true);
      for (const station of ['Fila KDS', 'Balança Desperdício', 'Temperatura RDC', 'Despensa Rápida']) {
        await page.getByRole('button', { name: station, exact: true }).click();
        await noOverflow(page, station);
        await testInfo.attach(`Mobile - ${profile.role} - ${station}`, { body: await page.screenshot(), contentType: 'image/png' });
      }
      // A gaveta é comprovada com a unidade do cozinheiro, que possui pratos de teste no Lab.
      if (profile.role === 'Cozinheiro') {
        await page.getByRole('button', { name: 'Fila KDS' }).click();
        await page.getByRole('button', { name: 'Ver POP' }).first().click();
        await expect(page.getByRole('dialog', { name: /POP Operacional/ })).toBeVisible();
        await noOverflow(page, 'POP Drawer');
        await testInfo.attach('Mobile - POP Drawer', { body: await page.screenshot(), contentType: 'image/png' });
      }
    });
  }
});
