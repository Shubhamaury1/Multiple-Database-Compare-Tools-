# DB Compare Studio

A fast, local-first web application to compare database exports (`.sql`, `.json`, `.ndjson`, `.zip`, or entire folders) **without connecting to live databases**.

Supports **MySQL, PostgreSQL, Oracle, SQL Server, SQLite, and MongoDB**, with both **Same-Database** and **Cross-Database** comparison modes plus a built-in **JSON Formatter & Validator**.

---

## Features

- **Multi-Database Support**:
  - **SQL**: MySQL, PostgreSQL (including `COPY ... FROM stdin;`), Oracle, SQL Server (`GO` batches), SQLite
  - **NoSQL**: MongoDB (`.json` and `.ndjson` exports)
- **Same vs. Cross-Database Mode**:
  - **Same Database**: Strict table, column, type, nullability, default, and primary-key comparison.
  - **Cross-Database**: Case-insensitive identifier matching + canonical type mapping (e.g., MySQL `TINYINT(1)` ↔ Postgres `BOOLEAN`, Oracle `VARCHAR2` ↔ SQL Server `NVARCHAR`).
- **Detailed Schema & Data Insights**:
  - **Matched Tables**: Shows source/target column counts, matched columns, whether types match, and overall status.
  - **Missing & Extra Tables**: Displays column count and every column name with its data type.
  - **Naming Variants**: Automatically highlights underscore/case variants (e.g., `budgetheads` ↔ `budget_heads`).
  - **Readable Data Differences**: Row-by-row comparison cards with clean `column: value` chips.
- **JSON Formatter & Validator**: Built-in sidebar tool to beautify, minify, validate, and syntax-highlight JSON.
- **Exports**: One-click **Excel (`.xlsx`)** and **CSV (`.csv`)** report downloads.

---

## Quick Start (Run Locally via CMD)

### Fresh Setup (Clone, Install & Run)
1. **Clone the repository and open the folder:**
   ```bat
   git clone https://github.com/Shubhamaury1/Multiple-Database-Compare-Tools-.git
   cd Multiple-Database-Compare-Tools-
   ```
2. **Create virtual environment & install packages:**
   ```bat
   python -m venv .venv
   .venv\Scripts\pip install -r requirements.txt
   ```
3. **Start the application:**
   ```bat
   .venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8765 --reload
   ```
   *(Or simply double-click **`run_windows.bat`** — it automates steps 2 and 3.)*

### Already Installed? (1-Line Start)
```bat
.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8765 --reload
```

### Linux / macOS
```bash
./run_linux_mac.sh
```

Then open your browser at:
```text
http://127.0.0.1:8765
```

> Use `samples/source.sql` and `samples/target.sql` for a quick test.

---

## How It Works (Architecture)

```text
app/
├── main.py                      # FastAPI app & HTTP endpoints (/api/compare, /api/export/*)
├── parsers/
│   ├── __init__.py              # Dialect dispatcher (parse_exports)
│   ├── sql_parser.py            # SQLGlot multi-dialect parser (MySQL, Postgres, Oracle, T-SQL, SQLite)
│   └── mongo_parser.py          # MongoDB JSON/NDJSON schema inferrer & row extractor
├── services/
│   ├── upload_service.py        # Reads .sql, .json, .ndjson, and nested .zip uploads in memory (50 MB/file)
│   ├── compare_service.py       # Same-DB & Cross-DB comparison engine + canonical_type()
│   └── export_service.py        # Generates Excel (.xlsx) and CSV reports
└── static/
    ├── index.html               # UI layout (Fixed sidebar + Compare & JSON Formatter views)
    ├── style.css                # Responsive styling
    └── js/
        ├── main.js              # App entry point, sidebar tabs, upload & mode state
        ├── compare_view.js      # Renders comparison summary, tables, and data diff cards
        ├── json_formatter.js    # Live JSON formatter & syntax highlighter
        └── ui_helpers.js        # HTML escaping & table helpers
```

