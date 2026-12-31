export function eraseHive(hives, grants, id) {
    if (!hives.delete(id)) return false;
    for (const [holder, { claims }] of grants) {
        if (claims.subject === id || claims.resource === id) grants.delete(holder);
    }
    return true;
}

export function eraseAuthorityForHive(records, revocations, id) {
    const removed = new Set();
    let changed;
    do {
        changed = false;
        for (const [commitment, record] of records) {
            if (record.issuerId === id || record.subjectId === id || removed.has(record.parentCommitment)) {
                records.delete(commitment);
                revocations.delete(commitment);
                removed.add(commitment);
                changed = true;
            }
        }
    } while (changed);
    return removed.size;
}
