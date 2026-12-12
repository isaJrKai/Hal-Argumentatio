import unittest

from preflight_database import validate_source_counts


class ForecastDatabasePreflightTests(unittest.TestCase):
    def test_rejects_database_without_contractors(self):
        with self.assertRaisesRegex(RuntimeError, "HAL_FORECAST_DATABASE_URL"):
            validate_source_counts(0, 100)

    def test_rejects_database_without_google_ads_history(self):
        with self.assertRaisesRegex(RuntimeError, "google_ads_daily_performance"):
            validate_source_counts(24, 0)

    def test_accepts_database_with_both_required_source_classes(self):
        result = validate_source_counts(24, 640)
        self.assertEqual(
            result,
            {"eligible_contractors": 24, "google_ads_rows": 640},
        )

    def test_does_not_accept_negative_aggregate_counts(self):
        with self.assertRaisesRegex(RuntimeError, "contractor"):
            validate_source_counts(-1, 10)
        with self.assertRaisesRegex(RuntimeError, "google_ads_daily_performance"):
            validate_source_counts(1, -1)


if __name__ == "__main__":
    unittest.main()
