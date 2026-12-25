from datetime import date, timedelta
import unittest
from forecast_contract import first_target_week
from forecast_contract import matches_trade_context, validate_batch_result, weekly_series


class FirstTargetWeekTests(unittest.TestCase):
    def test_stale_history_starts_at_current_utc_week(self):
        self.assertEqual(first_target_week(date(2026, 8, 3), date(2026, 11, 5)), date(2026, 11, 9))

    def test_recent_history_starts_the_following_week(self):
        self.assertEqual(first_target_week(date(2026, 10, 26), date(2026, 11, 5)), date(2026, 11, 9))

    def test_current_observed_week_starts_forecast_next_week(self):
        self.assertEqual(first_target_week(date(2026, 11, 2), date(2026, 11, 5)), date(2026, 11, 9))

    def test_trade_matching_uses_specific_niche_terms_not_generic_suffixes(self):
        self.assertTrue(matches_trade_context('Roofing Leads - Calgary', 'Roofing Contractor'))
        self.assertFalse(matches_trade_context('Plumbing Leads - Calgary', 'Roofing Contractor'))

    def test_empty_database_target_fails_instead_of_reporting_success(self):
        with self.assertRaisesRegex(RuntimeError, 'HAL_FORECAST_DATABASE_URL'):
            validate_batch_result(0, 0)

    def test_no_eligible_history_fails_instead_of_reporting_success(self):
        with self.assertRaisesRegex(RuntimeError, 'Google Ads history'):
            validate_batch_result(23, 0)

    def test_real_forecast_points_allow_success(self):
        validate_batch_result(23, 12)

    def test_non_monday_input_is_normalized_to_its_week(self):
        self.assertEqual(first_target_week(date(2026, 10, 28), date(2026, 11, 5)), date(2026, 11, 9))


class WeeklySeriesTests(unittest.TestCase):
    def build_rows(self, weeks=8):
        start = date(2026, 1, 5)  # Monday
        return [
            {"date": start + timedelta(days=week * 7 + day), "conversions": 1 + week}
            for week in range(weeks)
            for day in range(5)
        ]

    def test_accepts_eight_complete_consecutive_weeks(self):
        result = weekly_series(self.build_rows())
        self.assertEqual(len(result), 8)
        self.assertEqual(result[0][1], 5.0)
        self.assertEqual(result[-1][1], 40.0)

    def test_rejects_fewer_than_eight_complete_weeks(self):
        self.assertEqual(weekly_series(self.build_rows(weeks=7)), [])

    def test_rejects_a_gap_in_consecutive_weeks(self):
        rows = [
            row for row in self.build_rows(weeks=9)
            if not (date(2026, 1, 12) <= row["date"] < date(2026, 1, 19))
        ]
        self.assertEqual(weekly_series(rows), [])


if __name__ == "__main__":
    unittest.main()
