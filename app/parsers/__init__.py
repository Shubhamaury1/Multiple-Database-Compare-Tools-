from .sql_parser import parse_sql_files
from .mongo_parser import parse_mongodb_files

SUPPORTED_DBS = {
    "mysql": "MySQL",
    "postgres": "PostgreSQL",
    "oracle": "Oracle",
    "tsql": "SQL Server",
    "sqlite": "SQLite",
    "mongodb": "MongoDB (JSON)",
}


def parse_exports(files_input, dialect: str = "mysql"):
    """Dispatch uploaded SQL or MongoDB files to the appropriate parser."""
    if dialect == "mongodb":
        return parse_mongodb_files(files_input)
    if dialect not in SUPPORTED_DBS:
        dialect = "mysql"
    return parse_sql_files(files_input, dialect=dialect)
