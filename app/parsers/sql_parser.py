import re
import sqlglot
from sqlglot import expressions as exp


def preprocess_sql(text: str, dialect: str) -> str:
    """Normalize dialect-specific batch/script delimiters before SQLGlot parsing."""
    if dialect == "tsql":
        text = re.sub(r"(?im)^\s*GO\s*;?\s*$", ";", text)
    elif dialect == "oracle":
        text = re.sub(r"(?m)^\s*/\s*$", ";", text)
        text = re.sub(r"(?im)^\s*SET\s+DEFINE\s+OFF\s*;?\s*$", "", text)
    return text


def extract_pg_copy_rows(text: str, result: dict) -> str:
    """Extract PostgreSQL `COPY table (cols) FROM stdin;` data blocks and strip them from SQL."""
    pattern = re.compile(
        r"COPY\s+(?:(?:\"?\w+\"?)\.)?\"?(\w+)\"?\s*(?:\(([^)]+)\))?\s+FROM\s+stdin;\r?\n(.*?)\r?\n\\\.",
        re.IGNORECASE | re.DOTALL,
    )

    def _repl(match):
        table_name = match.group(1)
        cols_raw = match.group(2)
        body = match.group(3)
        cols = [c.strip().strip('"') for c in cols_raw.split(",")] if cols_raw else []
        for line in body.splitlines():
            if not line or line == r"\.":
                continue
            vals = ["NULL" if v == r"\N" else f"'{v}'" for v in line.split("\t")]
            result["rows"].setdefault(table_name, []).append({"columns": cols, "values": vals})
        return ""

    return pattern.sub(_repl, text)


def parse_sql_files(files_input, dialect: str = "mysql"):
    """Parse SQL files with SQLGlot and extract tables, columns, primary keys, and rows."""
    if isinstance(files_input, (bytes, bytearray)):
        files = [("combined.sql", bytes(files_input))]
    else:
        files = files_input

    result = {"tables": {}, "rows": {}, "warnings": []}

    for filename, raw in files:
        if filename.lower().endswith((".json", ".ndjson")):
            result["warnings"].append(f"[{filename}] JSON file skipped for SQL dialect '{dialect}'.")
            continue

        text = raw.decode("utf-8-sig", errors="replace")
        if dialect == "postgres":
            text = extract_pg_copy_rows(text, result)
        text = preprocess_sql(text, dialect)

        try:
            statements = sqlglot.parse(text, read=dialect, error_level="IGNORE")
        except Exception as ex:
            result["warnings"].append(f"[{filename}] Parser error: {str(ex)[:200]}")
            continue

        for stmt in statements:
            if stmt is None:
                continue
            try:
                if isinstance(stmt, exp.Create) and getattr(stmt, "kind", "").upper() == "TABLE":
                    schema = stmt.this if isinstance(stmt.this, exp.Schema) else None
                    tbl = schema.this if schema else stmt.find(exp.Table)
                    name = (tbl.name if tbl else getattr(stmt.this, "name", "")) or ""

                    if not name:
                        stmt_sql = stmt.sql(dialect=dialect)
                        m = re.search(
                            r"CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[`\"\[]?\w+[`\"\]]?\.)?[`\"\[]?(\w+)[`\"\]]?",
                            stmt_sql,
                            re.I,
                        )
                        if m:
                            name = m.group(1)

                    if not name:
                        continue

                    cols = []
                    pk = []
                    exprs = schema.expressions if schema else (getattr(stmt.this, "expressions", []) or [])

                    for item in exprs:
                        if isinstance(item, exp.ColumnDef):
                            typ = item.args.get("kind")
                            type_text = typ.sql(dialect=dialect) if typ else "UNKNOWN"
                            nullable = "YES"
                            default = None
                            for con in item.args.get("constraints") or []:
                                kind = con.args.get("kind")
                                if isinstance(kind, exp.NotNullColumnConstraint):
                                    nullable = "NO"
                                if isinstance(kind, exp.DefaultColumnConstraint):
                                    default = kind.this.sql(dialect=dialect) if kind.this else None
                                if isinstance(kind, exp.PrimaryKeyColumnConstraint):
                                    pk.append(item.name)
                            cols.append({"name": item.name, "type": type_text, "nullable": nullable, "default": default})
                        elif isinstance(item, exp.PrimaryKey):
                            pk.extend([x.name for x in item.expressions if hasattr(x, "name")])
                        elif isinstance(item, exp.Constraint):
                            for sub in item.expressions or []:
                                if isinstance(sub, exp.PrimaryKey):
                                    pk.extend([x.name for x in sub.expressions if hasattr(x, "name")])

                    result["tables"][name] = {"columns": cols, "primary_key": pk}
                    result["rows"].setdefault(name, [])

                elif isinstance(stmt, exp.Alter):
                    tbl = stmt.this if isinstance(stmt.this, exp.Table) else stmt.find(exp.Table)
                    tname = tbl.name if tbl else ""
                    if tname and tname in result["tables"]:
                        for pk_node in stmt.find_all(exp.PrimaryKey):
                            pk_cols = [x.name for x in pk_node.expressions if hasattr(x, "name")]
                            if pk_cols:
                                result["tables"][tname]["primary_key"] = pk_cols

                elif isinstance(stmt, exp.Insert):
                    target = stmt.this
                    tbl = stmt.find(exp.Table)
                    name = (tbl.name if tbl else getattr(target, "name", "")) or ""
                    if not name:
                        continue
                    cols = [getattr(c, "name", str(c)) for c in (stmt.args.get("columns") or [])]
                    vals = stmt.args.get("expression")
                    if isinstance(vals, exp.Values):
                        for tup in vals.expressions:
                            if isinstance(tup, exp.Tuple):
                                result["rows"].setdefault(name, []).append({
                                    "columns": cols,
                                    "values": [v.sql(dialect=dialect) for v in tup.expressions],
                                })
            except Exception as ex:
                result["warnings"].append(f"[{filename}] Skipped statement: {str(ex)[:160]}")

    return result
