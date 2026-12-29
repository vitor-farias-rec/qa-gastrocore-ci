import { expect, type Page, type APIRequestContext } from '@playwright/test';
import { openLabApi, labApiOrigin } from '../lab-api';

type Row = Record<string, unknown>;
type Table = 'temperature_logs' | 'hot_box_deliveries' | 'ingredients' | 'protein_processing_logs' | 'stock_movements';

export function pinFromEnv(name: string) {
  const pin = process.env[name];
  if (!pin || !/^\d{4}$/.test(pin)) throw new Error(`Defina ${name} com o PIN de teste Lab.`);
  return pin;
}

export async function enterPin(page: Page, pin: string) {
  for (const digit of pin) await page.getByRole('button', { name: digit, exact: true }).click();
}

export async function loginPin(page: Page, env: string, floorOnly = false) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Cozinha PIN', exact: true }).click();
  await enterPin(page, pinFromEnv(env));
  if (floorOnly) await expect(page.getByRole('button', { name: 'Fila KDS', exact: true })).toBeVisible();
  else if ((page.viewportSize()?.width ?? 1440) < 1024) {
    await expect(page.getByRole('button', { name: 'Abrir menu lateral' })).toBeVisible();
  } else await expect(page.getByRole('button', { name: /Modo Cozinha/ })).toBeVisible();
}

export async function nav(page: Page, name: RegExp) {
  const menu = page.getByRole('button', { name: 'Abrir menu lateral' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name }).filter({ visible: true }).first().click();
}

// O tráfego do navegador fica restrito ao Lab/HML e ao projeto Supabase Lab.
// As gravações só passam quando o próprio teste autoriza a tabela e o registro.
export async function protectLab(page: Page, baseURL: string, allow?: (table: string, row: Row) => Promise<boolean>) {
  if (!['https://lab.gastrocore.cesic.com.br', 'https://hml.gastrocore.cesic.com.br'].includes(baseURL)) {
    throw new Error('Origem proibida.');
  }
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL && url.origin !== labApiOrigin) return route.abort();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
    if (!allow || url.origin !== labApiOrigin || request.method() !== 'POST') return route.abort();
    const table = /^\/rest\/v1\/([a-z_]+)$/.exec(url.pathname)?.[1];
    const row = request.postDataJSON() as Row | null;
    if (!table || !row || Array.isArray(row) || !(await allow(table, row))) return route.abort();
    const response = await route.fetch({ maxRedirects: 0 });
    await route.fulfill({ response });
  });
}

export async function withLabRecords(
  page: Page, baseURL: string,
  allowed: (table: string, row: Row) => boolean,
  run: (api: APIRequestContext, track: (table: Table, id: string) => Promise<boolean>) => Promise<void>,
) {
  const api = await openLabApi();
  const created = new Map<string, { table: Table; id: string }>();
  const track = async (table: Table, id: string) => {
    const key = `${table}/${id}`;
    if (created.has(key)) return true;
    const response = await api.get(`/rest/v1/${table}`, { params: { select: 'id', id: `eq.${id}` } });
    if (!response.ok() || (await response.json()).length !== 0) return false;
    created.set(key, { table, id });
    return true;
  };
  try {
    await protectLab(page, baseURL, async (table, row) => {
      if (!allowed(table, row) || typeof row.id !== 'string') return false;
      return track(table as Table, row.id);
    });
    await run(api, track);
  } finally {
    try {
      for (const { table, id } of [...created.values()].reverse()) {
        const path = `/rest/v1/${table}`;
        const params = { id: `eq.${id}` };
        const removed = await api.delete(path, { params });
        expect.soft(removed.ok(), `Limpeza ${table}/${id}`).toBe(true);
        const remaining = await api.get(path, { params: { ...params, select: 'id' } });
        expect.soft(remaining.ok()).toBe(true);
        expect.soft(await remaining.json(), `Registro sintético removido (${table})`).toEqual([]);
      }
    } finally { await api.dispose(); }
  }
}

export async function rows(api: APIRequestContext, table: string, params: Record<string, string>) {
  const response = await api.get(`/rest/v1/${table}`, { params });
  expect(response.ok(), `Consulta Lab: ${table}`).toBe(true);
  return await response.json() as Row[];
}

export async function noOverflow(page: Page, screen: string) {
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  }));
  expect.soft(dimensions.innerWidth, screen).toBe(390);
  expect.soft(dimensions.innerHeight, screen).toBe(844);
  expect.soft(dimensions.scrollWidth, `${screen}: scrollWidth=${dimensions.scrollWidth}, innerWidth=${dimensions.innerWidth}`).toBeLessThanOrEqual(dimensions.innerWidth);
}
