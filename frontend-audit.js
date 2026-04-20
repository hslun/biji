const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

async function run() {
  const outDir = path.join(__dirname, "artifacts", "frontend-audit");
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  await page.goto("http://127.0.0.1:8000", { waitUntil: "networkidle" });

  const desktop = {
    title: await page.textContent(".hero-title-row h1"),
    searchBox: await page.locator("#searchInput").boundingBox(),
    toolbarActions: await page.locator(".toolbar-actions").boundingBox(),
    listCard: await page.locator(".list-card").boundingBox(),
    statsCount: await page.locator(".stats-card").count(),
    resultCount: await page.locator(".result-item").count(),
    activeFilterVisible: await page.locator("#activeFilter").isVisible().catch(() => false),
    pageSizeVisible: await page.locator("#pageSizeSelect").isVisible(),
  };

  await page.screenshot({ path: path.join(outDir, "desktop-home.png"), fullPage: true });

  await page.locator("#newTagBtn").click();
  const tagModalVisible = await page.locator("#tagModal").isVisible();
  await page.screenshot({ path: path.join(outDir, "desktop-tag-modal.png"), fullPage: true });
  await page.locator("#tagModalClose").click();

  const firstEditButton = page.locator(".edit-btn").first();
  let inlineEdit = null;
  if (await firstEditButton.count()) {
    await firstEditButton.click();
    inlineEdit = {
      inlineQuestionVisible: await page.locator(".inline-question").isVisible(),
      inlineTagInputVisible: await page.locator(".inline-tag-input").isVisible(),
      flagButtonCount: await page.locator(".inline-editor .flag-btn").count(),
    };
    await page.screenshot({ path: path.join(outDir, "desktop-inline-edit.png"), fullPage: true });
    await page.keyboard.press("Escape");
  }

  await page.locator("#searchInput").fill("regression");
  await page.waitForTimeout(300);
  const searchState = {
    resultCount: await page.locator(".result-item").count(),
    highlightCount: await page.locator("mark.highlight").count(),
  };
  await page.screenshot({ path: path.join(outDir, "desktop-search.png"), fullPage: true });
  await page.locator("#searchInput").fill("");
  await page.waitForTimeout(300);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto("http://127.0.0.1:8000", { waitUntil: "networkidle" });
  const mobileState = {
    heroVisible: await mobile.locator(".hero-panel").isVisible(),
    toolbarActionsCount: await mobile.locator(".toolbar-actions > *").count(),
    resultCount: await mobile.locator(".result-item").count(),
  };
  await mobile.screenshot({ path: path.join(outDir, "mobile-home.png"), fullPage: true });

  fs.writeFileSync(
    path.join(outDir, "report.json"),
    JSON.stringify({ desktop, inlineEdit, searchState, mobile: mobileState }, null, 2),
    "utf8"
  );

  await mobile.close();
  await browser.close();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
