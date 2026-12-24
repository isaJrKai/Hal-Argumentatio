from datetime import date
import unittest

from forecast_contract import (
    assess_batch_inputs,
    first_target_week,
    matches_trade_context,
    validate_batch_result,
)


class FirstTargetWeekTests(unittest.TestCase):
    def test_stale_history_starts_at_current_utc_week(self):
        self.assertEqual(first_target_week(date(2026, 8, 3), date(2026, 11, 5)), date(2026, 11, 9))

    def test_recent_history_starts_the_following_week(self):
        self.assertEqual(first_target_week(date(2026, 10, 26), date(2026, 11, 5)), date(2026, 11, 9))

    def test_current_observed_week_starts_forecast_next_week(self):
        self.assertEqual(first_target_week(date(2026, 11, 2), date(2026, 11, 5)), date(2026, 11, 9))

    def test_trade_matching_uses_specific_niche_terms_not_generic_suffixes(self):
        self.assertTrue(matches_trade_context("Roofing Leads - Calgary", "Roofing Contractor"))
        self.assertFalse(matches_trade_context("Plumbing Leads - Calgary", "Roofing Contractor"))

    def test_empty_database_target_fails_before_model_installation(self):
        with self.assertRaisesRegex(RuntimeError, "same populated production Neon database"):
            assess_batch_inputs(0, 0)

    def test_valid_database_without_imported_ads_history_is_a_skip(self):
        eligible, reason = assess_batch_inputs(24, 0)
        self.assertFalse(eligible)
        self.assertIn("Connect Google Ads", reason)

    def test_database_with_historical_ads_rows_is_eligible(self):
        eligible, reason = assess_batch_inputs(24, 150)
        self.assertTrue(eligible)
        self.assertIn("may run", reason)

    def test_no_eligible_territory_history_is_not_a_failed_workflow(self):
        # A valid database can have Google Ads rows but still lack eight
        # contiguous, correctly matched weeks for the selected territory.
        validate_batch_result(23, 0)

    def test_real_forecast_points_allow_success(self):
        validate_batch_result(23, 12)

    def test_non_monday_input_is_normalized_to_its_week(self):
        self.assertEqual(first_target_week(date(2026, 10, 28), date(2026, 11, 5)), date(2026, 11, 9))


if __name__ == "__main__":
    unittest.main()
