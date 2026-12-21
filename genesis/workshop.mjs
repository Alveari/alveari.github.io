export function eraseHive(hives, grants, id) {
    if (!hives.delete(id)) return false;
    for (const [holder, { claims }] of grants) {
        if (claims.subject === id || claims.resource === id) grants.delete(holder);
    }
    return true;
}
