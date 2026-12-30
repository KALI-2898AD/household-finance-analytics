from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
OUTPUT_DIR = DATA_DIR / "processed"
REPORT_MONTH = "2026-11"


def decimal_sum(values: pd.Series) -> Decimal:
    return sum((Decimal(str(value)) for value in values.dropna()), Decimal("0.00"))


def read_source_data() -> dict[str, pd.DataFrame]:
    names = {
        "summary": "reporting_summary.csv",
        "categories": "expense_categories.csv",
        "outgoing": "outgoing_recipients.csv",
        "incoming": "incoming_senders.csv",
        "merchants": "merchant_spending.csv",
    }
    data = {key: pd.read_csv(DATA_DIR / filename, dtype="string") for key, filename in names.items()}
    if data["summary"].empty:
        raise ValueError("reporting_summary.csv must contain at least one monthly summary row.")
    return data


def amount_column(frame: pd.DataFrame, column: str) -> pd.Series:
    raw = frame[column].astype("string")
    parsed = pd.to_numeric(raw, errors="coerce")
    invalid = parsed.isna() & raw.notna() & raw.str.strip().ne("")
    if invalid.any():
        raise ValueError(f"{column} contains invalid numeric values: {raw[invalid].tolist()}")
    return parsed


def analyze(data: dict[str, pd.DataFrame]) -> tuple[dict, pd.DataFrame, pd.DataFrame]:
    summary_frame = data["summary"].copy()
    if summary_frame["report_month"].duplicated().any():
        raise ValueError("Monthly summary contains duplicate report_month values.")
    if not summary_frame["report_month"].astype("string").str.fullmatch(r"\d{4}-\d{2}").all():
        raise ValueError("Every report_month must use YYYY-MM format.")
    summary_frame = summary_frame.sort_values("report_month").reset_index(drop=True)
    for column in (
        "total_transactions", "incoming_amount", "incoming_count",
        "outgoing_amount", "outgoing_count", "net_cash_flow",
    ):
        summary_frame[column] = amount_column(summary_frame, column)
    summary_row = summary_frame.iloc[-1]
    for key in ("categories", "outgoing", "incoming", "merchants"):
        if data[key].empty:
            raise ValueError(f"{key} CSV must contain at least one data row.")
    required_summary_numbers = (
        "total_transactions", "incoming_amount", "incoming_count",
        "outgoing_amount", "outgoing_count", "net_cash_flow",
    )
    for column in required_summary_numbers:
        if summary_frame[column].isna().any():
            raise ValueError(f"Monthly summary field {column} must be a valid number.")
    categories = data["categories"].copy()
    categories["amount"] = amount_column(categories, "amount")
    categories["transaction_count"] = amount_column(categories, "transaction_count")

    outgoing = data["outgoing"].copy()
    outgoing["amount"] = amount_column(outgoing, "amount")
    outgoing["transaction_count"] = amount_column(outgoing, "transaction_count")
    incoming = data["incoming"].copy()
    incoming["amount"] = amount_column(incoming, "amount")
    incoming["transaction_count"] = amount_column(incoming, "transaction_count")
    merchants = data["merchants"].copy()
    merchants["amount"] = amount_column(merchants, "amount")
    for frame, columns, label in (
        (categories, ("amount", "transaction_count"), "category"),
        (outgoing, ("amount",), "recipient"),
        (incoming, ("amount",), "sender"),
    ):
        for column in columns:
            if frame[column].isna().any():
                raise ValueError(f"{label} {column} values are required; use blanks only where the source omits an optional field.")
    if not np.equal(summary_frame["total_transactions"].to_numpy() % 1, 0).all():
        raise ValueError("The monthly total transaction count must be a whole number.")
    if not np.equal(summary_frame[["incoming_count", "outgoing_count"]].to_numpy() % 1, 0).all():
        raise ValueError("Monthly incoming and outgoing counts must be whole numbers.")
    if not np.equal(categories["transaction_count"].to_numpy() % 1, 0).all():
        raise ValueError("Category transaction counts must be whole numbers.")
    for row in summary_frame.itertuples(index=False):
        if row.incoming_count + row.outgoing_count != row.total_transactions:
            raise ValueError(f"Transaction counts for {row.report_month} do not add up.")
        if Decimal(str(row.net_cash_flow)) != Decimal(str(row.incoming_amount)) - Decimal(str(row.outgoing_amount)):
            raise ValueError(f"Net cash flow for {row.report_month} does not equal income minus expenses.")
        if row.currency != "INR":
            raise ValueError(f"Unsupported currency for {row.report_month}: {row.currency}")

    total_income = Decimal(str(summary_row["incoming_amount"]))
    total_expenses = Decimal(str(summary_row["outgoing_amount"]))
    net_cash_flow = Decimal(str(summary_row["net_cash_flow"]))
    listed_expenses = decimal_sum(categories["amount"])
    listed_income = decimal_sum(incoming["amount"])
    listed_recipients = decimal_sum(outgoing["amount"])
    listed_category_count = int(categories["transaction_count"].sum())
    income_count = int(summary_row["incoming_count"])
    expense_count = int(summary_row["outgoing_count"])
    transaction_count = int(summary_row["total_transactions"])
    if income_count + expense_count != transaction_count:
        raise ValueError("Incoming and outgoing transaction counts do not match the reported total.")
    if net_cash_flow != total_income - total_expenses:
        raise ValueError("Net cash flow does not equal reported income minus reported expenses.")
    if (categories["amount"] < 0).any() or (categories["transaction_count"] < 0).any():
        raise ValueError("Category amounts and counts must be non-negative.")
    for frame, key, label in (
        (categories, "category", "category"),
        (outgoing, "recipient", "recipient"),
        (incoming, "sender", "sender"),
        (merchants, "merchant", "merchant"),
    ):
        if frame[key].isna().any() or frame[key].str.strip().eq("").any():
            raise ValueError(f"Every {label} row must have a non-empty name.")

    category_share = np.divide(
        categories["amount"].to_numpy(dtype=float),
        float(listed_expenses),
        out=np.zeros(len(categories), dtype=float),
        where=float(listed_expenses) != 0,
    ) * 100
    categories["share_of_listed_categories_pct"] = np.round(category_share, 2)
    categories["share_of_reported_expenses_pct"] = np.round(
        categories["amount"].to_numpy(dtype=float) / float(total_expenses) * 100, 2
    )
    categories = categories.sort_values("amount", ascending=False).reset_index(drop=True)
    categories["average_listed_payment"] = (
        categories["amount"] / categories["transaction_count"]
    ).round(2)

    q1 = float(categories["amount"].quantile(0.25))
    q3 = float(categories["amount"].quantile(0.75))
    upper_fence = q3 + 1.5 * (q3 - q1)
    outliers = categories.loc[categories["amount"] > upper_fence, "category"].tolist()
    transfer_category = categories.loc[
        categories["category"].str.startswith("Money Transfers"), "amount"
    ]
    transfer_amount = Decimal(str(transfer_category.iloc[0])) if not transfer_category.empty else Decimal("0")
    merchant_missing = int(merchants["amount"].isna().sum())
    identified_incoming_gap = total_income - listed_income
    recipient_category_gap = listed_recipients - transfer_amount
    gross_movement = total_income + total_expenses

    period_summaries = [
        {
            "report_month": str(row.report_month),
            "currency": str(row.currency),
            "total_transactions": int(row.total_transactions),
            "incoming_amount": float(row.incoming_amount),
            "incoming_count": int(row.incoming_count),
            "outgoing_amount": float(row.outgoing_amount),
            "outgoing_count": int(row.outgoing_count),
            "net_cash_flow": float(row.net_cash_flow),
        }
        for row in summary_frame.itertuples(index=False)
    ]
    summary = {
        "report_month": str(summary_row["report_month"]),
        "currency": str(summary_row["currency"]),
        "total_transactions": transaction_count,
        "incoming_amount": float(total_income),
        "incoming_count": income_count,
        "outgoing_amount": float(total_expenses),
        "outgoing_count": expense_count,
        "net_cash_flow": float(net_cash_flow),
        "average_transaction_value": round(float(gross_movement / transaction_count), 2),
        "listed_category_amount": float(listed_expenses),
        "category_amount_gap": float(total_expenses - listed_expenses),
        "listed_category_count": listed_category_count,
        "unmapped_outgoing_count": expense_count - listed_category_count,
        "identified_incoming_amount": float(listed_income),
        "unitemized_incoming_amount": float(identified_incoming_gap),
        "identified_incoming_coverage_pct": round(float(listed_income / total_income * 100), 2),
        "listed_recipient_amount": float(listed_recipients),
        "recipient_minus_transfer_category": float(recipient_category_gap),
        "transfer_category_amount": float(transfer_amount),
        "highest_expense_category": str(categories.iloc[0]["category"]),
        "highest_expense_category_amount": float(categories.iloc[0]["amount"]),
        "most_frequent_category": str(categories.sort_values("transaction_count", ascending=False).iloc[0]["category"]),
        "most_frequent_category_count": int(categories["transaction_count"].max()),
        "identified_merchants": int(len(merchants)),
        "merchants_without_amount": merchant_missing,
        "category_level_iqr_outliers": outliers,
        "category_level_iqr_upper_fence": round(upper_fence, 2),
        "data_grain": "monthly and entity aggregates; not individual transactions",
        "date_grain": "month only; exact transaction dates not supplied",
        "summaries": period_summaries,
    }

    dashboard = {
        "summary": summary,
        "categories": _records(categories, [
            "category", "amount", "transaction_count",
            "share_of_listed_categories_pct", "share_of_reported_expenses_pct",
            "average_listed_payment",
        ]),
        "outgoing": _records(outgoing, ["recipient", "amount", "transaction_count", "details_status"]),
        "incoming": _records(incoming, ["sender", "amount", "transaction_count", "details_status"]),
        "merchants": _records(merchants, ["merchant", "category", "amount", "amount_status", "notes"]),
        "data_quality": {
            "category_amount_gap": float(total_expenses - listed_expenses),
            "unmapped_outgoing_count": expense_count - listed_category_count,
            "unitemized_incoming_amount": float(identified_incoming_gap),
            "recipient_minus_transfer_category": float(recipient_category_gap),
            "merchants_without_amount": merchant_missing,
            "transaction_dates_supplied": False,
            "transaction_rows_supplied": False,
        },
    }
    return dashboard, categories, merchants


