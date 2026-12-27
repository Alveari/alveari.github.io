"""Small harness-neutral Python SDK over the local memory CLI/store contract."""

from .core import MemoryStore


class MemoryClient:
    def __init__(self, principal, root=None):
        self.principal = principal
        self.store = MemoryStore(root)

    def put(self, record):
        return self.store.put(record, self.principal)

    def get(self, record_id):
        return self.store.get(record_id, self.principal)

    def search(self, query, project=None, limit=20, include_stale=True):
        return self.store.search(query, self.principal, project, limit, include_stale)

    def context(self, project, budget=4000):
        return self.store.context(project, self.principal, budget)

    def checkpoint(self, label="session"):
        return self.store.checkpoint(self.principal, label)


def integration_references(genesis_gateway=None, authority_commitment=None, chronosphere_event_id=None):
    """Return opaque provenance references; this helper verifies no external trust."""
    values = {"genesis_gateway": genesis_gateway, "authority_commitment": authority_commitment,
              "chronosphere_event_id": chronosphere_event_id}
    return {key: value for key, value in values.items() if value is not None}
