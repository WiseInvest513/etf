import copy
from datetime import datetime, timezone
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import requests
from api.macro_calendar import normalize_day, number, surprise, merge_records, due_days, content_hash, nasdaq_query_day, validate_release_day
from api.macro_data import MacroData, normalize_observations, parse_fred_csv, parse_fed_policy, parse_fed_release_calendar, reading
from scripts.refresh_local_macro import refresh

NOW = datetime(2026, 12, 6, tzinfo=timezone.utc).timestamp()
STAMP = "2026-12-06T00:00:00+00:00"
FOMC_AT = datetime(2026, 12, 9, 19, tzinfo=timezone.utc).timestamp()


def fed_monthly_calendar(month="December", day=9):
    def card(clock, title, release_day):
        return f'''<div class="panel border panel-unstyled col-xs-12">
            <div class="col-xs-2"><p>{clock}</p></div>
            <div class="col-xs-7"><p>{title}</p></div>
            <div class="col-xs-3"><p>{release_day}</p></div>
        </div>'''

    return (f'<h4>{month} 2026</h4><h4 class="col-md-12">FOMC Meetings </h4>'
            + card("2:00 p.m.", "FOMC Minutes", 30)
            + card("2:30 p.m.", '<a href="/live-broadcast.htm">FOMC Press Conference</a>', day)
            + card("2:00 p.m.", "FOMC Meeting", day))


def row(name="Nonfarm Payrolls", **extra):
    return {"country": "United States", "gmt": "08:30", "eventName": name,
            "actual": "-6K", "consensus": "92K", "previous": "144K", **extra}


def payload(rows):
    return {"data": {"asOf": "Sat, Dec 5, 2026", "rows": rows}}


