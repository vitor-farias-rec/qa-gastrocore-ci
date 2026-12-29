# QA GastroCore — CI E2E (Playwright)

![QA E2E](https://github.com/vitor-farias-rec/qa-gastrocore-ci/actions/workflows/qa-e2e.yml/badge.svg)

Esteira de Integração Contínua com testes automatizados em Playwright contra o
ambiente público de homologação do GastroCore Lab
(<https://lab.gastrocore.cesic.com.br>), sem subir `node_modules` nem credenciais no código.

## Estratégia da esteira

Os testes rodam em todo `push` e `pull_request` para `main`, e manualmente pela aba Actions (`workflow_dispatch`, com escolha de chromium/firefox/webkit).
Cada execução tem `timeout-minutes`, `concurrency` com cancelamento da execução antiga do mesmo branch, `forbidOnly` e `retries` em CI, e evidências (`screenshot: only-on-failure`, `trace: on-first-retry`).
O relatório HTML (`playwright-report/`) é publicado como Artifact com `if: always()` e retenção de 7 dias, mesmo quando um teste falha.
Os cenários são sequenciais (1 worker) contra o Lab, criam apenas dados sintéticos identificáveis e removem o que criaram ao final.

## Cenários cobertos

| Arquivo | Fluxo |
|---|---|
| `tests/e2e/backoffice-D1.spec.ts` | Estoque → Requisições D-1: acesso ao módulo e abertura do modal de geração da separação |
| `tests/e2e/kds.spec.ts` | KDS: registro de cubas GN (Balança Desperdício) e aferição de temperatura RDC 216 |
| `tests/e2e/rbac-security.spec.ts` | RBAC/Dual-Shell por PIN, bloqueio após 5 PINs incorretos, telas sem valores em R$ e responsividade 390×844 |

Helpers: `tests/lab-api.ts` (cliente da API do Lab) e `tests/e2e/sprint3-lab.ts`
(login por PIN, proteção das gravações ao Lab e limpeza dos registros sintéticos).

## Segredos (Actions Secrets — nunca no código)

Em **Settings → Secrets and variables → Actions**, cadastrar:

| Secret | Uso |
|---|---|
| `QA3_API_KEY` | chave anon do Supabase de homologação/Lab (lê e limpa os registros sintéticos que os testes criam) |
| `QA3_ADMIN_PIN`, `QA3_MANAGER_PIN`, `QA3_NUTRI_PIN`, `QA3_STOCK_PIN`, `QA3_FINANCE_PIN`, `QA3_COOK_PIN`, `QA3_SCALE_PIN` | PINs dos usuários sintéticos do Lab, conforme o perfil de cada cenário |

> Os PINs de homologação são dados fictícios do Lab, mas mesmo assim ficam
> apenas em Secrets — nenhum valor vai para o repositório. Opcional:
> `vars.BASE_URL` pode sobrescrever o destino (o padrão já é o Lab).

## Como rodar localmente

```bash
npm ci
npx playwright install chromium

# Linux/macOS (ajustar os valores para os do Lab):
export BASE_URL=https://lab.gastrocore.cesic.com.br
export QA3_API_KEY="..."
export QA3_COOK_PIN="...."
export QA3_SCALE_PIN="...."
export QA3_ADMIN_PIN="...."

npx playwright test --project=chromium
npx playwright show-report
```

No Windows (PowerShell), usar `$env:BASE_URL="..."` etc. em vez de `export`.

## Estrutura

```text
.github/workflows/qa-e2e.yml   # workflow (push/PR p/ main + manual com navegador)
playwright.config.ts           # baseURL por ambiente, retries/forbidOnly, evidencias, projects
tests/e2e/*.spec.ts            # cenarios E2E contra o Lab
tests/lab-api.ts               # cliente API do Lab (somente via QA3_API_KEY)
tests/e2e/sprint3-lab.ts       # helpers de login PIN / protecao / limpeza
```
