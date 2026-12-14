// Exercise the production assets and the real loopback worker in installed Chrome.
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(15_000);
  const faults = [];
  page.on("pageerror", error => faults.push(error.message));
  await page.goto("http://127.0.0.1:8766/");
  await page.locator("#analyze:enabled").waitFor();
  await page.locator("#catalog-example").click();
  await page.locator("#catalog-threshold").waitFor();
  await page.locator("#catalog-search").press("Enter");
  await page.locator("#catalog-choose").waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), "catalog-summary");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  await page.screenshot({ path: 'work/screens/catalog-' + width + '.png' });
  await page.locator("#catalog-choose").press("Enter");
  await page.getByText("Independently verified", { exact: true }).waitFor();
  const result = page.locator("#exact-min");
  const step = await result.textContent();
  assert(step);
  // A rejected file must leave the last verified result exportable.
  await page.locator("#certificate-file").setInputFiles({
    name: "unsupported.json", mimeType: "application/json",
    buffer: Buffer.from('{"corner_count":1.6e1}')
  });
  await page.locator("#status.error").waitFor();
  assert.match(await page.locator("#status").innerText(), /unsupported JSON value/);
  assert.equal(await result.textContent(), step);
  assert(await page.locator("#export-certificate").isEnabled());
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  assert.deepEqual(faults, []);
  await page.close();
  console.log(width, "px, catalog selection, keyboard focus and failed import recovery passed");
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [320, 390, 768, 1440]) await exercise(browser, width);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
