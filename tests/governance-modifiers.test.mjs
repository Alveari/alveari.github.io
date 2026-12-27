import test from "node:test";
import assert from "node:assert/strict";
import { governancePresetNames, governanceModifier, composeAuthorityModifiers } from "../genesis/modifiers.mjs";

test("governance presets are declarative policy data and never claim legal certification", () => {
    assert.deepEqual(governancePresetNames, ["independent-agent", "research-laboratory", "cooperative", "enterprise", "dao", "custom"]);
    for (const preset of governancePresetNames) assert.equal(governanceModifier(preset).certification, false);
    assert.throws(() => governanceModifier("jurisdiction-pack"), /Unknown governance preset/);
});

test("composed authority modifiers only narrow authority and choose the lowest delegation ceiling", () => {
    const a = governanceModifier("independent-agent", { id: "a", eligiblePrincipals: [] });
    a.policies[0].constraints.allowedActions = ["read", "write"];
    const b = governanceModifier("custom", { id: "b", eligiblePrincipals: [] });
    b.policies[0].scope = "authority-ceiling";
    b.policies[0].constraints = { allowedActions: ["read"], maxDelegationDepth: 0 };
    assert.deepEqual(composeAuthorityModifiers([a, b]), { allowedActions: ["read"], allowedResources: undefined, maxDelegationDepth: 0, approvalRequired: true });
});

test("mandatory policy applicability and conflicting requirements fail closed", () => {
    assert.throws(() => governanceModifier("custom", { extension: { id: "x", source: "synthetic", version: "1", effectiveAt: "2026-12-28T00:00:00Z", mandatory: false, policy: {} } }), /explicit mandatory/);
    const modifier = governanceModifier("independent-agent");
    modifier.policies[0].constraints.mandatoryConflict = true;
    assert.throws(() => composeAuthorityModifiers([modifier]), /fail closed/);
});
