import {
    createGateway, verifyBundle, exportKey, restoreKey, parseFile,
    maxFileBytes, maxDepth, issueGrant, readStatus
} from "./profile.mjs";
import { eraseHive } from "./workshop.mjs";

const element = id => document.getElementById(id);
const hives = new Map();
const grants = new Map();
const chainOf = hive => hive.bundle.chain;
const current = () => hives.get(element("active").value);
const latest = hive => chainOf(hive).at(-1).manifest;
const workshopControls = [
    "create-button", "restore-button", "backup", "grant", "read-status", "erase", "active", "download"
].map(element);
const eraseDialog = element("erase-dialog");
let schema;

function renderLineage(id, chain) {
    const nodes = chain.map(({ manifest }) => {
        const item = document.createElement("li");
        item.textContent = manifest.displayName || manifest.id;
        return item;
    });
    element(id).replaceChildren(...nodes);
}

function renderHive() {
    const hive = current();
    element("results").hidden = !hive;
    element("grant-status").textContent = "";
    if (!hive) {
        element("hive-id").textContent = "";
        element("lineage").replaceChildren();
        element("demo").hidden = true;
        return;
    }
    const manifest = latest(hive);
    element("hive-id").textContent = manifest.id;
    renderLineage("lineage", chainOf(hive));
    const parentId = chainOf(hive).at(-2)?.manifest.id;
    element("demo").hidden = !hives.has(parentId);
}

function saveHive(hive) {
    const manifest = latest(hive);
    if (!hives.has(manifest.id)) {
        const label = (manifest.displayName || "Hive") + " · " + manifest.id.slice(11, 19);
        element("active").add(new Option(label, manifest.id));
        if (chainOf(hive).length < maxDepth) element("parent").add(new Option("Child of " + label, manifest.id));
    }
    hives.set(manifest.id, hive);
    element("active").value = manifest.id;
    renderHive();
}

async function readFile(input) {
    const file = element(input).files[0];
    if (!file || file.size > maxFileBytes) throw new Error("Choose a JSON file up to 256 KiB.");
    return parseFile(await file.text());
}

function download(value, label) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = label;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function task(id, event, buttonId, statusId, run) {
    element(id).addEventListener(event, async event => {
        event.preventDefault();
        const button = element(buttonId);
        if (button.disabled) return;
        const controls = statusId === "verify-status" ? [button] : workshopControls;
        for (const control of controls) control.disabled = true;
        const status = element(statusId);
        status.textContent = "Working…";
        try { status.textContent = await run(); }
        catch (error) { status.textContent = error.message; }
        finally { for (const control of controls) control.disabled = false; }
    });
}

