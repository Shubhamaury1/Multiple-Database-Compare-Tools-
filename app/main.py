from pathlib import Path
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from app.parsers import SUPPORTED_DBS, parse_exports as parse_sql
from app.services import collect_uploads, compare_schemas as compare, build_csv_export, build_xlsx_export

app = FastAPI(title="DB Compare Studio")
static_dir = Path(__file__).parent / "static"
app.mount("/static", StaticFiles(directory=static_dir), name="static")


@app.get("/", response_class=HTMLResponse)
def home():
    return (static_dir / "index.html").read_text(encoding="utf-8")


@app.post("/api/compare")
async def compare_files(
    source_files: list[UploadFile] = File(...),
    target_files: list[UploadFile] = File(...),
    compare_mode: str = Form("same"),
    source_db: str = Form("mysql"),
    target_db: str = Form("mysql"),
):
    if source_db not in SUPPORTED_DBS or target_db not in SUPPORTED_DBS:
        raise HTTPException(400, "Unsupported database dialect selected.")
    mode = "cross" if compare_mode == "cross" else "same"
    if mode == "same":
        target_db = source_db

    source_items = collect_uploads(source_files)
    target_items = collect_uploads(target_files)

    s = parse_sql(source_items, dialect=source_db)
    t = parse_sql(target_items, dialect=target_db)
    r = compare(s, t, mode=mode, source_db=source_db, target_db=target_db)

    source_names = [n for n, _ in source_items]
    target_names = [n for n, _ in target_items]

    r["source_filename"] = f"{len(source_names)} file(s)" if len(source_names) > 2 else ", ".join(source_names)
    r["target_filename"] = f"{len(target_names)} file(s)" if len(target_names) > 2 else ", ".join(target_names)
    r["source_files_count"] = len(source_names)
    r["target_files_count"] = len(target_names)
    return r


@app.post("/api/export/csv")
async def export_csv(payload: dict):
    out = build_csv_export(payload.get("report", {}))
    return StreamingResponse(
        iter([out.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=db_compare.csv"},
    )


@app.post("/api/export/xlsx")
async def export_xlsx(payload: dict):
    b = build_xlsx_export(payload.get("report", {}))
    return StreamingResponse(
        b,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=db_compare.xlsx"},
    )