class ReleaseTests(unittest.TestCase):
    def test_only_allowed_us_indicators_and_no_mislabeled_opec(self):
        rows, excluded = normalize_day(payload([row(), row(country="China"), row("OPEC Meeting")]), "2026-12-04", STAMP)
        self.assertEqual(len(rows), 1)
        self.assertEqual(excluded, {"OPEC Meeting": 1})
        self.assertEqual(rows[0]["actual"]["value"], -6)
        self.assertEqual(rows[0]["surprise"], "below")
        self.assertIsNone(rows[0]["referencePeriod"])

    def test_unit_missing_and_exact_comparison(self):
        self.assertEqual(number("1,730K")["value"], 1730)
        self.assertEqual(surprise(number("0%"), number("0.0%")), "inline")
        self.assertEqual(surprise(number("0.3%"), number("0.2%")), "above")
        self.assertIsNone(surprise(number("1M"), number("1K")))
        for value in ("&nbsp;", " ", "—", "NaN", "4–5%"):
            self.assertIsNone(number(value))

    def test_unknown_release_time_does_not_claim_forecast_was_saved_before_release(self):
        releases, _ = normalize_day(payload([row(actual=" ", gmt="")]), "2026-12-04", STAMP)
        self.assertEqual(releases[0]["consensus"]["display"], "92K")
        self.assertIsNone(releases[0]["consensus_timing"])
        releases, _ = normalize_day(payload([row(actual=" ", consensus=" ")]), "2026-12-04", STAMP)
        self.assertIsNone(releases[0]["consensus_timing"])

    def test_duplicates_never_guessed_from_order_or_magnitude(self):
        for values in (("0.3%", "3.7%"), ("3.7%", "0.3%")):
            rows, _ = normalize_day(payload([row("CPI", actual=v) for v in values]), "2026-11-10", STAMP)
            self.assertEqual(len(rows), 1)
            self.assertEqual(len(rows[0]["variants"]), 2)
            self.assertIsNone(rows[0]["actual"])
            self.assertIsNone(rows[0]["surprise"])
            self.assertEqual(rows[0]["basis_status"], "ambiguous")

    def test_eastern_time_and_dst_not_assumed_gmt_field(self):
        winter = normalize_day(payload([row()]), "2026-12-04", STAMP)[0][0]
        summer = normalize_day(payload([row()]), "2026-07-02", STAMP)[0][0]
        self.assertEqual(winter["at"], "2026-12-04T13:30:00+00:00")
        self.assertEqual(summer["at"], "2026-07-02T12:30:00+00:00")
        self.assertEqual(nasdaq_query_day("2026-12-31"), "2027-01-01")
        self.assertEqual(winter["provider_as_of"], "Sat, Dec 5, 2026")
        self.assertEqual(winter["date"], "2026-12-04")

    def test_freeze_forecast_and_archive_observed_revision(self):
        before = normalize_day(payload([row(actual=" ")]), "2026-12-04", "2026-12-03T10:00:00+00:00")[0]
        after = normalize_day(payload([row(consensus="100K")]), "2026-12-04", STAMP)[0]
        merged = merge_records(before, after, STAMP)
        self.assertEqual(merged[0]["consensus"]["display"], "92K")
        revised = copy.deepcopy(after)
        revised[0]["actual"] = number("12K")
        revised[0]["fetched_at"] = "2026-12-07T10:00:00+00:00"
        result = merge_records(merged, revised, revised[0]["fetched_at"])[0]
        self.assertEqual(result["consensus"]["display"], "92K")
        self.assertEqual(result["revisions"][-1]["actual"]["display"], "-6K")

    def test_rescheduling_does_not_leave_a_second_obsolete_event(self):
        old = normalize_day(payload([row(actual=" ")]), "2026-12-04", "2026-12-01T10:00:00+00:00")[0]
        retimed = normalize_day(payload([row(actual=" ", gmt="09:30")]), "2026-12-04", "2026-12-02T10:00:00+00:00")[0]
        result = merge_records(old, retimed, "2026-12-02T10:00:00+00:00")
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["id"], old[0]["id"])
        self.assertEqual(result[0]["at"], "2026-12-04T14:30:00+00:00")
        self.assertEqual(result[0]["revisions"][0]["at"], old[0]["at"])

    def test_missing_or_older_fetch_does_not_erase_actual_or_timestamp(self):
        good = normalize_day(payload([row()]), "2026-12-04", STAMP)[0]
        missing = normalize_day(payload([row(actual=" ")]), "2026-12-04", "2026-12-07T00:00:00+00:00")[0]
        result = merge_records(good, missing, STAMP)
        self.assertEqual(result, good)
        earlier = copy.deepcopy(good)
        earlier[0]["fetched_at"] = "2026-12-05T00:00:00+00:00"
        earlier[0]["actual"] = number("200K")
        self.assertEqual(merge_records(good, earlier, STAMP), good)

    def test_only_metadata_change_does_not_change_content_hash(self):
        sample = {"series": {"X": {"observations": [["2026-01-01", 3]], "fetched_at": "before"}}, "releases": []}
        later = copy.deepcopy(sample)
        later["series"]["X"]["fetched_at"] = "after"
        self.assertEqual(content_hash(sample), content_hash(later))

    def test_vendor_adjacent_date_alias_is_rejected_before_merge(self):
        correct = normalize_day(payload([row()]), "2026-12-04", STAMP)[0]
        wrong = normalize_day(payload([row()]), "2026-12-03", STAMP)[0]
        with self.assertRaises(ValueError):
            validate_release_day(wrong, "2026-12-03", {"releases": correct})
        validate_release_day(correct, "2026-12-04", {"releases": correct})

    def test_official_anchor_prevents_unknown_bundle_on_wrong_day(self):
        wrong = normalize_day(payload([row("CPI")]), "2026-12-09", STAMP)[0]
        with self.assertRaises(ValueError):
            validate_release_day(wrong, "2026-12-09", {"calendars": {"bls": {"events": [{"metric": "cpi", "date": "2026-12-10"}]}}})

    def test_policy_effective_date_is_not_an_anchor_for_calendar_release(self):
        releases, _ = normalize_day(payload([row("Fed Interest Rate Decision", actual=" ")]), "2026-12-09", STAMP)
        history = {"events": [{"metric": "fomc", "date": "2026-12-10", "subtype": "policy_change"}]}
        validate_release_day(releases, "2026-12-09", {"calendars": {"fed_policy": history}})
        meeting = {"events": [{"metric": "fomc", "date": "2026-12-08", "endDate": "2026-12-09"}]}
        minutes, _ = normalize_day(payload([row("FOMC Meeting Minutes", actual=" ")]), "2026-12-04", STAMP)
        validate_release_day(minutes, "2026-12-04", {"calendars": {"fed": meeting}})


