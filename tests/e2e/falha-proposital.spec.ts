// Teste temporario e proposital.
// Objetivo: deixar a esteira vermelha UMA vez para conferir se o CI gera
// screenshot (screenshot: 'only-on-failure') e trace (trace: 'on-first-retry')
// e publica tudo no artifact, mesmo com falha.
// DEPOIS de conferir o artifact no GitHub Actions, APAGUE este arquivo,
// faca um novo commit so com a remocao e push: o run final deve ser verde.
import { expect, test } from '@playwright/test';

test('FALHA PROPOSITAL - gerar screenshot/trace no artifact', async ({ page }) => {
  await page.goto('/');

  // Botao que nao existe: o teste falha de proposito (com retries em CI,
  // o screenshot e o trace sao gerados nas tentativas).
  await expect(
    page.getByRole('button', { name: '__BOTAO_INEXISTENTE_PARA_A_FALHA_PROPOSITAL__' }),
  ).toBeVisible();
});
