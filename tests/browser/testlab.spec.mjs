import { test, expect } from "@playwright/test";

test("TestLab research catalogue presents registered scenarios and verified sanitized receipts", async ({ page }) => {
    await page.goto("/testlab/");
    await expect(page.getByRole("heading", { name: "Disposable Hive TestLab" })).toBeVisible();
    await expect(page.locator("#experiments").getByRole("heading", { name: "genesis-lineage", exact: true })).toBeVisible();
    await expect(page.locator("#experiments").getByRole("heading", { name: "authority-delegation", exact: true })).toBeVisible();
    await expect(page.locator("#experiments").getByRole("heading", { name: "protocol-adapters", exact: true })).toBeVisible();
    await expect(page.locator("#experiments")).toContainText("SHA-256 evidence verified");
    await expect(page.locator("body")).toContainText("no callable network actions");
    await expect(page.getByRole("link", { name: "Contribute an experiment" })).toHaveAttribute("href", "CONTRIBUTING.md");
    const guide = await page.request.get("/research/modules/CONTRIBUTING.md");
    expect(guide.ok()).toBeTruthy();
    expect(await guide.text()).toContain("Run and contribute a TestLab experiment");
});

test("TestLab catalogue stays readable on a narrow viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/testlab/");
    await expect(page.locator("h1")).toBeVisible();
    const body = await page.locator("body").evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth }));
    expect(body.scroll).toBeLessThanOrEqual(body.width + 1);
});
