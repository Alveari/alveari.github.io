import { initializeDisposableState, listExperiments, listPresets, resetDisposableState, runExperiment, runExperimentDefinition, sweepExperiment, testLabProfile } from "./sdk.mjs";

const allowedFields = new Set(["profile", "version", "requestId", "operation", "experimentId", "options", "sweep", "definition", "confirmation"]);

/** JSON-only local harness interface. It never performs network or external actions. */
export async function handleTestLabRequest(request) {
    if (!request || typeof request !== "object" || Array.isArray(request) || Object.keys(request).some(key => !allowedFields.has(key))
        || request.profile !== testLabProfile || request.version !== 1 || typeof request.operation !== "string")
        throw new Error("Malformed or unsupported TestLab request envelope.");
    if (request.requestId !== undefined && (typeof request.requestId !== "string" || request.requestId.length > 128)) throw new Error("Invalid requestId.");
    let result;
    if (request.operation === "list") result = { experiments: listExperiments(), presets: listPresets() };
    else if (request.operation === "run") {
        if (typeof request.experimentId !== "string") throw new Error("run requires experimentId.");
        await initializeDisposableState();
        result = await runExperiment(request.experimentId, request.options ?? {});
    } else if (request.operation === "sweep") {
        if (typeof request.experimentId !== "string" || !request.sweep) throw new Error("sweep requires experimentId and sweep values.");
        await initializeDisposableState();
        result = await sweepExperiment(request.experimentId, request.options ?? {}, request.sweep);
    } else if (request.operation === "run-definition") {
        await initializeDisposableState();
        result = await runExperimentDefinition(request.definition);
    } else if (request.operation === "reset") result = await resetDisposableState({ confirmation: request.confirmation });
    else throw new Error("Supported operations: list, run, sweep, reset.");
    return { profile: testLabProfile, version: 1, requestId: request.requestId ?? null, result };
}
