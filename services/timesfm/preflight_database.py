"""Cheap, read-only gate before installing the TimesFM inference stack.

This catches a missing/wrong forecast database and an empty Google Ads source
before the much larger PyTorch/TimesFM dependencies are downloaded.
"""
from __future__ import annotations

import os
import sys


def validate_source_counts(contractor_count: int, performance_row_count: int) -> dict[str, int]:
    """Validate aggregate source availability without exposing tenant or PII data."""
    if contractor_count < 1:
        raise RuntimeError(
            "HAL_FORECAST_DATABASE_URL has no contractor with a populated city and "
            "service_type. Verify that the secret points to the intended HAL production "
            "Neon project and branch."
        )
    if performance_row_count < 1:
        raise RuntimeError(
            "The forecast database has no google_ads_daily_performance rows. "
            "Import valid Google Ads daily history before running TimesFM."
        )
    return {
        "eligible_contractors": contractor_count,
        "google_ads_rows": performance_row_count,
    }


def main() -> int:
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url:
        print("DATABASE_URL is required for forecast preflight.", file=sys.stderr)
        return 2

    try:
        # Keep this import inside main: unit tests for the pure validation contract
        # do not need to install or import database or inference dependencies.
        import psycopg

        with psycopg.connect(database_url, connect_timeout=15) as connection:
            with connection.cursor() as cursor:
                cursor.execute("SET TRANSACTION READ ONLY")
                cursor.execute(
                    """
                    SELECT
                      (
                        SELECT count(*)
                        FROM contractors
                        WHERE city IS NOT NULL
                          AND btrim(city) <> ''
                          AND service_type IS NOT NULL
                          AND btrim(service_type) <> ''
                      )::bigint,
                      (
                        SELECT count(*)
                        FROM google_ads_daily_performance
                      )::bigint
                    """
                )
                row = cursor.fetchone()

        if row is None:
            raise RuntimeError("Forecast preflight query returned no result.")
        result = validate_source_counts(int(row[0]), int(row[1]))
        print(
            "Forecast data preflight passed: "
            f"{result['eligible_contractors']} territory-ready contractor profiles; "
            f"{result['google_ads_rows']} Google Ads daily rows."
        )
        return 0
    except Exception as error:
        print(f"TimesFM preflight failed: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
