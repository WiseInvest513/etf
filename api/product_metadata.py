"""Project dated catalog metadata onto cached quotes without rewriting either cache."""
from datetime import date, datetime, timedelta, timezone
import json
import math
from pathlib import Path
import threading

CHINA = timezone(timedelta(hours=8))
GROUPS = (
    ("scale", "scale_as_of", 0, 100_000, False),
    ("track_error", "track_error_as_of", 0, 100, True),
    ("annual_return_2025", "annual_return_2025_as_of", -100, 1_000, True),
)


class ProductMetadata:
    def __init__(self, path, today=None):
        self.path = Path(path)
        self.today = today or (lambda: datetime.now(CHINA).date())
        self._stamp = None
        self._products = {}
        self._lock = threading.Lock()

    def _load(self):
        with self._lock:
            try:
                stat = self.path.stat()
                stamp = (stat.st_ino, stat.st_mtime_ns, stat.st_size)
                if stamp == self._stamp:
                    return self._products
                payload = json.loads(self.path.read_text(encoding="utf-8"))
                products = payload["products"]
                if not isinstance(products, list) or not products:
                    raise ValueError("empty product catalog")
                projected = {}
                for product in products:
                    snapshot = product.get("static_snapshot")
                    if isinstance(snapshot, dict):
                        projected[str(product["code"])] = dict(snapshot)
                if not projected:
                    raise ValueError("catalog has no metadata")
                self._products, self._stamp = projected, stamp
            except (OSError, ValueError, KeyError, TypeError):
                # An interrupted/invalid catalog refresh must not remove the
                # previous dated metadata or invalidate cached market data.
                pass
            return self._products

    def _date(self, value):
        try:
            parsed = date.fromisoformat(value) if isinstance(value, str) else None
            return parsed if parsed and parsed <= self.today() else None
        except ValueError:
            return None

    def enrich(self, rows):
        if not isinstance(rows, list):
            return rows
        products = self._load()
        result = []
        for row in rows:
            if not isinstance(row, dict):
                result.append(row)
                continue
            snapshot = products.get(str(row.get("code")))
            output = dict(row)
            if snapshot:
                for field, date_field, minimum, maximum, inclusive in GROUPS:
                    value = snapshot.get(field)
                    new_date, old_date = self._date(snapshot.get(date_field)), self._date(row.get(date_field))
                    valid = (not isinstance(value, bool) and isinstance(value, (int, float))
                             and math.isfinite(value) and value <= maximum
                             and (value >= minimum if inclusive else value > minimum))
                    if valid and new_date and (not old_date or new_date >= old_date):
                        output[field], output[date_field] = value, new_date.isoformat()
                        if field == "annual_return_2025":
                            output["ytd_return"] = value  # Historical v1 alias.
            result.append(output)
        return result
