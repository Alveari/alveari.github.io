import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "memory-commons" / "src"))

from alv_memory_commons import MemoryError, MemoryStore, make_record
from alv_memory_commons.sdk import MemoryClient, integration_references


class MemoryCommonsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="alv-memory-synthetic-")
        self.root = Path(self.temp.name) / "store"
        self.store = MemoryStore(self.root).initialize()

    def tearDown(self):
        self.temp.cleanup()

    def add(self, kind="note", visibility="internal", title="Synthetic note", body="synthetic hive authority", data=None,
            author="codex", review_after=None, provenance=None, project="demo"):
        record = make_record(project, kind, visibility, title, body, data or {}, author, review_after,
            provenance=provenance or {"origin": "synthetic-fixture"})
        result = self.store.put(record, author)
        return record, result

    def test_portable_json_markdown_and_sqlite_full_text_search_round_trip(self):
        record, result = self.add()
        loaded = self.store.get(record["id"], "codex")
        self.assertEqual(loaded["id"], record["id"])
        self.assertTrue((self.root / "records/internal" / (record["id"] + ".json")).is_file())
        self.assertTrue((self.root / "records/internal" / (record["id"] + ".md")).is_file())
        self.assertEqual(self.store.search('"hive authority"', "codex", project="demo")[0]["id"], record["id"])
        self.assertFalse(result["deduplicated"])

    def test_role_scopes_protect_internal_and_confidential_records(self):
        internal, _ = self.add()
        confidential = make_record("demo", "note", "confidential", "Synthetic confidential", "private synthetic text", {},
            "owner", provenance={"origin": "synthetic-fixture"})
        self.store.put(confidential, "owner")
        policy = self.store.policy()
        policy["principals"]["public-only"] = ["public-reader"]
        self.store.policy_path.write_text(json.dumps(policy))
        with self.assertRaisesRegex(MemoryError, "does not permit retrieving"):
            self.store.get(internal["id"], "public-only")
        with self.assertRaisesRegex(MemoryError, "does not permit retrieving"):
            self.store.get(confidential["id"], "codex")
        self.assertEqual(self.store.get(confidential["id"], "owner")["id"], confidential["id"])
        public_results = self.store.search("synthetic", "public-only")
        self.assertNotIn(confidential["id"], [row["id"] for row in public_results])

    def test_confidential_write_and_approval_write_have_explicit_roles(self):
        confidential = make_record("demo", "note", "confidential", "Synthetic confidential", "synthetic body", {},
            "codex", provenance={"origin": "synthetic-fixture"})
        with self.assertRaisesRegex(MemoryError, "does not permit this record"):
            self.store.put(confidential, "codex")
        approval = make_record("demo", "approval", "internal", "Synthetic approval", "synthetic approval decision",
            {"request": "synthetic action", "decision": "allow", "approved_by": "owner", "scope": ["demo"]},
            "codex", provenance={"origin": "synthetic-fixture"})
        with self.assertRaisesRegex(MemoryError, "author must match"):
            self.store.put(approval, "owner")
        approval = make_record("demo", "approval", "internal", "Synthetic approval", "synthetic approval decision",
            {"request": "synthetic action", "decision": "allow", "approved_by": "owner", "scope": ["demo"]},
            "codex", provenance={"origin": "synthetic-fixture"})
        with self.assertRaisesRegex(MemoryError, "does not permit this record"):
            self.store.put(approval, "codex")
        approval = make_record("demo", "approval", "internal", "Synthetic approval", "synthetic approval decision",
            {"request": "synthetic action", "decision": "allow", "approved_by": "owner", "scope": ["demo"]},
            "owner", provenance={"origin": "synthetic-fixture"})
        self.assertFalse(self.store.put(approval, "owner")["deduplicated"])

    def test_structured_decisions_checkpoints_handovers_and_state(self):
        examples = [
            ("decision", {"choice": "local-only", "rationale": "synthetic test", "consequences": ["offline"]}),
            ("task_checkpoint", {"task": "synthetic task", "completed": ["test"], "next": ["review"], "blockers": []}),
            ("agent_handover", {"from": "codex", "to": "hermes", "current_state": "offline", "next_actions": ["inspect"], "constraints": ["no activation"]}),
            ("project_state", {"status": "prototype", "current": ["schema"], "next": ["review"], "blockers": []})
        ]
        for kind, data in examples:
            record, _ = self.add(kind=kind, title="Synthetic " + kind, data=data)
            self.assertEqual(self.store.get(record["id"], "codex")["data"], data)
        with self.assertRaisesRegex(MemoryError, "missing"):
            self.add(kind="decision", data={"choice": "missing fields"})

    def test_duplicate_content_is_deduplicated_without_overwriting_original(self):
        first, result_a = self.add(title="Same synthetic content", body="same stable body")
        second, result_b = self.add(title="Same synthetic content", body="same stable body")
        self.assertNotEqual(first["id"], second["id"])
        self.assertFalse(result_a["deduplicated"])
        self.assertTrue(result_b["deduplicated"])
        self.assertEqual(result_a["id"], result_b["id"])
        self.assertTrue((self.root / "records/internal" / (first["id"] + ".json")).is_file())

    def test_concurrent_duplicate_writes_preserve_one_portable_record(self):
        first = make_record("demo", "note", "internal", "Concurrent synthetic", "same content", {}, "codex",
            provenance={"origin": "synthetic-fixture"})
        second = make_record("demo", "note", "internal", "Concurrent synthetic", "same content", {}, "codex",
            provenance={"origin": "synthetic-fixture"})
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda record: self.store.put(record, "codex"), [first, second]))
        self.assertEqual(sum(1 for result in results if result["deduplicated"]), 1)
        existing_id = results[0]["id"]
        self.assertEqual(results[1]["id"], existing_id)
        self.assertTrue((self.root / "records/internal" / (existing_id + ".json")).is_file())
        self.assertEqual(self.store.verify()["records"], 1)

    def test_record_path_collision_is_refused_without_deleting_existing_file(self):
        record = make_record("demo", "note", "internal", "Collision", "synthetic", {}, "codex",
            provenance={"origin": "synthetic-fixture"}, record_id="mem-collision")
        path = self.root / "records/internal/mem-collision.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("preserve existing record")
        with self.assertRaisesRegex(MemoryError, "already exists"):
            self.store.put(record, "codex")
        self.assertEqual(path.read_text(), "preserve existing record")

    def test_stale_information_is_flagged_and_omitted_from_initial_context(self):
        self.add(kind="project_state", title="Old synthetic state", body="old fact", data={
            "status": "old", "current": [], "next": [], "blockers": []}, review_after="2020-01-01T00:00:00Z")
        self.add(kind="project_state", title="Current synthetic state", body="current fact", data={
            "status": "active", "current": [], "next": [], "blockers": []})
        matches = self.store.search("synthetic", "codex", project="demo")
        self.assertTrue(any(row["stale"] for row in matches))
        context = self.store.context("demo", "codex", budget=2000)
        self.assertIn("Current synthetic state", context["context"])
        self.assertNotIn("Old synthetic state", context["context"])
        self.assertLessEqual(context["tokens_estimate"], 2000)

    def test_newest_stale_project_state_does_not_fall_back_to_older_state(self):
        self.add(kind="project_state", title="Old current state", body="old assertion", data={
            "status": "old", "current": [], "next": [], "blockers": []})
        self.add(kind="project_state", title="New stale state", body="needs review", data={
            "status": "unknown", "current": [], "next": [], "blockers": []}, review_after="2020-01-01T00:00:00Z")
        context = self.store.context("demo", "codex", budget=2000)
        self.assertNotIn("Old current state", context["context"])
        self.assertNotIn("New stale state", context["context"])

    def test_context_budget_and_roles_are_applied_before_return(self):
        self.add(kind="project_state", title="Public synthetic state", body="shareable state", visibility="public", data={
            "status": "active", "current": [], "next": [], "blockers": []})
        self.add(kind="project_state", title="Internal synthetic state", body="member state", data={
            "status": "active", "current": [], "next": [], "blockers": []})
        context = self.store.context("demo", "reviewer", 2000)
        self.assertIn("Internal synthetic state", context["context"])
        self.assertNotIn("Public synthetic state", context["context"])
        with self.assertRaisesRegex(MemoryError, "between 500 and 5000"):
            self.store.context("demo", "codex", 5001)

    def test_genesis_authority_and_chronosphere_provenance_is_opaque(self):
        refs = integration_references("urn:sha256:" + "a" * 64, "urn:sha256:" + "b" * 64, "event-synthetic-1")
        record, _ = self.add(provenance={"origin": "synthetic-fixture", **refs})
        self.assertEqual(self.store.get(record["id"], "codex")["provenance"]["chronosphere_event_id"], "event-synthetic-1")
        self.assertEqual(record["provenance"]["genesis_gateway"], refs["genesis_gateway"])

    def test_checkpoint_restore_verification_and_refusal_to_overwrite(self):
        record, _ = self.add()
        checkpoint = self.store.checkpoint("owner", "synthetic-session")
        self.assertTrue(self.store.verify()["valid"])
        restored_path = Path(self.temp.name) / "restored"
        restored = self.store.restore_to(checkpoint["snapshot"], restored_path, "owner")
        self.assertTrue(restored["verification"]["valid"])
        self.assertEqual(MemoryStore(restored_path).get(record["id"], "owner")["id"], record["id"])
        with self.assertRaisesRegex(MemoryError, "already exists"):
            self.store.restore_to(checkpoint["snapshot"], restored_path, "owner")
        with self.assertRaisesRegex(MemoryError, "memory-steward"):
            self.store.checkpoint("codex")

    def test_integrity_detects_portable_record_tampering(self):
        record, _ = self.add()
        path = self.root / "records/internal" / (record["id"] + ".json")
        value = json.loads(path.read_text())
        value["body"] = "tampered synthetic text"
        path.write_text(json.dumps(value))
        self.assertFalse(self.store.verify()["valid"])

    def test_json_cli_is_shell_friendly_and_refuses_missing_principal(self):
        store = Path(self.temp.name) / "cli-store"
        env = dict(os.environ)
        command = [sys.executable, str(ROOT / "bin" / "alv-memory"), "--store", str(store), "init"]
        result = subprocess.run(command, text=True, capture_output=True, env=env)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(json.loads(result.stdout)["initialized"])
        denied = subprocess.run([sys.executable, str(ROOT / "bin" / "alv-memory"), "--store", str(store),
            "add", "--principal", "unknown", "--project", "demo", "--kind", "note", "--visibility", "internal",
            "--title", "Synthetic", "--body", "Synthetic only"], text=True, capture_output=True, env=env)
        self.assertEqual(denied.returncode, 2)
        self.assertIn("local role policy", denied.stderr)

    def test_versioned_json_schemas_match_runtime_record_kinds_and_fields(self):
        record_schema = json.loads((ROOT / "memory-commons/schema/memory-record-v1.schema.json").read_text())
        state_schema = json.loads((ROOT / "memory-commons/schema/project-state-v1.schema.json").read_text())
        policy_schema = json.loads((ROOT / "memory-commons/schema/policy-v1.schema.json").read_text())
        sample = make_record("demo", "project_state", "internal", "Synthetic state", "state body",
            {"status": "active", "current": [], "next": [], "blockers": []}, "codex",
            provenance={"origin": "synthetic-fixture"})
        self.assertEqual(set(record_schema["required"]), set(sample))
        self.assertEqual(set(record_schema["properties"]["kind"]["enum"]),
            {"project_state", "decision", "approval", "task_checkpoint", "agent_handover", "note"})
        self.assertEqual(set(state_schema["required"]), {"status", "current", "next", "blockers"})
        self.assertEqual(policy_schema["properties"]["version"]["const"], 1)

    def test_python_sdk_uses_the_same_filtered_store_contract(self):
        client = MemoryClient("codex", self.root)
        record = make_record("demo", "note", "internal", "SDK synthetic record", "adapter-neutral summary", {}, "codex",
            provenance={"origin": "synthetic-fixture"})
        result = client.put(record)
        self.assertFalse(result["deduplicated"])
        self.assertEqual(client.get(record["id"])["id"], record["id"])
        self.assertEqual(client.search("adapter-neutral", project="demo")[0]["id"], record["id"])
        self.assertIn("SDK synthetic record", client.context("demo", 2000)["context"])

    def test_new_store_uses_private_local_file_modes(self):
        self.assertEqual(stat.S_IMODE(self.root.stat().st_mode), 0o700)
        self.assertEqual(stat.S_IMODE((self.root / "policy.json").stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE((self.root / "index.sqlite3").stat().st_mode), 0o600)


if __name__ == "__main__":
    unittest.main()
