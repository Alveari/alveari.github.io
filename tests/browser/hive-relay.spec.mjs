import { test, expect } from "@playwright/test";

test("Hive Relay keeps charter votes and native Legatus moves separate",async({page})=>{
    await page.goto("/waggle/hive-relay/");
    await page.locator("#eligible").fill("member-a\nmember-b");
    await page.locator("#evaluate-votes").click();
    await expect(page.locator("#vote-result")).toContainText('"status": "approved"');
    await page.locator("#evaluate-move").click();
    await expect(page.locator("#move-result")).toContainText("verification failed");
    await page.locator("#governance-verified").check();
    for(const move of ["delegate","handoff","approve","fail","retry","cancel","resume"]){
        await page.locator("#native-move").selectOption(move);
        await page.locator("#evaluate-move").click();
        await expect(page.locator("#move-result")).toContainText(`"nativeMove": "${move}"`);
        await expect(page.locator("#move-result")).toContainText('"nativeTransitionPerformed": false');
    }
});

test("mandatory policy conflicts and missing evidence fail closed before a native move",async({page})=>{
    await page.goto("/waggle/hive-relay/");
    await page.locator("#pack-id").fill("synthetic-policy-a");
    await page.locator("#constraint").fill("synthetic-only");
    await page.locator("#add-pack").click();
    await page.locator("#pack-id").fill("synthetic-policy-b");
    await page.locator("#constraint").fill("public-only");
    await page.locator("#add-pack").click();
    await page.locator("#evaluate-policy").click();
    await expect(page.locator("#policy-result")).toContainText("conflict-fail-closed");
    await page.locator("#evaluate-move").click();
    await expect(page.locator("#move-result")).toContainText("policy gate denied");
    await expect(page.locator("#policy-result")).toContainText('"legalComplianceClaim": false');
});
