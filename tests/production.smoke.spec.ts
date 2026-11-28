import { expect, test } from '@playwright/test';
import type { ProductHistoryResponse } from '../app/services/productChartService';

test('deployed catalog, product detail, and price history load', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (bypass) {
    const response = await page.request.get(origin, {
      headers: {
        'x-vercel-protection-bypass': bypass,
        'x-vercel-set-bypass-cookie': 'true',
      },
      maxRedirects: 0,
    });
    const status = response.status();
    const { location, 'set-cookie': cookie } = response.headers();
    const cookieRedirect = [301, 302, 303, 307, 308].includes(status)
      && Boolean(cookie && location && new URL(location, origin).origin === origin);
    expect(response.ok() || cookieRedirect, `Vercel automation authentication failed (HTTP ${status})`).toBe(true);
  }

  const price = /\$\s*\d/;
  const card = page.locator('article.catalog-card').filter({
    has: page.locator('[aria-label="Product starting price"]').filter({ hasText: price }),
  }).first();
  const link = card.getByRole('link', { name: /\S/ });
  await test.step('Homepage renders a priced product', async () => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).origin, 'Homepage redirected away from the staged deployment').toBe(origin);
    await expect(link).toBeVisible();
    await expect(card.locator('[aria-label="Product starting price"]')).toBeVisible();
  });

  const href = await link.getAttribute('href');
  const productPath = new URL(href ?? '', origin);
  const productNo = productPath.pathname.match(/^\/products\/(\d+)\/?$/)?.[1];
  expect(productPath.origin).toBe(origin);
  expect(productNo, 'Catalog link must identify a product').toBeDefined();

  const historyPath = `/api/products/${productNo}/price-history`;
  const [historyResponse] = await Promise.all([
    page.waitForResponse(response => response.url() === new URL(historyPath, origin).href
      && response.request().method() === 'GET'),
    link.click(),
  ]);

  await test.step('Price history API returns an observation', async () => {
    expect(historyResponse.status()).toBe(200);
    const history: ProductHistoryResponse | null = await historyResponse.json();
    expect(history?.productNo).toBe(productNo);
    expect(history?.colors.length).toBeGreaterThan(0);
    expect(history?.colors.some(color => color.history?.some(
      observation => typeof (observation.salePrice ?? observation.originalPrice) === 'number',
    ))).toBe(true);
  });

  await test.step('Product detail renders its heading and observed price', async () => {
    await expect(page.getByRole('heading', { level: 1, name: /\S/ })).toBeVisible();
    const observedPrice = page.getByText('Last observed price', { exact: true }).locator('..');
    await expect(observedPrice).toBeVisible();
    await expect(observedPrice).toContainText(price);
  });
});