task("create", "submit", "create-button", "workshop-status", async () => {
    const parent = hives.get(element("parent").value);
    const hive = await createGateway(element("name").value, schema, parent);
    saveHive(hive);
    return parent ? "Child Hive created and lineage verified." : "Independent Hive created and signature verified.";
});
task("restore", "submit", "restore-button", "workshop-status", async () => {
    const [bundle, backup] = await Promise.all([readFile("restore-package"), readFile("restore-key")]);
    saveHive(await restoreKey(bundle, backup, schema));
    element("restore").reset();
    return "Hive restored. You can now sign with its key.";
});
task("verify-form", "submit", "verify-button", "verify-status", async () => {
    element("verified-lineage").replaceChildren();
    const bundle = await readFile("public-package");
    await verifyBundle(bundle, schema);
    renderLineage("verified-lineage", bundle.chain);
    return bundle.chain.length > 1 ? "Manifest signatures and lineage verified." : "Independent root signature verified.";
});
task("backup", "click", "backup", "workshop-status", async () => {
    const hive = current();
    download(await exportKey(hive), "hive-" + latest(hive).id.slice(11, 23) + "-PRIVATE.json");
    return "Private backup exported. Keep this file to yourself.";
});
element("active").addEventListener("change", renderHive);
element("erase").addEventListener("click", () => {
    const manifest = latest(current());
    eraseDialog.dataset.hiveId = manifest.id;
    element("erase-name").textContent = manifest.displayName || "Hive";
    element("erase-id").textContent = manifest.id;
    eraseDialog.showModal();
});
element("cancel-erase").addEventListener("click", () => eraseDialog.close());
eraseDialog.addEventListener("close", () => {
    if (eraseDialog.open) return;
    delete eraseDialog.dataset.hiveId;
    element("erase-name").textContent = "";
    element("erase-id").textContent = "";
});
element("confirm-erase").addEventListener("click", () => {
    const id = eraseDialog.dataset.hiveId;
    if (!eraseHive(hives, grants, id)) {
        eraseDialog.close();
        return;
    }
    for (const selector of ["active", "parent"]) {
        const field = element(selector);
        const option = Array.from(field.options).find(option => option.value === id);
        const wasSelected = field.value === id;
        option?.remove();
        if (wasSelected && field.options.length) field.selectedIndex = 0;
    }
    eraseDialog.close();
    renderHive();
    element("workshop-status").textContent = "Hive and its associated grants erased from this workshop.";
    element(current() ? "active" : "name").focus();
});
element("download").addEventListener("click", () => {
    const hive = current();
    download(hive.bundle, "hive-" + latest(hive).id.slice(11, 23) + "-public.json");
});
task("grant", "click", "grant", "grant-status", async () => {
    const child = current();
    const childId = latest(child).id;
    const parent = hives.get(chainOf(child).at(-2).manifest.id);
    grants.set(childId, await issueGrant(parent, childId));
    return "Parent granted this child permission to read its status for 15 minutes.";
});
task("read-status", "click", "read-status", "grant-status", async () => {
    const child = current();
    const grant = grants.get(latest(child).id);
    if (!grant) throw new Error("Access denied. This child needs an explicit grant from its parent.");
    return await readStatus(grant, hives.get(chainOf(child).at(-2).manifest.id).bundle, child, schema);
});

function drawHive() {
    const canvas = element("honeycomb");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cells = [
        [320, 278, 139, 1], [210, 278, 41, .7], [375, 183, 41, .72], [375, 373, 41, .55],
        [465, 279, 83, .78], [524, 177, 38, .54], [524, 382, 47, .65],
        [305, 116, 42, .37], [230, 148, 33, .38], [299, 432, 44, .52],
        [164, 359, 55, .35], [166, 197, 26, .35], [577, 278, 28, .45],
        [459, 123, 24, .32], [604, 393, 21, .26], [438, 449, 26, .34]
    ];
    function hexagon(x, y, radius, opacity) {
        ctx.beginPath();
        for (let side = 0; side < 6; side++) {
            const angle = side * Math.PI / 3;
            const point = [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
            if (side === 0) ctx.moveTo(...point);
            else ctx.lineTo(...point);
        }
        ctx.closePath();
        ctx.strokeStyle = "rgba(255, 190, 83, " + opacity + ")";
        ctx.stroke();
    }
    ctx.clearRect(0, 0, 640, 560);
    for (const [x, y, radius, opacity] of cells) {
        ctx.shadowColor = "#e08b28";
        ctx.shadowBlur = radius > 80 ? 17 : 6;
        ctx.lineWidth = radius > 80 ? 1.4 : .8;
        for (const fraction of [1, .8, .6, .4, .2]) {
            hexagon(x, y, radius * fraction, opacity * (.4 + fraction * .55));
        }
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ffc678";
        ctx.fillRect(x - 1, y - 1, 2, 2);
    }
}

drawHive();
try {
    if (!crypto.subtle) throw new Error("Open Genesis over HTTPS or localhost to use browser signing.");
    const response = await fetch("./gateway-manifest.schema.json");
    if (!response.ok) throw new Error("The Genesis schema could not be loaded.");
    schema = await response.json();
    for (const id of ["create-button", "verify-button", "restore-button"]) element(id).disabled = false;
} catch (error) {
    element("workshop-status").textContent = error.message;
    element("verify-status").textContent = error.message;
}
