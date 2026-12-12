"""Read-only eligibility gate before installing the TimesFM inference stack.

Mirrors the tenant/territory, city/trade, complete-week and non-flat-series
requirements of batch_forecast.py without importing numpy, torch or TimesFM.
"""
from __future__ import annotations

import math
import os
import sys

from forecast_contract import matches_trade_context, weekly_series


def validate_source_counts(
    contractor_territory_count: int,
    performance_row_count: int,
    eligible_series_count: int,
) -> dict[str, int]:
    """Validate aggregate source availability without exposing tenant or PII data."""
    if contractor_territory_count < 1:
        raise RuntimeError(
            "HAL_FORECAST_DATABASE_URL has no contractor territory with a populated city "
            "and service_type. Verify the secret points to the intended HAL production "
            "Neon project and branch."
        )
    if performance_row_count < 1:
        raise RuntimeError(
            "The forecast database has no google_ads_daily_performance rows. "
            "Import verified Google Ads daily history before running TimesFM."
        )
    if eligible_series_count < 1:
        raise RuntimeError(
            "No tenant territory/trade has at least eight complete consecutive weeks "
            "of city- and trade-matched Google Ads history with non-flat positive "
            "conversions. Import valid source history before installing TimesFM."
        )
    return {
        "contractor_territories": contractor_territory_count,
        "google_ads_rows": performance_row_count,
        "eligible_series": eligible_series_count,
    }


def main() -> int:
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url:
        print("DATABASE_URL is required for forecast preflight.", file=sys.stderr)
        return 2

    try:
        max_context = int(os.getenv("TIMESFM_BATCH_MAX_CONTEXT", "256"))
        if not 8 <= max_context <= 16384:
            raise ValueError("Invalid TimesFM batch context configuration")

        # Import the database client only at runtime. The tests for the eligibility
        # contract remain dependency-free and do not import the model stack.
        import psycopg
        from psycopg.rows import dict_row

        with psycopg.connect(database_url, connect_timeout=15) as connection:
            with connection.cursor(row_factory=dict_row) as cursor:
                cursor.execute("SET TRANSACTION READ ONLY")
                contractors = cursor.execute(
                    """
                    SELECT DISTINCT c.id, c.service_type, territory.city
                    FROM contractors AS c
                    CROSS JOIN LATERAL unnest(
                        CASE
                            WHEN c.active_territories IS NOT NULL
                                 AND cardinality(c.active_territories) > 0
                            THEN array_append(c.active_territories, c.city)
                            ELSE ARRAY[c.city]
                        END
                    ) AS territory(city)
                    WHERE c.city <> ''
                      AND c.service_type <> ''
                      AND territory.city IS NOT NULL
                      AND btrim(territory.city) <> ''
                    ORDER BY c.id, territory.city
                    """
                ).fetchall()
                performance_row_count = cursor.execute(
                    "SELECT count(*)::bigint AS total FROM google_ads_daily_performance"
                ).fetchone()["total"]

                eligible_series_count = 0
                for contractor in contractors:
                    city = str(contractor["city"]).split(",")[0].strip().lower()
                    niche = str(contractor["service_type"]).strip().lower()
                    if not city or not niche:
                        continue

                    rows = cursor.execute(
                        """
                        SELECT date, conversions, geo, campaign_name, keyword, search_term
                        FROM google_ads_daily_performance
                        WHERE contractor_id = %s
                        ORDER BY date ASC
                        """,
                        (contractor["id"],),
                    ).fetchall()

                    scoped = []
                    for row in rows:
                        geo = str(row["geo"] or "").strip().lower()
                        trade_text = " ".join(
                            str(row[key] or "")
                            for key in ("campaign_name", "keyword", "search_term")
                        ).strip().lower()
                        if city in geo and matches_trade_context(trade_text, niche):
                            scoped.append(row)

                    weeks = weekly_series(scoped, max_context)
                    if len(weeks) < 8:
                        continue
                    values = [float(value) for _, value in weeks]
                    if (
                        not values
                        or not all(math.isfinite(value) for value in values)
                        or all(value == values[0] for value in values)
                        or not any(value > 0 for value in values)
                    ):
                        continue
                    eligible_series_count += 1

        result = validate_source_counts(
            len(contractors), int(performance_row_count), eligible_series_count
        )
        print(
            "Forecast preflight passed: "
            f"{result['eligible_series']} eligible territory/trade histories across "
            f"{result['contractor_territories']} contractor territories; "
            f"{result['google_ads_rows']} source daily rows."
        )
        return 0
    except Exception as error:
        print(f"TimesFM preflight failed: {type(error).__name__}: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
