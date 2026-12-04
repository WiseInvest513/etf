import json
from datetime import date
from pathlib import Path
import tempfile
import unittest

from api.product_metadata import ProductMetadata


class ProductMetadataTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "products.json"
        self.write({"scale": 47.15, "scale_as_of": "2026-09-30"})
        self.metadata = ProductMetadata(self.path, today=lambda: date(2026, 11, 25))

    def write(self, snapshot):
        self.path.write_text(json.dumps({"products": [{"code": "006555", "static_snapshot": snapshot}]}))

    def test_new_report_replaces_cached_scale_but_keeps_daily_fields_and_input(self):
        row = {"code": "006555", "scale": 49.69, "scale_as_of": "2026-06-30",
               "rolling_1y": 22.15, "rolling_1y_as_of": "2026-11-23", "nav": 2.8922,
               "subscription_status": "suspended", "subscription_as_of": "2026-11-25"}
        result = self.metadata.enrich([row])[0]
        self.assertEqual((result["scale"], result["scale_as_of"]), (47.15, "2026-09-30"))
        self.assertEqual({k: v for k, v in result.items() if not k.startswith("scale")},
                         {k: v for k, v in row.items() if not k.startswith("scale")})
        self.assertEqual(row["scale"], 49.69)

    def test_catalog_cannot_regress_a_newer_runtime_disclosure(self):
        row = {"code": "006555", "scale": 50, "scale_as_of": "2026-10-31"}
        self.assertEqual(self.metadata.enrich([row]), [row])

    def test_each_field_keeps_its_own_original_date(self):
        self.write({"scale": 47.15, "scale_as_of": "2026-09-30",
                    "track_error": 1.2, "track_error_as_of": "2026-11-23",
                    "annual_return_2025": 22.49, "annual_return_2025_as_of": "2025-12-31"})
        row = {"code": "006555", "track_error": 1.1, "track_error_as_of": "2026-11-24"}
        result = self.metadata.enrich([row])[0]
        self.assertEqual(result["scale_as_of"], "2026-09-30")
        self.assertEqual((result["track_error"], result["track_error_as_of"]), (1.1, "2026-11-24"))
        self.assertEqual(result["annual_return_2025_as_of"], "2025-12-31")

    def test_future_missing_and_invalid_values_do_not_replace_good_values(self):
        row = {"code": "006555", "scale": 50, "scale_as_of": "2026-06-30"}
        for snapshot in [{"scale": 47.15}, {"scale": -2, "scale_as_of": "2026-09-30"},
                         {"scale": 47.15, "scale_as_of": "2027-01-01"},
                         {"scale": True, "scale_as_of": "2026-09-30"}]:
            self.write(snapshot)
            self.assertEqual(self.metadata.enrich([row]), [row])

    def test_refresh_is_seen_without_restarting_or_flushing_quote_cache(self):
        row = {"code": "006555"}
        self.assertEqual(self.metadata.enrich([row])[0]["scale"], 47.15)
        self.write({"scale": 51.234, "scale_as_of": "2026-10-31"})
        self.assertEqual(self.metadata.enrich([row])[0]["scale"], 51.234)
        self.path.write_text("incomplete JSON")
        self.assertEqual(self.metadata.enrich([row])[0]["scale"], 51.234)

    def test_unknown_products_remain_unchanged(self):
        row = {"code": "999999", "nav": 1.0}
        self.assertEqual(self.metadata.enrich([row]), [row])
