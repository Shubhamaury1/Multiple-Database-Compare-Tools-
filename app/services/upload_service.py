import zipfile
from io import BytesIO
from fastapi import HTTPException

MAX_FILE = 50 * 1024 * 1024
MAX_TOTAL = 200 * 1024 * 1024
ALLOWED_EXTS = (".sql", ".json", ".ndjson")


def collect_uploads(uploads):
    """Read multiple SQL/JSON files and ZIP archives, including nested ZIP folder contents."""
    files = []
    total = 0
    for upload in uploads:
        name = (upload.filename or "").replace("\\", "/")
        if not name or name.endswith("/"):
            continue
        raw = upload.file.read(MAX_FILE + 1)
        if len(raw) > MAX_FILE:
            raise HTTPException(413, f"{name}: file exceeds 50 MB.")
        if name.lower().endswith(".zip"):
            try:
                with zipfile.ZipFile(BytesIO(raw)) as z:
                    for entry in z.infolist():
                        if entry.is_dir() or not entry.filename.lower().endswith(ALLOWED_EXTS):
                            continue
                        if entry.file_size > MAX_FILE:
                            raise HTTPException(413, f"{entry.filename}: extracted file exceeds 50 MB.")
                        total += entry.file_size
                        if total > MAX_TOTAL:
                            raise HTTPException(413, "Combined extracted files exceed 200 MB.")
                        files.append((entry.filename, z.read(entry)))
            except zipfile.BadZipFile:
                raise HTTPException(400, f"{name} is not a valid ZIP archive.")
        elif name.lower().endswith(ALLOWED_EXTS):
            total += len(raw)
            if total > MAX_TOTAL:
                raise HTTPException(413, "Combined uploaded files exceed 200 MB.")
            files.append((name, raw))
        else:
            raise HTTPException(400, f"Unsupported file: {name}. Upload SQL, JSON/NDJSON, or ZIP files.")

    if not files:
        raise HTTPException(400, "No .sql or .json files were found in the selected upload(s).")

    return files
