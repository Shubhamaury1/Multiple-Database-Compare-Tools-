import json
import re
from collections import Counter


def norm(s):
    return re.sub(r"\s+", " ", (s or "").strip().upper())


def canonical_type(type_str: str) -> str:
    """Map dialect-specific SQL/NoSQL types to a canonical type family for cross-DB comparison."""
    t = norm(type_str)
    t = re.sub(r"\b(UNSIGNED|ZEROFILL|WITH TIME ZONE|WITHOUT TIME ZONE|VARYING)\b", "", t).strip()
    t = re.sub(r"\s+", " ", t)

    m = re.match(r"^([A-Z0-9_ ]+?)(?:\(([^)]+)\))?$", t)
    base = m.group(1).strip() if m else t
    params = m.group(2).replace(" ", "") if m and m.group(2) else ""

    if base in {"BOOL", "BOOLEAN", "BIT"} or (base == "TINYINT" and params == "1") or (base == "NUMBER" and params == "1"):
        return "BOOLEAN"
    if base in {"TINYINT", "SMALLINT", "MEDIUMINT", "INT", "INTEGER", "INT2", "INT4", "SERIAL", "SMALLSERIAL"}:
        return "INT"
    if base in {"BIGINT", "INT8", "BIGSERIAL"}:
        return "BIGINT"
    if base == "NUMBER":
        if params and "," not in params and int(params.split(",")[0]) <= 10:
            return "INT"
        if params and "," not in params:
            return "BIGINT"
        return f"DECIMAL({params})" if params else "DECIMAL"
    if base in {"DECIMAL", "NUMERIC", "MONEY", "SMALLMONEY"}:
        return f"DECIMAL({params})" if params else "DECIMAL"
    if base in {"FLOAT", "DOUBLE", "REAL", "DOUBLE PRECISION", "BINARY_FLOAT", "BINARY_DOUBLE"}:
        return "FLOAT"
    if base in {"VARCHAR", "VARCHAR2", "NVARCHAR", "NVARCHAR2", "CHARACTER"}:
        return f"STRING({params})" if params else "TEXT"
    if base in {"CHAR", "NCHAR"}:
        if params == "36":
            return "UUID"
        return f"STRING({params})" if params else "STRING"
    if base in {"TEXT", "TINYTEXT", "MEDIUMTEXT", "LONGTEXT", "CLOB", "NCLOB"}:
        return "TEXT"
    if base in {"DATETIME", "DATETIME2", "SMALLDATETIME", "TIMESTAMP", "TIMESTAMPTZ", "DATETIMEOFFSET"}:
        return "DATETIME"
    if base == "DATE":
        return "DATE"
    if base == "TIME":
        return "TIME"
    if base in {"JSON", "JSONB"}:
        return "JSON"
    if base in {"BLOB", "TINYBLOB", "MEDIUMBLOB", "LONGBLOB", "BYTEA", "BINARY", "VARBINARY", "RAW"}:
        return "BINARY"
    if base in {"UUID", "UNIQUEIDENTIFIER", "OBJECTID"}:
        return "UUID"
    return t


def _table_detail_item(name: str, table_meta: dict) -> dict:
    cols = table_meta["columns"]
    return {
        "table": name,
        "column_count": len(cols),
        "columns": [{"name": c["name"], "type": c["type"], "nullable": c["nullable"]} for c in cols],
    }