class SchedulerTests(unittest.TestCase):
    def test_official_fomc_schedule_triggers_when_nasdaq_has_no_events(self):
        schedule = parse_fed_release_calendar(fed_monthly_calendar(), NOW)
        snapshot = {"releases": [], "calendars": {"fed_releases": {"events": schedule}}}
        state = {"calendar_day": "2026-12-09", "checked_days": {"2026-12-09": FOMC_AT - 60}}
        self.assertEqual(due_days(snapshot, state, FOMC_AT + 119), [])
        self.assertEqual(due_days(snapshot, state, FOMC_AT + 121), ["2026-12-09"])
        state["checked_days"]["2026-12-09"] = FOMC_AT + 1801
        self.assertEqual(due_days(snapshot, state, FOMC_AT + 1921), ["2026-12-09"])

    def test_official_minutes_do_not_add_a_collection_window(self):
        schedule = parse_fed_release_calendar(fed_monthly_calendar(), NOW)
        stamp = datetime(2026, 12, 30, 19, 5, tzinfo=timezone.utc).timestamp()
        state = {"calendar_day": "2026-12-30"}
        snapshot = {"releases": [], "calendars": {"fed_releases": {"events": schedule}}}
        self.assertEqual(due_days(snapshot, state, stamp), [])
        snapshot["releases"] = normalize_day(
            payload([row("FOMC Meeting Minutes", actual="", gmt="14:00")]), "2026-12-30", STAMP
        )[0]
        self.assertEqual(due_days(snapshot, state, stamp), ["2026-12-30"])

    def test_idle_does_not_poll_and_release_window_checks_are_bounded(self):
        release = normalize_day(payload([row(actual=" ")]), "2026-12-04", STAMP)[0][0]
        at = datetime.fromisoformat(release["at"]).timestamp()
        state = {"calendar_day": "2026-12-04", "checked_days": {"2026-12-04": at-60}}
        self.assertEqual(due_days({"releases": [release]}, state, at+119), [])
        self.assertEqual(due_days({"releases": [release]}, state, at+121), ["2026-12-04"])
        state["checked_days"]["2026-12-04"] = at+121
        self.assertEqual(due_days({"releases": [release]}, state, at+122), [])
        self.assertEqual(due_days({"releases": [release]}, state, at+601), ["2026-12-04"])

    def test_offline_machine_gets_one_catchup(self):
        release = normalize_day(payload([row(actual=" ")]), "2026-12-04", STAMP)[0][0]
        state = {"calendar_day": "2026-12-05", "checked_days": {}}
        now = datetime(2026, 12, 5, 15, tzinfo=timezone.utc).timestamp()
        self.assertEqual(due_days({"releases": [release]}, state, now), ["2026-12-04"])
        state["checked_days"]["2026-12-04"] = now
        self.assertEqual(due_days({"releases": [release]}, state, now+30), [])

    def test_failure_keeps_snapshot_and_backoff_prevents_request_storm(self):
        with tempfile.TemporaryDirectory() as directory:
            output, state = Path(directory)/"snapshot.json", Path(directory)/"state.json"
            seed = {"schema_version": 2, "series": {}, "calendars": {}, "releases": normalize_day(payload([row()]), "2026-12-04", STAMP)[0], "calendar_days": {}, "updated_at": STAMP}
            output.write_text(json.dumps(seed))
            with patch("scripts.refresh_local_macro.time.time", return_value=NOW), patch("api.macro_refresh.requests.get", side_effect=requests.Timeout()) as fetch:
                refresh(output, state)
                attempts = fetch.call_count
                self.assertEqual(json.loads(output.read_text())["releases"], seed["releases"])
                self.assertEqual(refresh(output, state)["provider_requests"], 0)
                self.assertEqual(fetch.call_count, attempts)


