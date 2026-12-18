"""Lightweight, secret-safe database and history check before installing TimesFM."""
from __future__ import annotations

import os
import sys

import psycopg
from psycopg.rows import dict_row

from forecast_contract import assess_batch_inputs


def write_output(name: str, value: str) -> None:
    path = os.getenv("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as output:
            output.write(f"{name}={value}\n")


def write_summary(database: dict, eligible: bool, reason: str) -> None:
    path = os.getenv("GITHUB_STEP_SUMMARY")
    if not path:
        return
    status = "Ready" if eligible else "Skipped — input data not available"
    lines = [
        "## HAL TimesFM preflight",
        "",
        f"- Status: **{status}**",
        f"- Database: `{database['database_name']}`",
        f"- Host: `{database['database_host']}`",
        f"- Database role: `{database['database_role']}`",
        f"- Contractor rows: **{database['contractor_count']}**",
        f"- Google Ads daily rows: **{database['google_ads_row_count']}**",
        "",
        reason,
        "",
    ]
    with open(path, "a", encoding="utf-8") as summary:
        summary.write("\n".join(lines))


def main() -> int:
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url:
        print(
            "::error::HAL_FORECAST_DATABASE_URL is missing. Configure the GitHub "
            "Actions repository secret before running scheduled TimesFM."
        )
        return 2

    try:
        with psycopg.connect(database_url, connect_timeout=20, row_factory=dict_row) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT
                      current_database() AS database_name,
                      current_user AS database_role,
                      (SELECT count(*)::bigint FROM public.contractors) AS contractor_count,
                      (SELECT count(*)::bigint FROM public.google_ads_daily_performance) AS google_ads_row_count
                    """
                )
                row = cursor.fetchone()
            database = {
                "database_name": row["database_name"],
                "database_role": row["database_role"],
                "database_host": connection.info.host or "unknown",
                "contractor_count": int(row["contractor_count"]),
                "google_ads_row_count": int(row["google_ads_row_count"]),
            }
    except Exception as error:
        # Do not print DATABASE_URL or credentials. The exception class and
        # database object names are sufficient to direct the operator.
        print(
            f"::error::TimesFM database preflight failed ({type(error).__name__}). "
            "Check HAL_FORECAST_DATABASE_URL, schema availability, and the "
            "least-privilege role's SELECT grants on contractors and "
            "google_ads_daily_performance."
        )
        return 2

    print(
        "TimesFM database target: "
        f"database={database['database_name']} "
        f"host={database['database_host']} "
        f"role={database['database_role']} "
        f"contractors={database['contractor_count']} "
        f"google_ads_rows={database['google_ads_row_count']}"
    )

    try:
        eligible, reason = assess_batch_inputs(
            database["contractor_count"], database["google_ads_row_count"]
        )
    except RuntimeError as error:
        print(f"::error::{error}")
        write_summary(database, False, str(error))
        return 2

    write_output("eligible", "true" if eligible else "false")
    write_summary(database, eligible, reason)
    print(reason)
    if not eligible:
        print(
            "::notice::TimesFM inference skipped because no genuine Google Ads "
            "history has been imported. This is a data-readiness state, not a "
            "model failure."
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
