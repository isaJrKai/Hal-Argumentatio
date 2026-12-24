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
        f"- Contractor records present: **{'yes' if database['has_contractors'] else 'no'}**",
        f"- Google Ads history present: **{'yes' if database['has_google_ads_history'] else 'no'}**",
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
                      EXISTS (SELECT 1 FROM public.contractors) AS has_contractors,
                      EXISTS (SELECT 1 FROM public.google_ads_daily_performance) AS has_google_ads_history
                    """
                )
                row = cursor.fetchone()
            database = {
                "has_contractors": bool(row["has_contractors"]),
                "has_google_ads_history": bool(row["has_google_ads_history"]),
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
        "TimesFM preflight: "
        f"contractors_present={database['has_contractors']} "
        f"google_ads_history_present={database['has_google_ads_history']}"
    )

    try:
        eligible, reason = assess_batch_inputs(
            int(database["has_contractors"]), int(database["has_google_ads_history"])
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
