import { test, expect } from "@playwright/test";

async function createHive(page, name, parent = "") {
    await page.locator("#parent").selectOption(parent);
    await page.locator("#name").fill(name);
    await page.locator("#create-button").click();
    await expect(page.locator("#workshop-status")).toContainText(parent ? "Child Hive created" : "Independent Hive created");
    return page.locator("#active").inputValue();
}

async function open(page) {
    await page.goto("/genesis/");
    await expect(page.locator("#create-button")).toBeEnabled();
}

test("browser origin sidecar preserves Genesis parent signatures and separates affiliation", async ({ page }) => {
    await open(page);
    const root = await createHive(page, "Origin root");
    const child = await createHive(page, "Origin child", root);
    await page.locator("#origin-subject").selectOption(child);
    await page.locator("#origin-pathway").selectOption("descendant");
    await page.locator("#origin-signers").selectOption([root, child]);
    await page.locator("#origin-affiliation").fill("Synthetic research collective");
    await page.locator("#origin-issue").click();
    await expect(page.locator("#origin-status")).toContainText("authority");
    await expect(page.locator("#origin-output")).toContainText('"cryptographicChecksPassed": true');
    await expect(page.locator("#origin-output")).toContainText('"authorityGranted": false');
});

test("browser Genome is versioned and amendment requires threshold signed consent", async ({ page }) => {
    await open(page);
    const stewardA = await createHive(page, "Genome steward A");
    const stewardB = await createHive(page, "Genome steward B");
    await page.locator("#genome-eligible").selectOption([stewardA, stewardB]);
    await page.locator("#genome-signers").selectOption([stewardA]);
    await page.locator("#genome-policy-threshold").fill("2");
    await page.locator("#genome-create").click();
    await expect(page.locator("#genome-status")).toContainText("grants no executable authority");
    await page.locator("#genome-propose-amendment").click();
    await page.locator("#genome-consenting-hive").selectOption(stewardA);
    await page.locator("#genome-consent").click();
    await page.locator("#genome-apply-amendment").click();
    await expect(page.locator("#genome-status")).toContainText("threshold");
    await page.locator("#genome-consenting-hive").selectOption(stewardB);
    await page.locator("#genome-consent").click();
    await page.locator("#genome-apply-amendment").click();
    await expect(page.locator("#genome-status")).toContainText("signed and verified");
    await expect(page.locator("#genome-output")).toContainText('"revision": 2');
});
