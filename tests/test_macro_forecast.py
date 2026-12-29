import unittest
from copy import deepcopy
from datetime import datetime
from unittest.mock import Mock, patch

from api.macro_calendar import merge_records, normalize_day, pre_release_history, public_release
from api.macro_refresh import collect_day


def payload(consensus, actual="", name="Nonfarm Payrolls"):
    return {"data": {"rows": [{"eventName": name, "gmt": "08:30", "country": "United States",
                               "actual": actual, "consensus": consensus, "previous": "69K"}]}}


def record(stamp, consensus="88K", actual="", name="Nonfarm Payrolls"):
    return normalize_day(payload(consensus, actual, name), "2026-12-04", stamp)[0][0]


class ForecastArchiveTests(unittest.TestCase):
    def test_forecasts_append_only_on_change_and_freeze_after_publication(self):
        rows = []
        for stamp, expected, actual in [
            ("2026-12-02T09:25:00+00:00", "88K", ""),
            ("2026-12-02T13:45:00+00:00", "88K", ""),
            ("2026-12-03T09:25:00+00:00", "91K", ""),
            ("2026-12-04T13:31:00+00:00", "100K", "89K"),
            ("2026-12-06T13:31:00+00:00", "107K", "90K"),
        ]:
            rows = merge_records(rows, [record(stamp, expected, actual)], stamp)
        self.assertEqual([o["consensus"]["value"] for o in rows[0]["pre_release_history"]], [88, 91])
        public = public_release(rows[0])
        self.assertEqual(public["consensus"]["value"], 91)
        self.assertEqual(public["consensus_recorded_at"], "2026-12-03T09:25:00+00:00")
        self.assertEqual(public["actual"]["value"], 90)
        self.assertEqual(public["surprise"], "below")
        self.assertEqual(len(public["pre_release_history"]), 2)

    def test_unverified_ambiguous_and_late_rows_are_not_archived(self):
        early = record("2026-12-01T10:20:00+00:00")
        for row in [record("2026-12-04T13:30:00+00:00"), record("2026-12-05T10:00:00+00:00", actual="90K"),
                    record("2026-12-02T10:15:00+00:00", name="Core PCE Price Index"),
                    {**early, "actual": early["consensus"]}, {**early, "at": None},
                    {**early, "fetched_at": "2026-12-03T10:11:00"}]:
            self.assertEqual(pre_release_history(row), [])
        before = deepcopy(early)
        self.assertEqual(public_release(early)["consensus_recorded_at"], early["fetched_at"])
        self.assertEqual(before, early)

    def test_request_start_does_not_backdate_a_post_release_response(self):
        start = datetime.fromisoformat("2026-12-04T13:29:58+00:00").timestamp()
        response = Mock(content=b"{}")
        response.json.return_value = payload("92K")
        with patch("api.macro_refresh.requests.get", return_value=response), patch("api.macro_refresh.time.time", return_value=start+4):
            rows, _ = collect_day("2026-12-04", start)
        self.assertEqual(rows[0]["consensus_timing"], "post_release")
        self.assertEqual(pre_release_history(rows[0]), [])
