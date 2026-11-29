import json
from pathlib import Path


def _infer_mongo_type(val) -> str:
    if val is None:
        return "NULL"
    if isinstance(val, bool):
        return "BOOLEAN"
    if isinstance(val, int):
        return "BIGINT"
    if isinstance(val, float):
        return "DOUBLE"
    if isinstance(val, list):
        return "JSON"
    if isinstance(val, dict):
        if "$oid" in val:
            return "OBJECTID"
        if "$date" in val:
            return "DATETIME"
        if "$numberLong" in val or "$numberInt" in val:
            return "BIGINT"
        if "$numberDecimal" in val or "$numberDouble" in val:
            return "DECIMAL"
        return "JSON"
    return "TEXT"


def _merge_mongo_types(t1: str, t2: str) -> str:
    if t1 == "NULL":
        return t2
    if t2 == "NULL" or t1 == t2:
        return t1
    if {t1, t2} <= {"BIGINT", "DOUBLE", "DECIMAL"}:
        return "DECIMAL" if "DECIMAL" in {t1, t2} else "DOUBLE"
    return "TEXT"


def parse_mongodb_files(files_input):
    """Parse MongoDB JSON / NDJSON collection exports into the common schema/row model."""
    if isinstance(files_input, (bytes, bytearray)):
        files = [("collection.json", bytes(files_input))]
    else:
        files = files_input

    result = {"tables": {}, "rows": {}, "warnings": []}

    for filename, raw in files:
        if not filename.lower().endswith((".json", ".ndjson")):
            continue
        text = raw.decode("utf-8-sig", errors="replace").strip()
        col_name = Path(filename).stem
        docs = []

        if not text:
            result["tables"][col_name] = {"columns": [], "primary_key": []}
            result["rows"].setdefault(col_name, [])
            continue

        try:
            parsed = json.loads(text)
            if isinstance(parsed, list):
                docs = [d for d in parsed if isinstance(d, dict)]
            elif isinstance(parsed, dict):
                if isinstance(parsed.get("documents"), list):
                    col_name = parsed.get("collection") or col_name
                    docs = [d for d in parsed["documents"] if isinstance(d, dict)]
                else:
                    docs = [parsed]
        except json.JSONDecodeError:
            for idx, line in enumerate(text.splitlines(), 1):
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                    if isinstance(obj, dict):
                        docs.append(obj)
                except json.JSONDecodeError as ex:
                    result["warnings"].append(f"[{filename}:{idx}] Invalid JSON line: {str(ex)[:120]}")

        field_types = {}
        field_nullable = {}
        for doc in docs:
            for k in doc:
                t = _infer_mongo_type(doc[k])
                field_types[k] = _merge_mongo_types(field_types.get(k, "NULL"), t)
                if doc[k] is None:
                    field_nullable[k] = "YES"
                else:
                    field_nullable.setdefault(k, "NO")
            for k in list(field_types.keys()):
                if k not in doc:
                    field_nullable[k] = "YES"

        cols = [
            {
                "name": k,
                "type": "TEXT" if field_types[k] == "NULL" else field_types[k],
                "nullable": field_nullable.get(k, "YES"),
                "default": None,
            }
            for k in field_types
        ]
        pk = ["_id"] if "_id" in field_types else []
        result["tables"][col_name] = {"columns": cols, "primary_key": pk}
        rows = result["rows"].setdefault(col_name, [])
        col_names = list(field_types.keys())
        for doc in docs:
            vals = [json.dumps(doc.get(k), sort_keys=True, ensure_ascii=False) for k in col_names]
            rows.append({"columns": col_names, "values": vals})

    return result
