"""Versioned, local memory records with SQLite FTS5 and portable files."""

import hashlib
import json
import os
import re
import shutil
import sqlite3
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path

PROFILE = "alv-memory-record-v1"
STATE_PROFILE = "alv-project-state-v1"
KINDS = {"project_state", "decision", "approval", "task_checkpoint", "agent_handover", "note"}
VISIBILITY = {"public", "internal", "confidential"}
EPISTEMIC_STATUS = {"observation", "assertion", "interpretation", "verified_fact"}
SLUG = re.compile(r"^[a-z0-9][a-z0-9._-]{0,79}$")
ROLES = {"public-reader", "project-member", "memory-writer", "decision-writer", "memory-approver",
         "confidential-reader", "confidential-writer", "memory-steward"}


class MemoryError(ValueError):
    pass


def utc_now():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest(value):
    return "urn:sha256:" + hashlib.sha256(canonical(value).encode("utf-8")).hexdigest()


def token_estimate(text):
    """Conservative rough token estimate for budget accounting, not tokenizer output."""
    return max(1, (len(text.encode("utf-8")) + 3) // 4)


def default_policy():
    return {"profile": "alv-memory-policy-v1", "version": 1, "principals": {
        "owner": sorted(ROLES),
        "codex": ["public-reader", "project-member", "memory-writer", "decision-writer"],
        "hermes": ["public-reader", "project-member", "memory-writer", "decision-writer"],
        "reviewer": ["public-reader", "project-member"]
    }}


def validate_record(record):
    required = {"profile", "version", "id", "project", "kind", "visibility", "epistemic_status", "title", "body", "data",
                "author", "created_at", "updated_at", "review_after", "status", "tags", "provenance"}
    if not isinstance(record, dict) or set(record) != required:
        raise MemoryError("record must contain exactly the versioned record fields")
    if record["profile"] != PROFILE or record["version"] != 1:
        raise MemoryError("unsupported memory record profile or version")
    if not isinstance(record["id"], str) or not SLUG.fullmatch(record["id"]):
        raise MemoryError("record id is invalid")
    if not isinstance(record["project"], str) or not SLUG.fullmatch(record["project"]):
        raise MemoryError("project slug is invalid")
    if record["kind"] not in KINDS or record["visibility"] not in VISIBILITY or record["epistemic_status"] not in EPISTEMIC_STATUS:
        raise MemoryError("record kind or visibility is invalid")
    for field in ("title", "body", "author"):
        if not isinstance(record[field], str) or not record[field].strip() or len(record[field]) > 100_000:
            raise MemoryError(field + " must be nonempty text within the size limit")
    if not isinstance(record["data"], dict) or not isinstance(record["provenance"], dict):
        raise MemoryError("data and provenance must be JSON objects")
    provenance_keys = {"origin", "source_ref", "source_commitment", "genesis_gateway", "authority_commitment", "chronosphere_event_id"}
    if set(record["provenance"]) - provenance_keys or not isinstance(record["provenance"].get("origin"), str):
        raise MemoryError("provenance must name an origin and use only supported reference fields")
    for key, value in record["provenance"].items():
        if not isinstance(value, str) or not value.strip() or len(value) > 512:
            raise MemoryError("provenance values must be bounded nonempty strings")
        if key in {"source_commitment", "genesis_gateway", "authority_commitment"} and not re.fullmatch(r"urn:sha256:[0-9a-f]{64}", value):
            raise MemoryError(key + " must be a SHA-256 URN")
    if not isinstance(record["tags"], list) or len(record["tags"]) > 64 or not all(isinstance(tag, str) for tag in record["tags"]):
        raise MemoryError("tags must be a bounded string list")
    if record["status"] not in ("active", "superseded", "archived"):
        raise MemoryError("record status is invalid")
    for field in ("created_at", "updated_at", "review_after"):
        value = record[field]
        if value is None and field == "review_after":
            continue
        if value is None:
            raise MemoryError(field + " cannot be null")
        else:
            try:
                point = datetime.fromisoformat(value.replace("Z", "+00:00"))
                if point.tzinfo is None:
                    raise ValueError("timezone missing")
            except (AttributeError, ValueError):
                raise MemoryError(field + " must be an ISO 8601 timestamp with a timezone")
    data = record["data"]
    expected = {
        "decision": ("choice", "rationale", "consequences"),
        "approval": ("request", "decision", "approved_by", "scope"),
        "task_checkpoint": ("task", "completed", "next", "blockers"),
        "agent_handover": ("from", "to", "current_state", "next_actions", "constraints"),
        "project_state": ("status", "current", "next", "blockers")
    }.get(record["kind"], ())
    missing = [key for key in expected if key not in data]
    if missing:
        raise MemoryError("structured " + record["kind"] + " data is missing: " + ", ".join(missing))
    if record["kind"] in {"task_checkpoint", "project_state"}:
        for key in ("completed", "current", "next", "blockers"):
            if key in data and (not isinstance(data[key], list) or not all(isinstance(item, str) for item in data[key])):
                raise MemoryError("structured " + key + " must be a string list")
    if record["kind"] == "approval" and data["decision"] not in {"approve", "deny", "allow", "reject"}:
        raise MemoryError("approval decision must explicitly allow or deny")
    text_fields = {
        "decision": ("choice", "rationale"), "approval": ("request", "approved_by"),
        "task_checkpoint": ("task",), "agent_handover": ("from", "to", "current_state")
    }.get(record["kind"], ())
    if any(not isinstance(data[key], str) or not data[key].strip() for key in text_fields):
        raise MemoryError("structured record text fields must be nonempty strings")
    if record["kind"] == "decision" and (not isinstance(data["consequences"], list)
            or not all(isinstance(item, str) for item in data["consequences"])):
        raise MemoryError("decision consequences must be a string list")
    if record["kind"] == "approval":
        scope = data["scope"]
        if not ((isinstance(scope, str) and scope.strip()) or
                (isinstance(scope, list) and bool(scope) and all(isinstance(item, str) and item.strip() for item in scope)) or
                (isinstance(scope, dict) and bool(scope))):
            raise MemoryError("approval scope must explicitly name a nonempty string, string list, or object")
    if record["kind"] == "agent_handover" and any(not isinstance(data[key], list) or not all(isinstance(item, str) for item in data[key])
            for key in ("next_actions", "constraints")):
        raise MemoryError("handover next_actions and constraints must be string lists")
    return record


def make_record(project, kind, visibility, title, body, data, author, review_after=None,
                tags=None, provenance=None, record_id=None, created_at=None, epistemic_status="assertion"):
    now = utc_now()
    record = {"profile": PROFILE, "version": 1,
        "id": record_id or "mem-" + uuid.uuid4().hex,
        "project": project, "kind": kind, "visibility": visibility, "epistemic_status": epistemic_status, "title": title, "body": body,
        "data": data or {}, "author": author, "created_at": created_at or now, "updated_at": now,
        "review_after": review_after, "status": "active", "tags": tags or [],
        "provenance": provenance if provenance is not None else {"origin": "local-agent-entry"}}
    return validate_record(record)


def policy_roles(policy, principal):
    if not isinstance(policy, dict) or set(policy) != {"profile", "version", "principals"} or policy.get("profile") != "alv-memory-policy-v1" or policy.get("version") != 1:
        raise MemoryError("unsupported local role policy")
    principals = policy.get("principals")
    if not isinstance(principals, dict) or not principals:
        raise MemoryError("local role policy principals are invalid")
    for name, assigned in principals.items():
        if not isinstance(name, str) or not SLUG.fullmatch(name) or not isinstance(assigned, list) \
                or not all(isinstance(role, str) and role in ROLES for role in assigned) \
                or len(set(assigned)) != len(assigned):
            raise MemoryError("local role policy contains an invalid principal or role")
    roles = principals.get(principal)
    if not isinstance(roles, list) or not all(role in ROLES for role in roles):
        raise MemoryError("principal is absent from the local role policy")
    return set(roles)


def can_read(record, roles):
    if "memory-steward" in roles:
        return True
    if record["visibility"] == "public":
        return bool(roles & {"public-reader", "project-member", "memory-writer", "decision-writer", "memory-approver"})
    if record["visibility"] == "internal":
        return bool(roles & {"project-member", "memory-writer", "decision-writer", "memory-approver"})
    return "confidential-reader" in roles or "confidential-writer" in roles


def can_write(record, roles):
    if "memory-steward" in roles:
        return True
    if record["visibility"] == "confidential":
        return "confidential-writer" in roles
    if record["kind"] == "approval":
        return "memory-approver" in roles
    if record["kind"] == "decision":
        return "decision-writer" in roles
    return "memory-writer" in roles


def render_markdown(record):
    header = {key: record[key] for key in ("profile", "version", "id", "project", "kind", "visibility", "epistemic_status",
        "title", "author", "created_at", "updated_at", "review_after", "status", "tags", "provenance")}
    return "---\n" + canonical(header) + "\n---\n\n# " + record["title"] + "\n\n" + record["body"] + "\n\n## Structured data\n\n```json\n" + json.dumps(record["data"], indent=2, ensure_ascii=False) + "\n```\n"


class MemoryStore:
    def __init__(self, root=None):
        self.root = Path(root or os.environ.get("ALV_MEMORY_HOME", Path.home() / ".alvearium-memory-commons")).expanduser()
        self.db_path = self.root / "index.sqlite3"
        self.records_path = self.root / "records"
        self.policy_path = self.root / "policy.json"

    def initialize(self):
        self._secure_dir(self.root)
        self._secure_dir(self.records_path)
        if not self.policy_path.exists():
            self._atomic_text(self.policy_path, json.dumps(default_policy(), indent=2) + "\n")
        db = sqlite3.connect(str(self.db_path), timeout=10)
        try:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS records (
                    id TEXT PRIMARY KEY, project TEXT NOT NULL, kind TEXT NOT NULL,
                    visibility TEXT NOT NULL, epistemic_status TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
                    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, review_after TEXT,
                    status TEXT NOT NULL, content_hash TEXT NOT NULL UNIQUE, json_path TEXT NOT NULL
                );
                CREATE VIRTUAL TABLE IF NOT EXISTS records_fts USING fts5(
                    id UNINDEXED, project, kind, title, body, tags
                );
                CREATE INDEX IF NOT EXISTS records_project_idx ON records(project, visibility, status);
            """)
        finally:
            db.close()
        os.chmod(str(self.db_path), 0o600)
        return self

    def _secure_dir(self, path):
        path.mkdir(mode=0o700, parents=True, exist_ok=True)
        try:
            os.chmod(str(path), 0o700)
        except OSError:
            pass

    def _atomic_text(self, path, content):
        self._secure_dir(path.parent)
        fd, tmp = tempfile.mkstemp(prefix=".write-", dir=str(path.parent))
        try:
            os.fchmod(fd, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                stream.write(content)
            os.replace(tmp, str(path))
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)

    def _connect(self):
        if not self.db_path.exists():
            raise MemoryError("store is not initialized; run init first")
        db = sqlite3.connect(str(self.db_path), timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def policy(self):
        try:
            return json.loads(self.policy_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            raise MemoryError("local role policy is missing or invalid")

    def _roles(self, principal):
        return policy_roles(self.policy(), principal)

    def _record_paths(self, record):
        directory = self.records_path / record["visibility"]
        self._secure_dir(directory)
        return directory / (record["id"] + ".json"), directory / (record["id"] + ".md")

    def put(self, record, principal):
        validate_record(record)
        roles = self._roles(principal)
        if record["author"] != principal:
            raise MemoryError("record author must match the authenticated local principal")
        if not can_write(record, roles):
            raise MemoryError("role does not permit this record kind or visibility")
        semantic = {key: record[key] for key in ("project", "kind", "visibility", "epistemic_status", "title", "body", "data", "tags", "provenance")}
        content_hash = digest(semantic)
        db = self._connect()
        files_created = False
        try:
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute("SELECT id FROM records WHERE content_hash=?", (content_hash,)).fetchone()
            if existing:
                return {"id": existing["id"], "deduplicated": True, "content_hash": content_hash}
            json_path, md_path = self._record_paths(record)
            if json_path.exists() or md_path.exists():
                raise MemoryError("record path already exists; refusing to overwrite")
            db.execute("INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (record["id"], record["project"], record["kind"], record["visibility"], record["epistemic_status"], record["title"],
                 record["body"], record["created_at"], record["updated_at"], record["review_after"],
                 record["status"], content_hash, str(json_path.relative_to(self.root))))
            db.execute("INSERT INTO records_fts VALUES (?, ?, ?, ?, ?, ?)",
                (record["id"], record["project"], record["kind"], record["title"], record["body"], " ".join(record["tags"])))
            files_created = True
            self._atomic_text(json_path, json.dumps(record, indent=2, ensure_ascii=False) + "\n")
            self._atomic_text(md_path, render_markdown(record))
            db.commit()
            return {"id": record["id"], "deduplicated": False, "content_hash": content_hash}
        except Exception:
            db.rollback()
            if files_created:
                json_path.unlink(missing_ok=True)
                md_path.unlink(missing_ok=True)
            raise
        finally:
            db.close()

    def get(self, record_id, principal):
        db = self._connect()
        try:
            row = db.execute("SELECT json_path FROM records WHERE id=?", (record_id,)).fetchone()
        finally:
            db.close()
        if row is None:
            return None
        record = json.loads((self.root / row["json_path"]).read_text(encoding="utf-8"))
        if not can_read(record, self._roles(principal)):
            raise MemoryError("role does not permit retrieving this record")
        record["stale"] = self.is_stale(record)
        return record

    def is_stale(self, record, now=None):
        if record.get("review_after") is None:
            return False
        point = datetime.fromisoformat((now or utc_now()).replace("Z", "+00:00"))
        due = datetime.fromisoformat(record["review_after"].replace("Z", "+00:00"))
        return point >= due

    def search(self, query, principal, project=None, limit=20, include_stale=True):
        if not isinstance(query, str) or not query.strip() or len(query) > 512:
            raise MemoryError("search query must be nonempty and at most 512 characters")
        terms = re.findall(r"[\w]+", query, flags=re.UNICODE)
        if not terms:
            raise MemoryError("search query must contain letters or numbers")
        expression = " OR ".join('"' + term.replace('"', '""') + '"' for term in terms)
        if not 1 <= limit <= 100:
            raise MemoryError("result limit must be between 1 and 100")
        roles = self._roles(principal)
        db = self._connect()
        visible = [visibility for visibility in VISIBILITY if can_read({"visibility": visibility}, roles)]
        if not visible:
            return []
        try:
            sql = "SELECT r.id, r.json_path, bm25(records_fts) AS rank FROM records_fts JOIN records r ON r.id=records_fts.id WHERE records_fts MATCH ? AND r.visibility IN (" + ",".join("?" for _ in visible) + ")"
            params = [expression] + visible
            if project is not None:
                sql += " AND r.project=?"
                params.append(project)
            sql += " ORDER BY rank, r.updated_at DESC LIMIT ?"
            params.append(limit * 4)
            rows = db.execute(sql, params).fetchall()
        except sqlite3.OperationalError as exc:
            raise MemoryError("invalid full-text query: " + str(exc))
        finally:
            db.close()
        out = []
        for row in rows:
            record = json.loads((self.root / row["json_path"]).read_text(encoding="utf-8"))
            if can_read(record, roles):
                record["stale"] = self.is_stale(record)
                if include_stale or not record["stale"]:
                    record["rank"] = row["rank"]
                    out.append(record)
            if len(out) >= limit:
                break
        return out

    def context(self, project, principal, budget=4000):
        if not 500 <= budget <= 5000:
            raise MemoryError("context budget must be between 500 and 5000 estimated tokens")
        roles = self._roles(principal)
        db = self._connect()
        try:
            rows = db.execute("SELECT json_path FROM records WHERE project=? AND status='active' ORDER BY CASE kind WHEN 'project_state' THEN 0 WHEN 'decision' THEN 1 WHEN 'approval' THEN 2 WHEN 'task_checkpoint' THEN 3 WHEN 'agent_handover' THEN 4 ELSE 5 END, updated_at DESC, rowid DESC", (project,)).fetchall()
        finally:
            db.close()
        records = []
        project_state_seen = False
        for row in rows:
            record = json.loads((self.root / row["json_path"]).read_text(encoding="utf-8"))
            if not can_read(record, roles):
                continue
            if record["kind"] == "project_state":
                if project_state_seen:
                    continue
                project_state_seen = True
            if not self.is_stale(record):
                records.append(record)
        sections, used = [], 0
        for record in records:
            chunk = "## " + record["kind"].replace("_", " ").title() + " [" + record["epistemic_status"] + "]: " + record["title"] + "\n" + record["body"] + "\nStructured: " + canonical(record["data"]) + "\n"
            amount = token_estimate(chunk)
            if used + amount <= budget:
                sections.append(chunk)
                used += amount
        return {"profile": "alv-agent-context-v1", "project": project, "principal": principal,
                "budget_estimate": budget, "tokens_estimate": used, "records": len(sections),
                "context": "\n".join(sections), "selection": "high-priority current project records; stale items omitted"}

    def checkpoint(self, principal, label="session"):
        if "memory-steward" not in self._roles(principal):
            raise MemoryError("only memory-steward may create a full-store recovery snapshot")
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        safe_label = re.sub(r"[^a-zA-Z0-9._-]+", "-", label)[:40] or "session"
        destination = self.root / "snapshots" / (stamp + "-" + safe_label + "-" + uuid.uuid4().hex[:8])
        self._secure_dir(destination)
        try:
            source = self._connect()
            target = sqlite3.connect(str(destination / "index.sqlite3"))
            source.backup(target)
            target.close()
            source.close()
            os.chmod(str(destination / "index.sqlite3"), 0o600)
            shutil.copytree(str(self.records_path), str(destination / "records"))
            shutil.copy2(str(self.policy_path), str(destination / "policy.json"))
            os.chmod(str(destination / "policy.json"), 0o600)
            return {"snapshot": str(destination), "created_at": utc_now(), "records": self.verify()["records"]}
        except Exception:
            shutil.rmtree(str(destination), ignore_errors=True)
            raise

    def restore_to(self, snapshot, destination, principal):
        if "memory-steward" not in self._roles(principal):
            raise MemoryError("only memory-steward may restore a full-store snapshot")
        source = Path(snapshot).expanduser()
        dest = Path(destination).expanduser()
        if not (source / "index.sqlite3").is_file() or not (source / "records").is_dir() or not (source / "policy.json").is_file():
            raise MemoryError("snapshot is incomplete")
        if dest.exists():
            raise MemoryError("restore destination already exists; refusing to overwrite")
        self._secure_dir(dest)
        try:
            shutil.copy2(str(source / "index.sqlite3"), str(dest / "index.sqlite3"))
            shutil.copy2(str(source / "policy.json"), str(dest / "policy.json"))
            shutil.copytree(str(source / "records"), str(dest / "records"))
            os.chmod(str(dest / "index.sqlite3"), 0o600)
            os.chmod(str(dest / "policy.json"), 0o600)
            restored = MemoryStore(dest)
            check = restored.verify()
            if not check["valid"]:
                raise MemoryError("restored snapshot failed verification")
            return {"destination": str(dest), "verification": check}
        except Exception:
            shutil.rmtree(str(dest), ignore_errors=True)
            raise

    def verify(self):
        db = self._connect()
        errors, checked = [], 0
        try:
            rows = db.execute("SELECT id, json_path, content_hash FROM records ORDER BY id").fetchall()
            for row in rows:
                try:
                    record = json.loads((self.root / row["json_path"]).read_text(encoding="utf-8"))
                    validate_record(record)
                    semantic = {key: record[key] for key in ("project", "kind", "visibility", "epistemic_status", "title", "body", "data", "tags", "provenance")}
                    if record["id"] != row["id"] or digest(semantic) != row["content_hash"]:
                        errors.append(row["id"] + ": content hash mismatch")
                    if not (self.root / row["json_path"]).with_suffix(".md").is_file():
                        errors.append(row["id"] + ": Markdown companion missing")
                    elif (self.root / row["json_path"]).with_suffix(".md").read_text(encoding="utf-8") != render_markdown(record):
                        errors.append(row["id"] + ": Markdown companion mismatch")
                    checked += 1
                except Exception as exc:
                    errors.append(row["id"] + ": " + str(exc))
            db.execute("INSERT INTO records_fts(records_fts) VALUES ('integrity-check')")
        except sqlite3.DatabaseError as exc:
            errors.append("index: " + str(exc))
        finally:
            db.close()
        return {"valid": not errors, "records": checked, "errors": errors}
