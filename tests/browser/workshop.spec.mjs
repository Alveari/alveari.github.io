import { test, expect } from "@playwright/test";

async function openWorkshop(page) {
    await page.goto("/genesis/");
    await expect(page.locator("#create-button")).toBeEnabled();
    await page.locator('[data-workshop-view="advanced"]').click();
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

test("Simple, Advanced and Developer modes preserve the existing Workshop surfaces", async ({ page }) => {
    await page.goto("/genesis/");
    await expect(page.locator("#create-button")).toBeEnabled();
    await expect(page.locator("#starting-preset")).toBeVisible();
    await expect(page.locator("#authority-demo")).toBeHidden();
    await page.locator("#starting-preset").selectOption("research-collective");
    await expect(page.locator("#name")).toHaveValue("Research Collective Hive");
    await expect(page.locator("#settings-actions")).toHaveValue(/verify/);
    await page.locator('[data-workshop-view="advanced"]').click();
    await expect(page.locator("#authority-demo")).toBeVisible();
    await createHive(page,"View test root");
    await expect(page.locator("#advanced-settings")).toBeVisible();
    await page.locator('[data-workshop-view="developer"]').click();
    await expect(page.locator("#protocol-bridge")).toBeVisible();
    await expect(page.locator("#developer-surfaces-title")).toBeVisible();
});

test("Memory Commons Workshop is synthetic, role-scoped, searchable and tamper-evident", async ({ page }) => {
    await openWorkshop(page);
    await page.locator("#memory-query").fill("synthetic workshop");
    await page.locator("#memory-search").click();
    await expect(page.locator("#memory-output")).toContainText("m-state");
    await page.locator("#memory-principal").selectOption("reviewer");
    await page.locator("#memory-role").selectOption("project-member");
    await page.locator("#memory-visibility").selectOption("confidential");
    await page.locator("#memory-add").click();
    await expect(page.locator("#memory-output")).toContainText("confidential-writer");
    await page.locator("#memory-role").selectOption("confidential-writer");
    await page.locator("#memory-add").click();
    await expect(page.locator("#memory-output")).toContainText("urn:sha256:");
    await page.locator("#memory-export").click();
    await expect(page.locator("#memory-output")).toContainText("urn:sha256:");
    await page.locator("#memory-verify").click();
    await expect(page.locator("#memory-output")).toContainText("valid");
});

test("experimental until-revoked authority is signed and locally revocable with finite ceilings", async ({ page }) => {
    await openWorkshop(page);
    const {root,child}=await createRootAndChild(page);
    await trustRoot(page,root);
    await page.locator("#settings-issuer").selectOption(root);
    await page.locator("#settings-subject").selectOption(child);
    await page.locator("#advanced-settings details.experimental-lifetime summary").click();
    await page.locator("#settings-lifetime").selectOption("until-revoked");
    await expect(page.locator("#lifetime-preview")).toContainText("No automatic expiry");
    await page.locator("#authority-limits-issue").click();
    await expect(page.locator("#authority-limits-status")).toContainText("No action was executed");
    await page.locator("#authority-limits-verify").click();
    await expect(page.locator("#authority-limits-status")).toContainText("until local revocation");
    await page.locator("#authority-limits-revoke").click();
    await page.locator("#authority-limits-verify").click();
    await expect(page.locator("#authority-limits-status")).toContainText("revoked");
});

test("memory principal binding verifies package and bounded settings after human attestation", async ({ page }) => {
    await openWorkshop(page);
    const {root,child}=await createRootAndChild(page);
    await trustRoot(page,root);
    await page.locator("#settings-issuer").selectOption(root);
    await page.locator("#settings-subject").selectOption(child);
    await page.locator("#settings-resources").fill("urn:alvearium:memory:project");
    await page.locator("#settings-actions").fill("read\nwrite");
    await page.locator("#settings-depth").fill("0");
    await page.locator("#settings-issue").click();
    await expect(page.locator("#settings-status")).toContainText("Settings signed and attenuated");
    await page.locator("#memory-identity").selectOption(child);
    await page.locator("#memory-authority-record").selectOption(await page.locator("#settings-record").inputValue());
    await page.locator("#memory-bind").click();
    await expect(page.locator("#memory-output")).toContainText("attest");
    await page.locator("#memory-human-attestation").check();
    await page.locator("#memory-bind").click();
    await expect(page.locator("#memory-output")).toContainText('"processIdentityAuthenticated": false');
    await expect(page.locator("#memory-output")).toContainText('"roleAuthorityGranted": false');
});

test("lazy family planner inspects a bounded window within independent lineage and branching limits", async ({ page }) => {
    await openWorkshop(page);
    const root=await createHive(page,"Lazy plan root");
    await page.locator("#queen-root").selectOption(root);
    await page.locator("#lazy-family-planner > summary").click();
    await page.locator("#family-generations").fill("31");
    await page.locator("#family-branching").fill("1");
    await page.locator("#family-preview-size").fill("5");
    await page.locator("#family-inspect").click();
    await expect(page.locator("#family-plan-output")).toContainText('"total": 31');
    await expect(page.locator("#family-plan-output")).toContainText('"materialized": false');
    await page.locator("#family-generations").fill("32");
    await page.locator("#family-inspect").click();
    await expect(page.locator("#family-plan-output")).toContainText("total identity lineage depth");
});
