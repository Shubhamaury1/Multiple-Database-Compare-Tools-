import csv
import json
from io import BytesIO, StringIO
from openpyxl import Workbook


def build_csv_export(r: dict) -> StringIO:
    out = StringIO()
    w = csv.writer(out)
    w.writerow(["Category", "Table", "Detail"])
    for x in r.get("matched_tables", []):
        w.writerow(["Matched table", x, "Exists in both schemas"])
    for x in r.get("missing_tables", []):
        w.writerow(["Missing table", x, "Exists in source only"])
    for x in r.get("extra_tables", []):
        w.writerow(["Extra table", x, "Exists in target only"])
    for s in r.get("similar_tables", []):
        w.writerow(["Renamed / Similar table", f"{s['source']} <-> {s['target']}", "Name naming convention mismatch"])
    for d in r.get("column_differences", []):
        for x in d.get("missing", []):
            w.writerow(["Missing column", d["table"], f"Column '{x}' missing in target"])
        for x in d.get("extra", []):
            w.writerow(["Extra column", d["table"], f"Column '{x}' extra in target"])
        for x in d.get("type_differences", []):
            w.writerow(["Definition difference", d["table"], json.dumps(x)])
        if d.get("pk_difference"):
            w.writerow(["Primary Key difference", d["table"], json.dumps(d["pk_difference"])])
    for d in r.get("data_differences", []):
        w.writerow(["Data differences", d["table"], json.dumps(d, ensure_ascii=False)])
    out.seek(0)
    return out


def build_xlsx_export(r: dict) -> BytesIO:
    wb = Workbook()
    ws = wb.active
    ws.title = "Summary"
    ws.append(["DB Compare Studio Report"])
    ws.append(["Mode", f"{r.get('compare_mode', 'same')} ({r.get('source_db', 'mysql')} -> {r.get('target_db', 'mysql')})"])
    ws.append(["Source", r.get("source_filename")])
    ws.append(["Target", r.get("target_filename")])
    ws.append(["Source table count", r.get("source_tables")])
    ws.append(["Target table count", r.get("target_tables")])
    ws.append(["Matched tables count", len(r.get("matched_tables", []))])
    ws.append(["Missing tables count", len(r.get("missing_tables", []))])
    ws.append(["Extra tables count", len(r.get("extra_tables", []))])
    ws.append([])

    ws.append(["Matched Tables (in both)"])
    for x in r.get("matched_tables", []):
        ws.append([x])
    ws.append([])

    ws.append(["Missing Tables (in source only)"])
    for x in r.get("missing_tables", []):
        ws.append([x])
    ws.append([])

    ws.append(["Extra Tables (in target only)"])
    for x in r.get("extra_tables", []):
        ws.append([x])
    ws.append([])

    if r.get("similar_tables"):
        ws.append(["Renamed / Naming Convention Variants"])
        for s in r.get("similar_tables", []):
            ws.append([f"Source: {s['source']} <---> Target: {s['target']}"])
        ws.append([])

    c = wb.create_sheet("Column Differences")
    c.append(["Table", "Category", "Column", "Source", "Target"])
    for d in r.get("column_differences", []):
        for x in d.get("missing", []):
            c.append([d["table"], "Missing in target", x, "", ""])
        for x in d.get("extra", []):
            c.append([d["table"], "Extra in target", x, "", ""])
        for x in d.get("type_differences", []):
            c.append([d["table"], "Definition mismatch", x["column"], str(x["source"]), str(x["target"])])
        if d.get("pk_difference"):
            c.append([d["table"], "Primary Key mismatch", "PRIMARY KEY", str(d["pk_difference"]["source"]), str(d["pk_difference"]["target"])])

    dws = wb.create_sheet("Data Differences")
    dws.append(["Table", "Details"])
    for x in r.get("data_differences", []):
        dws.append([x["table"], json.dumps(x, ensure_ascii=False)])

    w = wb.create_sheet("Warnings")
    w.append(["Warning"])
    for x in r.get("warnings", []):
        w.append([x])

    b = BytesIO()
    wb.save(b)
    b.seek(0)
    return b