class OfficialSeriesTests(unittest.TestCase):
    def test_fed_monthly_clock_identifies_releases_and_respects_dst(self):
        releases = parse_fed_release_calendar(fed_monthly_calendar(), NOW)
        self.assertEqual({row["subtype"]: row["at"] for row in releases}, {
            "decision": "2026-12-09T19:00:00+00:00",
            "statement": "2026-12-09T19:00:00+00:00",
            "press_conference": "2026-12-09T19:30:00+00:00",
            "minutes": "2026-12-30T19:00:00+00:00",
        })
        self.assertTrue(all(row["confirmation"] == "confirmed" and not row["actual"] for row in releases))
        summer = datetime(2026, 7, 1, 14, tzinfo=timezone.utc).timestamp()
        summer_releases = parse_fed_release_calendar(fed_monthly_calendar("July", 29), summer)
        self.assertEqual(summer_releases[0]["at"], "2026-07-29T18:00:00+00:00")
        with self.assertRaises(ValueError):
            parse_fed_release_calendar(fed_monthly_calendar("July", 29), NOW)

    def test_bundled_fed_clock_joins_newer_snapshot_without_inventing_values(self):
        schedule = parse_fed_release_calendar(fed_monthly_calendar(), NOW)
        seed = {"schema_version": 2, "releases": [], "calendars": {"fed_releases": {"events": schedule}}}
        vendor_rows, _ = normalize_day(
            payload([row("Fed Interest Rate Decision", gmt="13:30", actual="", consensus="3.75%")]),
            "2026-12-09", "2026-12-09T18:45:00+00:00",
        )
        meeting = {"id": "meeting", "metric": "fomc", "date": "2026-12-08", "endDate": "2026-12-09"}
        cloud = {"schema_version": 2, "updated_at": STAMP, "releases": vendor_rows,
                 "calendars": {"fed": {"events": [meeting]}}}
        result = MacroData(read=lambda key: cloud, clock=lambda: NOW, seed=seed).get()
        self.assertEqual(result["snapshot_source"], "cloud")
        self.assertEqual(result["data"]["events"], [meeting])
        self.assertEqual(len(result["data"]["releases"]), 4)
        decision = next(row for row in result["data"]["releases"] if row["name"] == "Fed Interest Rate Decision")
        self.assertEqual(decision["id"], vendor_rows[0]["id"])
        self.assertEqual(decision["at"], "2026-12-09T19:00:00+00:00")
        self.assertEqual(decision["consensus"]["value"], 3.75)
        self.assertEqual(decision["consensus_timing"], "pre_release")
        self.assertEqual(decision["source"], "Nasdaq 经济日历")
        self.assertIsNone(decision["actual"])

    def test_policy_changes_use_official_effective_dates_and_stated_basis_points(self):
        html = '<h4>2026</h4><table><tr><th>Date</th><th>Increase</th><th>Decrease</th><th>Level</th></tr><tr><td>September 17</td><td>25</td><td>0</td><td>3.75-4.00</td></tr></table><h4>2025</h4><table><tr><td>December 11</td><td>0</td><td>25</td><td>3.50-3.75</td></tr></table>'
        events = parse_fed_policy(html, NOW)
        self.assertEqual([r['date'] for r in events], ['2025-12-11', '2026-09-17'])
        self.assertEqual(events[-1]['change_bps'], 25)
        self.assertEqual(events[0]['change_bps'], -25)
        self.assertIsNone(events[-1]['at'])
        for changed in (html.replace('3.75-4.00', '4.00-3.75'), html.replace('September 17', 'December 17'), html.replace('>25<', '>unknown<')):
            with self.assertRaises(ValueError):
                parse_fed_policy(changed, NOW)

    def test_wrong_csv_or_decades_old_table_cannot_pass_as_current(self):
        with self.assertRaises(ValueError):
            parse_fred_csv("UNRATE", "observation_date,PAYEMS\n2026-10-01,4.1\n2026-11-01,4", NOW)
        with self.assertRaises(ValueError):
            normalize_observations("UNRATE", [["1996-01-01", "5"], ["1996-02-01", "5"]], NOW)

    def test_missing_year_ago_base_keeps_honest_period(self):
        source = {"CPIAUCNS": {"observations": [["2025-09-01", 100], ["2026-09-01", 103], ["2026-10-01", 104]], "frequency": "Monthly", "source_url": "https://fred.stlouisfed.org/series/CPIAUCNS"}}
        item = reading(source, "CPIAUCNS", "CPI 同比", "yoy")
        self.assertEqual(item["period"], "2026-09-01")
        self.assertTrue(item["latest_transform_missing"])
        self.assertEqual(item["latest_observation_period"], "2026-10-01")

    def test_get_is_readonly_and_saved_seed_has_current_reference_periods(self):
        with patch("requests.get", side_effect=AssertionError("GET must not fetch providers")):
            result = MacroData(clock=lambda: NOW).get()
        self.assertGreaterEqual(result["release_count"], 100)
        self.assertTrue(all(row["country"] == "US" for row in result["data"]["releases"]))
        self.assertEqual(result["data"]["metrics"]["jobs"]["readings"][0]["period"], "2026-11-01")
        self.assertEqual(result["data"]["metrics"]["claims"]["readings"][0]["value"], 181000)
        policy = result['data']['metrics']['fomc']['readings'][0]
        self.assertEqual(policy['frequency'], 'Policy')
        self.assertEqual(policy['change_bps'], 25)
        self.assertEqual(policy['previous']['period'], '2025-12-11')
        self.assertTrue(all(p['confirmation'] == 'confirmed' for p in policy['history']))


if __name__ == "__main__":
    unittest.main()
