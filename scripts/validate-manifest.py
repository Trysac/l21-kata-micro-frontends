"""Validate portfolio.yaml against the pinned Hub schema copy in schemas/vendor/ (from
00-portfolio-platform/schema) and katajam.impl.yaml against the spec's r2-impl.v1. Run: python -I scripts/validate-manifest.py"""
import json, pathlib, sys
import yaml
from jsonschema import Draft202012Validator
from referencing import Registry, Resource

root = pathlib.Path(__file__).resolve().parent.parent
vendor = root / "schemas" / "vendor"
schemas = {p.name: json.loads(p.read_text(encoding="utf8")) for p in vendor.glob("*.schema.json")}
registry = Registry().with_resources(
    [(s["$id"], Resource.from_contents(s)) for s in schemas.values()]
    + [(name, Resource.from_contents(s)) for name, s in schemas.items()]
)
manifest = yaml.safe_load((root / "portfolio.yaml").read_text(encoding="utf8"))
validator = Draft202012Validator(schemas["portfolio.schema.json"], registry=registry)
errors = sorted(validator.iter_errors(manifest), key=lambda e: list(e.path))
words = len(str(manifest.get("tagline", "")).split())
if words > 12:
    print(f"tagline: {words} words > 12")
    errors.append(None)
for e in errors:
    if e is not None:
        print(f"{'.'.join(map(str, e.path)) or '(root)'}: {e.message}")
print("portfolio.yaml: ok" if not errors else f"portfolio.yaml: {len(errors)} problem(s)")

# katajam.impl.yaml against the spec's r2-impl.v1 (vendored)
impl_schema = json.loads((root / "vendor/katajam-spec/impl/r2-impl.v1.schema.json").read_text(encoding="utf8"))
impl = yaml.safe_load((root / "katajam.impl.yaml").read_text(encoding="utf8"))
impl_errors = list(Draft202012Validator(impl_schema).iter_errors(impl))
for e in impl_errors:
    print(f"katajam.impl.yaml {'.'.join(map(str, e.path)) or '(root)'}: {e.message}")
print("katajam.impl.yaml: ok" if not impl_errors else f"katajam.impl.yaml: {len(impl_errors)} problem(s)")
sys.exit(1 if errors or impl_errors else 0)
