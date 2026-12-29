from datetime import datetime, timezone
import unittest
from unittest.mock import Mock, patch

import requests

from api.macro_data import BeaNextYear, CALENDARS, metrics_from, parse_bea_calendar
from api.macro_refresh import collect_snapshot

NOW = datetime(2026, 12, 29, 11, 15, tzinfo=timezone.utc).timestamp()
EMPTY_YEAR = '<p>See the <a href="/news/schedule/next-year">2027 schedule</a> for upcoming releases.</p>'
NEXT_YEAR = """<table><thead><tr><th scope="col">Year 2027</th><th>Release</th></tr></thead>
<tr><td><div class="release-date">January 28</div><small>8:30 AM</small></td>
<td class="release-title">GDP (Advance Estimate), 4th Quarter and Year 2026</td></tr>
<tr><td><div class="release-date">January 28</div><small>8:30 AM</small></td>
<td class="release-title">Personal Income and Outlays, December 2026</td></tr>
<tr><td><div class="release-date">April 29</div><small>8:30 AM</small></td>
<td class="release-title">Personal Income and Outlays, March 2027</td></tr></table>"""


class PceTests(unittest.TestCase):
    def test_header_is_not_replaced_by_gdp_reference_year(self):
        with self.assertRaises(BeaNextYear):
            parse_bea_calendar(EMPTY_YEAR, NOW)
        with self.assertRaises(ValueError):
            parse_bea_calendar('<a href="/news/schedule/next-year">Next year</a>', NOW)
        rows = parse_bea_calendar(NEXT_YEAR, NOW)
        self.assertEqual(rows[0]["date"], "2027-01-28")
        self.assertEqual(rows[1]["at"], "2027-01-28T13:30:00+00:00")
        self.assertEqual(rows[1]["referencePeriod"], "December 2026")
        self.assertEqual(rows[2]["at"], "2027-04-29T12:30:00+00:00")

    def test_rollover_consumes_only_existing_retries(self):
        record = {"releases": []}
        state = {"calendar_day": "2026-12-29", "schedule_retries": {"bea": {}}}
        with patch('api.macro_refresh.requests.get', side_effect=[Mock(text=EMPTY_YEAR), Mock(text=NEXT_YEAR)]) as fetch:
            first = collect_snapshot(record, state, NOW, cloud=True)
            self.assertEqual(first["provider_requests"], 1)
            self.assertEqual(first["attempt_issues"]["schedules"], {"bea": "BeaNextYear"})
            self.assertEqual(collect_snapshot(record, state, NOW+1799, cloud=True)["provider_requests"], 0)
            self.assertEqual(collect_snapshot(record, state, NOW+1800, cloud=True)["provider_requests"], 1)
            self.assertEqual([call.args[0] for call in fetch.call_args_list],
                             [CALENDARS["bea"], CALENDARS["bea"]+"/next-year"])
            self.assertEqual(record["calendars"]["bea"]["events"][1]["url"], CALENDARS["bea"]+"/next-year")
            self.assertEqual(record["collection_issues"]["schedule_sources"], [])
            self.assertNotIn("last_checked_at", record)

    def test_official_series_updates_do_not_require_nasdaq_success(self):
        record = {"releases": [], "calendars": {"bea": {"events": parse_bea_calendar(NEXT_YEAR, NOW)[1:2]}}}
        state = {"calendar_day": "2027-01-28", "calendar_pending": ["2027-01-28"]}
        now = datetime(2027, 1, 28, 15, tzinfo=timezone.utc).timestamp()
        with patch('api.macro_refresh.collect_day', side_effect=requests.Timeout('private error text')), \
                patch('api.macro_refresh._fetch_series', return_value={"observations": []}) as series:
            tick = collect_snapshot(record, state, now, cloud=True)
            self.assertEqual({c.args[0] for c in series.call_args_list}, {"PCEPI", "PCEPILFE"})
            self.assertEqual(tick["provider_requests"], 3)
            self.assertEqual(tick["attempt_issues"]["days"], {"2027-01-28": "Timeout"})
            self.assertNotIn("private error text", str(tick))
            self.assertNotIn("last_checked_at", record)
            self.assertEqual(record["releases"], [])

    def test_yoy_and_mom_reuse_existing_indices_without_filling_holes(self):
        def index(symbol, values):
            return {"source_url": "https://fred.stlouisfed.org/series/"+symbol, "frequency": "Monthly",
                    "observations": list(zip(["2025-11-01", "2026-10-01", "2026-11-01"], values))}
        series = {"PCEPI": index("PCEPI", [128.045, 132.773, 132.847]),
                  "PCEPILFE": index("PCEPILFE", [127.363, 131.387, 131.710])}
        rows = metrics_from(series, NOW)["pce"]["readings"]
        self.assertEqual([(r["id"],r["value"]) for r in rows],
                         [("PCEPI", 3.7502), ("PCEPILFE", 3.4131), ("PCEPI_MOM", .0557), ("PCEPILFE_MOM", .2458)])
        del series["PCEPI"]["observations"][1]
        self.assertNotIn("PCEPI_MOM", [r["id"] for r in metrics_from(series, NOW)["pce"]["readings"]])
