import { request } from 'playwright';

export const labApiOrigin = 'https://jwieztnmxcylgpphpqeo.supabase.co';

export async function openLabApi() {
  const key = process.env.QA3_API_KEY;
  if (!key) {
    throw new Error('Defina QA3_API_KEY com a chave anon JWT de homologação.');
  }

  return request.newContext({
    baseURL: labApiOrigin,
    extraHTTPHeaders: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
    },
    maxRedirects: 0,
    timeout: 10_000,
  });
}