def compare_schemas(s, t, mode: str = "same", source_db: str = "mysql", target_db: str = "mysql"):
    is_cross = mode == "cross"

    if is_cross:
        s_map = {k.lower(): k for k in s["tables"]}
        t_map = {k.lower(): k for k in t["tables"]}
        common_keys = sorted(set(s_map) & set(t_map))
        missing = sorted(s_map[k] for k in (set(s_map) - set(t_map)))
        extra = sorted(t_map[k] for k in (set(t_map) - set(s_map)))
        pairs = [(s_map[k], t_map[k]) for k in common_keys]
        common = [s_map[k] for k in common_keys]
    else:
        st = set(s["tables"])
        tt = set(t["tables"])
        common = sorted(st & tt)
        missing = sorted(st - tt)
        extra = sorted(tt - st)
        pairs = [(name, name) for name in common]

    s_norm_map = {re.sub(r"[_\s]+", "", name.lower()): name for name in missing}
    similar_tables = []
    for ext in extra:
        ext_norm = re.sub(r"[_\s]+", "", ext.lower())
        if ext_norm in s_norm_map:
            similar_tables.append({"source": s_norm_map[ext_norm], "target": ext})

    out = {
        "compare_mode": mode,
        "source_db": source_db,
        "target_db": target_db,
        "source_tables": len(s["tables"]),
        "target_tables": len(t["tables"]),
        "missing_tables": missing,
        "extra_tables": extra,
        "missing_table_details": [_table_detail_item(name, s["tables"][name]) for name in missing],
        "extra_table_details": [_table_detail_item(name, t["tables"][name]) for name in extra],
        "matched_tables": common,
        "matched_table_details": [],
        "similar_tables": similar_tables,
        "column_differences": [],
        "data_differences": [],
        "warnings": s["warnings"] + t["warnings"],
    }

    for s_name, t_name in pairs:
        display_name = s_name if s_name == t_name else f"{s_name} ↔ {t_name}"
        sc = s["tables"][s_name]["columns"]
        tc = t["tables"][t_name]["columns"]

        if is_cross:
            sm = {c["name"].lower(): c for c in sc}
            tm = {c["name"].lower(): c for c in tc}
            missing_cols = sorted(sm[k]["name"] for k in (set(sm) - set(tm)))
            extra_cols = sorted(tm[k]["name"] for k in (set(tm) - set(sm)))
        else:
            sm = {c["name"]: c for c in sc}
            tm = {c["name"]: c for c in tc}
            missing_cols = sorted(set(sm) - set(tm))
            extra_cols = sorted(set(tm) - set(sm))

        mism = []
        common_col_keys = sorted(set(sm) & set(tm))
        for ck in common_col_keys:
            a, b = sm[ck], tm[ck]
            if is_cross:
                if canonical_type(a["type"]) != canonical_type(b["type"]) or a["nullable"] != b["nullable"]:
                    mism.append({"column": a["name"], "source": a, "target": b})
            else:
                if norm(a["type"]) != norm(b["type"]) or a["nullable"] != b["nullable"] or a["default"] != b["default"]:
                    mism.append({"column": a["name"], "source": a, "target": b})

        pk_s = s["tables"][s_name].get("primary_key", [])
        pk_t = t["tables"][t_name].get("primary_key", [])
        pk_cmp_s = [x.lower() for x in pk_s] if is_cross else pk_s
        pk_cmp_t = [x.lower() for x in pk_t] if is_cross else pk_t
        pk_diff = {"source": pk_s, "target": pk_t} if pk_cmp_s != pk_cmp_t else None

        exact_type_matched = len(common_col_keys) - len(mism)
        if not missing_cols and not extra_cols and not mism and not pk_diff:
            tbl_status = "Exact Match"
        elif not missing_cols and not extra_cols:
            tbl_status = "Type / Def Mismatch"
        else:
            tbl_status = "Columns Differ"

        out["matched_table_details"].append({
            "table": display_name,
            "source_columns": len(sc),
            "target_columns": len(tc),
            "matched_columns": len(common_col_keys),
            "types_matched": exact_type_matched,
            "type_mismatches": len(mism),
            "missing_columns": len(missing_cols),
            "extra_columns": len(extra_cols),
            "all_types_matched": len(mism) == 0,
            "status": tbl_status,
        })

        if missing_cols or extra_cols or mism or pk_diff:
            out["column_differences"].append({
                "table": display_name,
                "missing": missing_cols,
                "extra": extra_cols,
                "type_differences": mism,
                "pk_difference": pk_diff,
            })

        sr = s["rows"].get(s_name, [])
        tr = t["rows"].get(t_name, [])
        if sr or tr:
            def canonical(rows, col_order):
                vals = []
                for r in rows:
                    names = r.get("columns") or col_order
                    if is_cross:
                        names = [n.lower() for n in names]
                    if len(names) == len(r["values"]):
                        vals.append(json.dumps(dict(zip(names, r["values"])), sort_keys=True, ensure_ascii=False))
                    else:
                        vals.append(json.dumps(r["values"], ensure_ascii=False))
                return vals

            sd = canonical(sr, [c["name"] for c in sc])
            td = canonical(tr, [c["name"] for c in tc])
            a = Counter(sd)
            b = Counter(td)
            miss_rows = [{"row": json.loads(k), "count": n - b[k]} for k, n in a.items() if n > b[k]]
            extra_rows = [{"row": json.loads(k), "count": n - a[k]} for k, n in b.items() if n > a[k]]
            if miss_rows or extra_rows:
                out["data_differences"].append({
                    "table": display_name,
                    "source_rows_parsed": len(sd),
                    "target_rows_parsed": len(td),
                    "missing_in_target": miss_rows,
                    "extra_in_target": extra_rows,
                })

    return out
