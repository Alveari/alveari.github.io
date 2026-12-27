import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

schema_path, instance_path = map(Path, sys.argv[1:3])
schema = json.loads(schema_path.read_text(encoding="utf-8"))
instance = json.loads(instance_path.read_text(encoding="utf-8"))
validator = Draft202012Validator(schema, format_checker=FormatChecker())
errors = sorted(validator.iter_errors(instance), key=lambda error: list(map(str, error.absolute_path)))
if errors:
    for error in errors:
        print("/".join(map(str, error.absolute_path)) + ": " + error.message, file=sys.stderr)
    raise SystemExit(1)
print(f"Schema accepted: {schema_path}")
