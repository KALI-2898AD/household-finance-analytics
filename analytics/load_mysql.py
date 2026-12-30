from __future__ import annotations

import os
from pathlib import Path

import mysql.connector
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"


def main() -> None:
    summaries = pd.read_csv(DATA / "reporting_summary.csv").sort_values("report_month")
    if summaries.empty:
        raise ValueError("reporting_summary.csv has no monthly summary rows.")
    if summaries["report_month"].duplicated().any():
        raise ValueError("reporting_summary.csv contains duplicate months.")
    categories = pd.read_csv(DATA / "expense_categories.csv")
    outgoing = pd.read_csv(DATA / "outgoing_recipients.csv")
    incoming = pd.read_csv(DATA / "incoming_senders.csv")
    merchants = pd.read_csv(DATA / "merchant_spending.csv")

    connection = mysql.connector.connect(
        host=os.getenv("MYSQL_HOST", "localhost"),
        port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.getenv("MYSQL_USER", "root"),
        password=os.getenv("MYSQL_PASSWORD", ""),
        database=os.getenv("MYSQL_DATABASE", "household_finance"),
    )
    cursor = connection.cursor()
    for row in summaries.itertuples(index=False):
        cursor.execute(
            """
            INSERT INTO monthly_summary
            (report_month, currency, total_transactions, incoming_amount, incoming_count,
             outgoing_amount, outgoing_count, net_cash_flow, source_label)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
                currency = VALUES(currency),
                total_transactions = VALUES(total_transactions),
                incoming_amount = VALUES(incoming_amount),
                incoming_count = VALUES(incoming_count),
                outgoing_amount = VALUES(outgoing_amount),
                outgoing_count = VALUES(outgoing_count),
                net_cash_flow = VALUES(net_cash_flow),
                source_label = VALUES(source_label)
            """,
            (
                str(row.report_month), str(row.currency), int(row.total_transactions),
                float(row.incoming_amount), int(row.incoming_count),
                float(row.outgoing_amount), int(row.outgoing_count),
                float(row.net_cash_flow), str(row.source),
            ),
        )
    month = str(summaries.iloc[-1]["report_month"])

    # Entity aggregates only describe the latest summary month in this source.
    for table in ("expense_categories", "outgoing_recipients", "incoming_senders", "merchant_spending"):
        cursor.execute(f"DELETE FROM {table} WHERE report_month = %s", (month,))
    cursor.executemany(
        "INSERT INTO expense_categories VALUES (%s, %s, %s, %s)",
        [(month, row.category, float(row.amount), int(row.transaction_count))
         for row in categories.itertuples(index=False)],
    )
    cursor.executemany(
        "INSERT INTO outgoing_recipients VALUES (%s, %s, %s, %s, %s)",
        [(month, row.recipient, float(row.amount),
          None if pd.isna(row.transaction_count) else int(row.transaction_count),
          row.details_status)
         for row in outgoing.itertuples(index=False)],
    )
    cursor.executemany(
        "INSERT INTO incoming_senders VALUES (%s, %s, %s, %s, %s)",
        [(month, row.sender, float(row.amount),
          None if pd.isna(row.transaction_count) else int(row.transaction_count),
          row.details_status)
         for row in incoming.itertuples(index=False)],
    )
    cursor.executemany(
        "INSERT INTO merchant_spending VALUES (%s, %s, %s, %s, %s, %s)",
        [(month, row.merchant, row.category,
          None if pd.isna(row.amount) else float(row.amount),
          row.amount_status, None if pd.isna(row.notes) else row.notes)
         for row in merchants.itertuples(index=False)],
    )
    connection.commit()
    cursor.close()
    connection.close()
    print(f"Loaded aggregate November {month} data into MySQL; no transaction rows were created.")


if __name__ == "__main__":
    main()