1. **Upload**: Files/folders/ZIPs are read into memory (never saved to disk or executed).
2. **Parse**: Each file is parsed independently into a unified schema/row model (`tables`, `columns`, `primary_key`, `rows`).
3. **Compare**: Runs Same-DB (strict) or Cross-DB (canonical type + case-insensitive) comparison and returns JSON to the browser.

---

## Web Application Functionality Guide

### 1. Compare Databases (Sidebar Tab)
1. **Select Comparison Mode**:
   - **Same Database**: Compares two exports from the same engine with strict type, nullability, default value, and case-sensitive checks.
   - **Cross-Database**: Unlocks independent Source and Target database selectors, matches table/column names case-insensitively, and maps equivalent types across engines (e.g., `TINYINT(1)` ↔ `BOOLEAN`, `VARCHAR2` ↔ `NVARCHAR`).
2. **Choose Source & Target Exports**: Upload individual `.sql` / `.json` / `.ndjson` files, `.zip` archives, or entire folders.
3. **Review Comparison Results**:
   - **Summary Cards**: Source tables, Target tables, Matched tables, Missing in target, Extra in target.
   - **Renamed / Naming Convention Variants**: Flags tables that differ only by underscores or casing (e.g., `budgetheads` ↔ `budget_heads`).
   - **Matched Tables**: Shows Source/Target column counts, matched column count, **Types Matched?** (`Yes` / `No`), and overall status (`Exact Match`, `Type / Def Mismatch`, `Columns Differ`).
   - **Missing & Extra Tables**: Lists each missing or extra table with its **Column Count** and every **Column Name & Data Type**.
   - **Column / Field & Definition Differences**: Highlights missing/extra columns, type/nullability/default mismatches, and Primary Key differences.
   - **Data Differences (Row-by-Row)**: Displays readable cards with `Only in Source` / `Only in Target` badges and `column: value` chips.
4. **Export Reports**: Click **Export Excel** (`.xlsx` with `Summary`, `Column Differences`, `Data Differences`, `Warnings` sheets) or **Export CSV** (`.csv`).

### 2. JSON Formatter & Validator (Sidebar Tab)
- **Live Formatting & Validation**: Paste or type raw JSON to automatically validate and format it with syntax highlighting.
- **Controls**: **Format / Beautify** (`2 spaces`, `4 spaces`, or `Tab`), **Minify**, **Load Sample**, **Copy Output**, and **Clear**.

### 3. API Endpoints
- `GET /` — Serves the web dashboard.
- `POST /api/compare` — Accepts `source_files`, `target_files`, `compare_mode` (`same` | `cross`), `source_db`, and `target_db`; returns the comparison JSON report.
- `POST /api/export/csv` — Accepts `{ "report": ... }` and returns a downloadable `.csv` file.
- `POST /api/export/xlsx` — Accepts `{ "report": ... }` and returns a multi-sheet `.xlsx` workbook.

### 4. Safety & Limits
- **In-Memory Only**: Uploaded files are never written to disk or executed against any database.
- **Upload Limits**: Max **50 MB** per individual file and **200 MB** combined extracted size per upload.

---

## Push to GitHub

Run these commands inside the `DBCompareStudio` folder:

```bat
git add .
git commit -m "Initial commit: DB Compare Studio"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git push -u origin main
```

---

## Deploy Online (Fast & Easy)

**Recommended Platform: [Render](https://render.com) or [Railway](https://railway.app)**
*(Avoid serverless platforms like Vercel for this app because Vercel has a 4.5 MB request body limit and short timeouts, whereas this app handles multi-file `.sql`/`.zip` uploads up to 50 MB).*

### Deploy on Render (Free Tier, 1-Click via `render.yaml`)
1. Push this repo to GitHub.
2. Go to [render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service**).
3. Connect your GitHub repository — Render automatically detects `render.yaml` and runs:
   - **Build**: `pip install -r requirements.txt`
   - **Start**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Your app will be live on a `https://*.onrender.com` URL in ~2 minutes.

### Deploy on Railway
1. Push this repo to GitHub.
2. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**.
3. Railway automatically detects Python + `Procfile` (`web: uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
