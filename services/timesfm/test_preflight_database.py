import unittest

from preflight_database import validate_source_counts


class ForecastDatabasePreflightTests(unittest.TestCase):
    def test_rejects_database_without_contractors(self):
        with self.assertRaisesRegex(RuntimeError, "HAL_FORECAST_DATABASE_URL"):
            validate_source_counts(0, 100, 1)

    def test_rejects_database_without_google_ads_history(self):
        with self.assertRaisesRegex(RuntimeError, "google_ads_daily_performance"):
            validate_source_counts(24, 0, 0)

    def test_rejects_rows_without_eight_week_city_trade_history(self):
        with self.assertRaisesRegex(RuntimeError, "eight complete consecutive weeks"):
            validate_source_counts(24, 640, 0)

    def test_accepts_at_least_one_eligible_series(self):
        result = validate_source_counts(24, 640, 1)
        self.assertEqual(
            result,
            {
                "contractor_territories": 24,
                "google_ads_rows": 640,
                "eligible_series": 1,
            },
        )

    def test_negative_counts_fail_closed(self):
        with self.assertRaisesRegex(RuntimeError, "contractor territory"):
            validate_source_counts(-1, 10, 1)
        with self.assertRaisesRegex(RuntimeError, "google_ads_daily_performance"):
            validate_source_counts(1, -1, 1)
        with self.assertRaisesRegex(RuntimeError, "eight complete consecutive weeks"):
            validate_source_counts(1, 1, -1)


if __name__ == "__main__":
    unittest.main()
