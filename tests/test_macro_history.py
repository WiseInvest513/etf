"""Rolling detail history, without adding a second fetch or touching storage."""
from datetime import datetime, timezone
from unittest import TestCase
from unittest.mock import Mock, patch

from api.macro_data import MacroData, metrics_from, shifted_month
from api.macro_refresh import _fetch_series


def stamp(day):
    return datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp()


def csv_text(symbol, end, count=60, stride=1, missing=(), changes=None):
    dates = [shifted_month(end, -stride * n) for n in reversed(range(count))]
    values = {day: i + 100 for i, day in enumerate(dates)}
    values.update(changes or {})
    return "observation_date," + symbol + "\n" + "\n".join(
        f"{day},{values[day] if day not in missing else ''}" for day in dates
    )


class MacroHistoryTests(TestCase):
    def test_quarterly_previous_never_skips_an_unreported_quarter(self):
        symbol = "A191RL1Q225SBEA"
        for last, prior, expected in [("2026-07-01", "2026-01-01", None),
                                      ("2026-07-01", "2026-04-01", "2026-04-01"),
                                      ("2027-01-01", "2026-10-01", "2026-10-01")]:
            source = {symbol: {"frequency": "Quarterly", "source_url": "https://fred.stlouisfed.org/series/" + symbol,
                               "observations": [[prior, 2.5], [last, 4.3]]}}
            row = metrics_from(source, stamp("2027-02-01"))["gdp"]["readings"][0]
            self.assertEqual((row["previous"] or {}).get("period"), expected)
            if expected is None:
                self.assertEqual(row["detail_history"][1], {"period": "2026-04-01", "value": None})

    def test_rolling_base_across_january_and_annual_revision(self):
        for today, end, start in [
            ("2026-12-29", "2026-11-01", "2022-06-01"),
            ("2027-01-28", "2026-12-01", "2022-07-01"),
            ("2028-02-29", "2028-01-01", "2023-08-01"),
        ]:
            base = shifted_month(end, -47)
            for revised in (100, 102):
                csv = csv_text("PCEPI", end, changes={base: revised})
                with patch("api.macro_refresh.requests.get", return_value=Mock(text=csv)) as get:
                    item = _fetch_series("PCEPI", {"series": {}}, stamp(today))
                get.assert_called_once()
                self.assertEqual(get.call_args.kwargs["params"], {"id": "PCEPI", "cosd": start})
                self.assertEqual(item["observations"][0], [base, revised])
                self.assertEqual(len(item["observations"]), 48)
                self.assertNotIn("detail_history", item)
                metrics = metrics_from({"PCEPI": item}, stamp(today))
                annual, monthly = metrics["pce"]["readings"]
                for r in (annual, monthly):
                    self.assertEqual(len(r["history"]), 13)
                    self.assertEqual(len(r["detail_history"]), 36)
                    self.assertEqual(r["history"], r["detail_history"][-13:])
                self.assertEqual(annual["detail_history"][0], {
                    "period": shifted_month(end, -35), "value": round((124 / revised - 1) * 100, 4)})
                self.assertEqual(monthly["detail_history"][0]["value"], round((124 / 123 - 1) * 100, 4))

    def test_quarters_and_no_write_or_fetch_on_get(self):
        now = stamp("2027-01-29")
        csv = csv_text("A191RL1Q225SBEA", "2026-10-01", 18, 3, missing={"2025-01-01"})
        with patch("api.macro_refresh.requests.get", return_value=Mock(text=csv)) as get:
            item = _fetch_series("A191RL1Q225SBEA", {"series": {}}, now)
            seed = {"schema_version": 2, "releases": [], "series": {"A191RL1Q225SBEA": item}}
            response = MacroData(seed=seed, clock=lambda: now).get()
            get.assert_called_once()
        self.assertNotIn("detail_history", item)
        r = response["data"]["metrics"]["gdp"]["readings"][0]
        self.assertEqual(len(r["history"]), 13)
        self.assertEqual(len(r["detail_history"]), 16)
        self.assertEqual(r["detail_history"][0]["period"], "2023-01-01")
        self.assertEqual(r["detail_history"][8], {"period": "2025-01-01", "value": None})

    def test_missing_annual_base_is_a_gap_instead_of_a_different_month(self):
        now = stamp("2026-12-29")
        csv = csv_text("PPIFIS", "2026-11-01", missing={"2025-11-01"})
        with patch("api.macro_refresh.requests.get", return_value=Mock(text=csv)) as get:
            item = _fetch_series("PPIFIS", {"series": {}}, now)
            get.assert_called_once()
        monthly, annual = metrics_from({"PPIFIS": item}, now)["ppi"]["readings"]
        self.assertEqual(annual["period"], "2026-10-01")
        self.assertTrue(annual["latest_transform_missing"])
        self.assertEqual(annual["detail_history"][-1], {"period": "2026-11-01", "value": None})
        self.assertEqual(monthly["detail_history"][-12], {"period": "2025-12-01", "value": None})
        self.assertIsNotNone(monthly["detail_history"][-1]["value"])

    def test_short_series_cannot_displace_a_long_snapshot(self):
        with patch("api.macro_refresh.requests.get", return_value=Mock(text=csv_text("PCEPI", "2026-11-01", 35))) as get:
            with self.assertRaisesRegex(ValueError, "Truncated"):
                _fetch_series("PCEPI", {"series": {}}, stamp("2026-12-29"))
            get.assert_called_once()
