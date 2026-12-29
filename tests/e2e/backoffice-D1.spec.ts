import { expect, test } from '@playwright/test';


// Usa o baseURL do playwright.config.ts da raiz (BASE_URL/QA3_WEB_URL), igual no local e no CI.
test.describe('QA-3 | Compras e Requisicao D-1', () => {
 test.beforeEach(async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: /Rafael Costa/i }).click();
  await page.getByRole('button', { name: /Estoque/i }).first().click();

 const abaRequisicoes = page.getByRole('button', {
  name: /Requisições D-1/i
});

await expect(abaRequisicoes).toBeVisible();
await abaRequisicoes.click();
});

  test('deve acessar o modulo de Estoque e Requisicoes D-1', async ({ page }) => {
    await expect(
      page.getByRole('button', {
        name: /Gerar Separação D-1 do Cardápio/i,
      })
    ).toBeVisible();
  });

  test('deve abrir o modal e apresentar insumos calculados', async ({ page }) => {
    await page.getByRole('button', {
      name: /Gerar Separação D-1 do Cardápio/i,
    }).click();

    await expect(
  page.getByRole('combobox', { name: /Cardápio Planejado/i })
).toBeVisible();

    await expect(
      page.getByText(/Insumos Calculados/)
    ).toBeVisible();

  // await page.getByRole('button', { name: 'Requisições D-1', exact: true }).last().click();
  });
});
