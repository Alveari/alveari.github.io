"""JSON-only command line protocol for shell and agent-harness integration."""

import argparse
import json
import sys

from .core import MemoryError, MemoryStore, make_record


def emit(value):
    print(json.dumps(value, ensure_ascii=False, sort_keys=True))


def parser():
    root = argparse.ArgumentParser(prog="alv-memory")
    root.add_argument("--store", help="local store path; defaults to ~/.alvearium-memory-commons")
    commands = root.add_subparsers(dest="command", required=True)
    commands.add_parser("init")
    add = commands.add_parser("add")
    add.add_argument("--principal", required=True)
    add.add_argument("--project", required=True)
    add.add_argument("--kind", required=True)
    add.add_argument("--visibility", required=True)
    add.add_argument("--epistemic-status", choices=("observation", "assertion", "interpretation", "verified_fact"), default="assertion")
    add.add_argument("--title", required=True)
    add.add_argument("--body", required=True)
    add.add_argument("--data", default="{}")
    add.add_argument("--provenance", default='{"origin":"local-agent-entry"}')
    add.add_argument("--review-after")
    add.add_argument("--tag", action="append", default=[])
    search = commands.add_parser("search")
    search.add_argument("--principal", required=True)
    search.add_argument("--query", required=True)
    search.add_argument("--project")
    search.add_argument("--limit", type=int, default=20)
    search.add_argument("--exclude-stale", action="store_true")
    context = commands.add_parser("context")
    context.add_argument("--principal", required=True)
    context.add_argument("--project", required=True)
    context.add_argument("--budget", type=int, default=4000)
    get = commands.add_parser("get")
    get.add_argument("--principal", required=True)
    get.add_argument("--id", required=True)
    check = commands.add_parser("checkpoint")
    check.add_argument("--principal", required=True)
    check.add_argument("--label", default="session")
    restore = commands.add_parser("restore")
    restore.add_argument("--principal", required=True)
    restore.add_argument("--snapshot", required=True)
    restore.add_argument("--to", required=True)
    commands.add_parser("verify")
    return root


def main(argv=None):
    args = parser().parse_args(argv)
    store = MemoryStore(args.store)
    try:
        if args.command == "init":
            store.initialize()
            emit({"initialized": True, "store": str(store.root), "policy": "default local roles; edit policy.json under steward control"})
        elif args.command == "add":
            try:
                data, provenance = json.loads(args.data), json.loads(args.provenance)
            except ValueError as exc:
                raise MemoryError("data and provenance must be JSON objects: " + str(exc))
            record = make_record(args.project, args.kind, args.visibility, args.title, args.body,
                data, args.principal, args.review_after, args.tag, provenance, epistemic_status=args.epistemic_status)
            emit(store.put(record, args.principal))
        elif args.command == "search":
            emit({"results": store.search(args.query, args.principal, args.project, args.limit, not args.exclude_stale)})
        elif args.command == "context":
            emit(store.context(args.project, args.principal, args.budget))
        elif args.command == "get":
            value = store.get(args.id, args.principal)
            if value is None:
                raise MemoryError("record not found")
            emit(value)
        elif args.command == "checkpoint":
            emit(store.checkpoint(args.principal, args.label))
        elif args.command == "restore":
            emit(store.restore_to(args.snapshot, args.to, args.principal))
        elif args.command == "verify":
            result = store.verify()
            emit(result)
            return 0 if result["valid"] else 2
        return 0
    except (MemoryError, OSError, ValueError) as exc:
        print(json.dumps({"error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 2
