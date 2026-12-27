import { test, expect } from "@playwright/test";

test("desktop portal exposes architecture, research and collaboration pathways", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Intelligence deserves a commons." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Genesis workshop" }).first()).toHaveAttribute("href", "/genesis/");
    await expect(page.getByRole("link", { name: "Research catalogue" }).first()).toHaveAttribute("href", "/research/");
    await expect(page.getByRole("link", { name: "X: @DerekWiner" })).toHaveAttribute("href", "https://x.com/DerekWiner");
    await page.getByRole("link", { name: "Research catalogue" }).first().click();
    await expect(page.getByRole("heading", { name: "Modules and evidence" })).toBeVisible();
});

test("small viewport keeps discovery and workshop navigation available without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Genesis workshop" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "llms.txt" }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
