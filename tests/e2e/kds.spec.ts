import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { labApiOrigin, openLabApi } from '../lab-api';

async function enterKitchen(page: Page, pin: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Cozinha PIN' }).click();
  for (const digit of pin) {
    await page.getByRole('button', { name: digit, exact: true }).click();
  }
  await expect(page.getByRole('button', { name: 'Temperatura RDC' })).toBeVisible();
}

// Permite só a gravação que o cenário aciona e remove apenas o ID que ela criou.
async function withKdsRecord(
  page: Page,
  baseURL: string,
  table: 'waste_records' | 'temperature_logs',
  expected: Record<string, string | number | boolean>,
  complete: () => Promise<void>,
) {
  const api = await openLabApi();
  const path = `/rest/v1/${table}`;
  const idPattern = table === 'waste_records' ? /^w-kds-\d+$/ : /^temp-\d+$/;
  let capturedId: string | undefined;

  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const knownOrigin = url.origin === baseURL || url.origin === labApiOrigin;
    if (!knownOrigin) return route.abort();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
    if (capturedId || url.origin !== labApiOrigin || url.pathname !== path || request.method() !== 'POST') {
      return route.abort();
    }

    const payload = request.postDataJSON() as Record<string, unknown>;
    if (typeof payload?.id !== 'string' || !idPattern.test(payload.id)
        || !Object.entries(expected).every(([field, value]) => payload[field] === value)) {
      return route.abort();
    }
    const lookup = await api.get(path, { params: { select: 'id', id: `eq.${payload.id}` } });
    if (!lookup.ok() || (await lookup.json()).length !== 0) return route.abort();

    capturedId = payload.id;
    const result = await route.fetch({ maxRedirects: 0 });
    await route.fulfill({ response: result });
  });

  try {
    await complete();
    expect(capturedId, `POST de ${table} emitido pela interface`).toBeDefined();
    const params = { select: Object.keys(expected).join(','), id: `eq.${capturedId}` };
    const saved = await api.get(path, { params });
    expect(saved.status()).toBe(200);
    expect(await saved.json()).toEqual([expected]);
  } finally {
    try {
      if (capturedId) {
        const removed = await api.delete(path, { params: { id: `eq.${capturedId}` } });
        expect(removed.status(), 'remoção do registro criado pelo caso').toBe(204);
        const confirmed = await api.get(path, { params: { select: 'id', id: `eq.${capturedId}` } });
        expect(confirmed.status()).toBe(200);
        expect(await confirmed.json()).toEqual([]);
      }
    } finally {
      await api.dispose();
    }
  }
}

function requiredPin(name: string) {
  const pin = process.env[name];
  if (!pin || !/^\d{4}$/.test(pin)) throw new Error(`Defina o PIN Lab em ${name}.`);
  return pin;
}

test.describe('pesagem e termometria do KDS', () => {
  test('operador registra Cubas GN com grupo alimentar e sem mostrar R$', async ({ page, baseURL }) => {
    const pin = requiredPin('QA3_SCALE_PIN');
    const item = `APONTI QA-3 ${randomUUID()}`;
    const count = 3;
    const perCuba = 2.5;
    const weight = count * perCuba; // 3 x 2,5 kg = 7,5 kg
    expect(weight).toBe(7.5);

    await withKdsRecord(page, baseURL!, 'waste_records', {
      item_or_recipe_name: item,
      category: 'sobra_limpa',
      gastronorm_count: count,
      weight_per_gastronorm_kg: perCuba,
      food_group: 'Guarnição',
      weight_kg: weight,
    }, async () => {
      await enterKitchen(page, pin);
      await page.getByRole('button', { name: 'Balança Desperdício' }).click();
      await page.getByRole('button', { name: 'Modo Cubas (GN)' }).click();
      await page.getByRole('button', { name: /Sobra Limpa/ }).click();
      await page.locator('#kds-waste-recipe').selectOption('custom');
      await page.getByPlaceholder('Digite o nome do alimento / apara...').fill(item);
      await page.getByRole('button', { name: 'Guarnição', exact: true }).click();
      await page.getByRole('button', { name: String(count), exact: true }).click();
      await page.getByRole('button', { name: '2,5 kg', exact: true }).click();
      await expect(page.getByText('7,5', { exact: true })).toBeVisible();
      await expect(page.getByText(/R\$/)).toHaveCount(0);
      const posted = page.waitForResponse((response) => response.url() === `${labApiOrigin}/rest/v1/waste_records`
        && response.request().method() === 'POST', { timeout: 10_000 });
      await page.getByRole('button', { name: 'Registrar Pesagem' }).click();
      expect((await posted).status()).toBe(201);
      await expect(page.getByText(`${item}: 7,5 kg`, { exact: false })).toBeVisible();
    });
  });

  test('cozinheiro registra aferição conforme no Balcão Térmico', async ({ page, baseURL }) => {
    const pin = requiredPin('QA3_COOK_PIN');
    const equipment = 'Balcão Térmico / Banho-Maria';
    const temperature = 68.5;
    const rule = { equipmentType: 'quente', compliant: temperature >= 60 }; // cadeia quente >= 60C
    expect(rule.compliant).toBe(true);

    await withKdsRecord(page, baseURL!, 'temperature_logs', {
      equipment, temperature, equipment_type: rule.equipmentType,
      is_compliant: rule.compliant, shift: 'Almoço',
    }, async () => {
      await enterKitchen(page, pin);
      await page.getByRole('button', { name: 'Temperatura RDC' }).click();
      await page.getByRole('button', { name: /Balcão Térmico \/ Banho-Maria/ }).click();
      await page.getByLabel('Turno da aferição térmica').selectOption('Almoço');
      await page.getByRole('spinbutton', { name: 'Temperatura em graus Celsius' }).fill(String(temperature));
      await expect(page.getByRole('paragraph').filter({ hasText: /^CONFORME RDC 216$/ })).toBeVisible();
      const posted = page.waitForResponse((response) => response.url() === `${labApiOrigin}/rest/v1/temperature_logs`
        && response.request().method() === 'POST', { timeout: 10_000 });
      await page.getByRole('button', { name: 'Gravar Registro Sanitário' }).click();
      expect((await posted).status()).toBe(201);
      await expect(page.getByText(/Aferição salva:.*68,5/)).toBeVisible();
    });
  });
});