def _records(frame: pd.DataFrame, columns: list[str]) -> list[dict]:
    safe = frame[columns].astype(object).where(pd.notna(frame[columns]), None)
    return safe.to_dict(orient="records")


def create_charts(categories: pd.DataFrame, merchants: pd.DataFrame, dashboard: dict) -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({
        "font.family": "DejaVu Sans",
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.titleweight": "bold",
        "figure.facecolor": "#f5f7f4",
        "axes.facecolor": "#ffffff",
    })

    top = categories.head(10).sort_values("amount")
    fig, axis = plt.subplots(figsize=(10, 5.5))
    axis.barh(top["category"], top["amount"], color="#4d9276")
    axis.set_title("November 2026 · listed category expenses")
    axis.set_xlabel("Amount (₹)")
    axis.xaxis.set_major_formatter(plt.FuncFormatter(lambda x, _: f"₹{x:,.0f}"))
    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / "category_expenses.png", dpi=160)
    plt.close(fig)

    s = dashboard["summary"]
    periods = s["summaries"]
    fig, axis = plt.subplots(figsize=(7, 4.5))
    if len(periods) > 1:
        month_positions = np.arange(len(periods))
        width = 0.36
        axis.bar(
            month_positions - width / 2,
            [period["incoming_amount"] for period in periods],
            width,
            color="#4d9276",
            label="Incoming",
        )
        axis.bar(
            month_positions + width / 2,
            [period["outgoing_amount"] for period in periods],
            width,
            color="#d27d68",
            label="Outgoing",
        )
        axis.set_xticks(month_positions, [period["report_month"] for period in periods])
        axis.legend(frameon=False)
        axis.set_title("Reported monthly income and expenses")
    else:
        bars = axis.bar(["Incoming", "Outgoing", "Net cash flow"], [
            s["incoming_amount"], s["outgoing_amount"], s["net_cash_flow"],
        ], color=["#4d9276", "#d27d68", "#c68e4e"])
        axis.axhline(0, color="#8f9993", linewidth=0.8)
        axis.bar_label(bars, labels=[f"₹{value:,.2f}" for value in [
            s["incoming_amount"], s["outgoing_amount"], s["net_cash_flow"],
        ]], padding=3, fontsize=8)
        axis.set_title("Reported monthly income, expenses and net cash flow")
    axis.set_ylabel("Amount (₹)")
    axis.yaxis.set_major_formatter(plt.FuncFormatter(lambda x, _: f"₹{x:,.0f}"))
    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / "monthly_cash_flow.png", dpi=160)
    plt.close(fig)

    priced = merchants.dropna(subset=["amount"]).nlargest(10, "amount").sort_values("amount")
    fig, axis = plt.subplots(figsize=(10, 5.5))
    axis.barh(priced["merchant"], priced["amount"], color="#789b88")
    axis.set_title("Named merchants · disclosed amounts only")
    axis.set_xlabel("Amount (₹)")
    axis.xaxis.set_major_formatter(plt.FuncFormatter(lambda x, _: f"₹{x:,.0f}"))
    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / "known_merchant_amounts.png", dpi=160)
    plt.close(fig)


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    source = read_source_data()
    dashboard, categories, merchants = analyze(source)
    dashboard_path = OUTPUT_DIR / "dashboard_data.json"
    dashboard_path.write_text(json.dumps(dashboard, indent=2, ensure_ascii=False), encoding="utf-8")
    categories.to_csv(OUTPUT_DIR / "category_analysis.csv", index=False)
    create_charts(categories, merchants, dashboard)

    print(json.dumps(dashboard["summary"], indent=2, ensure_ascii=False))
    print(f"\nDashboard JSON: {dashboard_path.relative_to(ROOT)}")
    print("Charts: data/processed/category_expenses.png, monthly_cash_flow.png, known_merchant_amounts.png")


if __name__ == "__main__":
    main()
