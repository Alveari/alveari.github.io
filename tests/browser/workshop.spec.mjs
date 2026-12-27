import { test, expect } from "@playwright/test";

async function openWorkshop(page) {
    await page.goto("/genesis/");
    await expect(page.locator("#create-button")).toBeEnabled();
}

async function createHive(page, name, parent = "") {
    if (parent) await page.locator("#parent").selectOption(parent);
    else await page.locator("#parent").selectOption("");
    await page.locator("#name").fill(name);
    await page.locator("#create-button").click();
    await expect(page.locator("#workshop-status")).toContainText(parent ? "Child Hive created" : "Independent Hive created");
    return page.locator("#active").inputValue();
}

async function createRootAndChild(page) {
    const root = await createHive(page, "Browser test root");
    const child = await createHive(page, "Browser test child", root);
    return { root, child };
}

async function trustRoot(page, root) {
    await page.locator("#settings-root").selectOption(root);
    await page.locator("#settings-trust").click();
    await expect(page.locator("#settings-trust-status")).toContainText("explicit local trust anchor");
}

test("Genesis independently creates and verifies recursive lineage", async ({ page }) => {
    await openWorkshop(page);
    const root = await createHive(page, "Browser root");
    const child = await createHive(page, "Browser child", root);
    const grandchild = await createHive(page, "Browser grandchild", child);
    await expect(page.locator("#lineage li")).toHaveCount(3);
    await expect(page.locator("#lineage")).toContainText("Browser root");
    await expect(page.locator("#lineage")).toContainText("Browser grandchild");
    await expect(page.locator("#active")).toHaveValue(grandchild);
});

test("Advanced Settings independently requires local root trust and verifies its subject package", async ({ page }) => {
    await openWorkshop(page);
    const { root, child } = await createRootAndChild(page);
    await trustRoot(page, root);
    await page.locator("#settings-issuer").selectOption(root);
    await page.locator("#settings-subject").selectOption(child);
    await page.locator("#settings-depth").fill("0");
    await page.locator("#settings-issue").click();
    await expect(page.locator("#settings-status")).toContainText("Settings signed and attenuated");
    await page.locator("#settings-verify").click();
    await expect(page.locator("#settings-status")).toContainText("verified from the explicitly trusted root");
});

test("recursive delegation independently attenuates scope and rejects widening", async ({ page }) => {
    await openWorkshop(page);
    const { root, child } = await createRootAndChild(page);
    const grandchild = await createHive(page, "Browser test grandchild", child);
    await trustRoot(page, root);
    await page.locator("#settings-issuer").selectOption(root);
    await page.locator("#settings-subject").selectOption(child);
    await page.locator("#settings-depth").fill("2");
    await page.locator("#settings-issue").click();
    await expect(page.locator("#settings-status")).toContainText("Settings signed");
    const rootGrant = await page.locator("#settings-record").inputValue();

    await page.locator("#settings-parent").selectOption(rootGrant);
    await page.locator("#settings-issuer").selectOption(child);
    await page.locator("#settings-subject").selectOption(grandchild);
    await page.locator("#settings-depth").fill("1");
    await page.locator("#settings-expiry").fill("20");
    await page.locator("#settings-issue").click();
    await expect(page.locator("#settings-status")).toContainText("Settings signed");
    await page.locator("#settings-verify").click();
    await expect(page.locator("#settings-status")).toContainText("verified from the explicitly trusted root");

    await page.locator("#settings-resources").fill("synthetic://outside-parent-scope");
    await page.locator("#settings-issue").click();
    await expect(page.locator("#settings-status")).toContainText("Delegated scope exceeds parent settings");
});

test("Queen Bee independently permits reciprocal cooperation and rejects a dependency cycle", async ({ page }) => {
    await openWorkshop(page);
    const root = await createHive(page, "Browser Queen");
    await page.locator("#queen-root").selectOption(root);
    await page.locator("#queen-count").fill("2");
    await page.locator("#queen-form button[type=submit]").click();
    await expect(page.locator("[data-offspring-coop=\"offspring-1\"]")).toBeVisible();
    await page.locator("[data-offspring-coop=\"offspring-1\"]").selectOption("offspring-2");
    await page.locator("[data-offspring-coop=\"offspring-2\"]").selectOption("offspring-1");
    await page.locator("[data-offspring-dependencies=\"offspring-1\"]").selectOption("offspring-2");
    await page.locator("[data-offspring-dependencies=\"offspring-2\"]").selectOption("offspring-1");
    await page.locator("#queen-plan button[type=button]").click();
    await expect(page.locator("#queen-status")).toContainText("execution dependency graph contains a cycle");
    await page.locator("[data-offspring-dependencies=\"offspring-2\"]").selectOption([]);
    await page.locator("#queen-plan button[type=button]").click();
    await expect(page.locator("#queen-status")).toContainText("Created 2 independently signed local Hives");
    await expect(page.locator("#active option")).toHaveCount(3);
});

test("combined workshop preserves identity, lineage and separated authority without running actions", async ({ page }) => {
    await openWorkshop(page);
    const { root, child } = await createRootAndChild(page);
    await trustRoot(page, root);
    await page.locator("#settings-issuer").selectOption(root);
    await page.locator("#settings-subject").selectOption(child);
    await page.locator("#settings-depth").fill("0");
    await page.locator("#settings-issue").click();
    await page.locator("#settings-verify").click();
    await expect(page.locator("#settings-status")).toContainText("No execution authority was exercised");
    await page.locator("#queen-root").selectOption(root);
    await page.locator("#queen-count").fill("1");
    await page.locator("#queen-form button[type=submit]").click();
    await page.locator("#queen-plan button[type=button]").click();
    await expect(page.locator("#queen-status")).toContainText("No model or agent was activated");
    await expect(page.locator("#lineage li")).toHaveCount(2);
});
