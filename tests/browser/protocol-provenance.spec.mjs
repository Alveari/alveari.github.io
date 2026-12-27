import { test, expect } from "@playwright/test";

test("Genesis Workshop renders registry-backed external protocol provenance", async ({ page }) => {
    await page.goto("/genesis/");
    await page.getByText("Protocol provenance and adapters", { exact: true }).click();
    const list = page.locator("#protocol-attribution-list");
    await expect(list.getByText("Legatus", { exact: true }).locator("..")).toContainText("Sierra Catalina");
    await expect(list.getByText("PCP", { exact: true }).locator("..")).toContainText("MIT");
    await expect(list.getByText("Context Layer", { exact: true }).locator("..")).toContainText("Apache-2.0");
    await expect(page.getByRole("link", { name: "Machine-readable registry ↗" })).toHaveAttribute("href", "../protocols/registry-v1.json");
});
