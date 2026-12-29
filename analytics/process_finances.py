from pathlib import Path
import json

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
OUTPUT_DIR = DATA_DIR / "processed"


def clean_transactions(raw: pd.DataFrame) -> pd.DataFrame:
    df = raw.copy()
    df["transaction_id"] = df["transaction_id"].astype("string").str.strip()
    df["transaction_date"] = pd.to_datetime(df["transaction_date"], errors="coerce")
    df["account"] = df["account"].fillna("Unknown").str.strip()
    df["category"] = df["category"].fillna("Other").str.strip()
    df["description"] = df["description"].fillna("Uncategorized").str.strip()
    df["transaction_type"] = df["transaction_type"].fillna("Expense").str.strip()
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce")

    df = df.drop_duplicates(subset="transaction_id", keep="first")
    df = df.dropna(subset=["transaction_id", "transaction_date", "amount"])
    df = df[df["amount"] != 0].copy()

    df["month"] = df["transaction_date"].dt.to_period("M").astype(str)
    df["year"] = df["transaction_date"].dt.year
    df["month_name"] = df["transaction_date"].dt.strftime("%b")
    df["expense_amount"] = np.where(df["amount"] < 0, df["amount"].abs(), 0)
    df["income_amount"] = np.where(df["amount"] > 0, df["amount"], 0)
    return df


def calculate_monthly_summary(df: pd.DataFrame) -> pd.DataFrame:
    monthly = df.groupby(["month", "month_name", "year"], as_index=False).agg(
        income=("income_amount", "sum"),
        expenses=("expense_amount", "sum"),
        transaction_count=("transaction_id", "count"),
    )
    monthly["net_cash_flow"] = monthly["income"] - monthly["expenses"]
    monthly["savings_rate"] = np.where(
        monthly["income"] > 0,
        monthly["net_cash_flow"] / monthly["income"] * 100,
        0,
    )
    return monthly.sort_values("month")


def calculate_category_summary(df: pd.DataFrame) -> pd.DataFrame:
    categories = df[df["expense_amount"] > 0].groupby("category", as_index=False).agg(
        total_spend=("expense_amount", "sum"),
        average_transaction=("expense_amount", "mean"),
        transaction_count=("expense_amount", "count"),
    )
    total = categories["total_spend"].sum()
    categories["percentage_of_expenses"] = np.where(
        total > 0, categories["total_spend"] / total * 100, 0
    )
    return categories.sort_values("total_spend", ascending=False)


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    transactions = pd.read_csv(DATA_DIR / "household_transactions.csv")
    cleaned = clean_transactions(transactions)
    monthly = calculate_monthly_summary(cleaned)
    categories = calculate_category_summary(cleaned)

    cleaned.to_csv(OUTPUT_DIR / "cleaned_transactions.csv", index=False)
    monthly.to_csv(OUTPUT_DIR / "monthly_summary.csv", index=False)
    categories.to_csv(OUTPUT_DIR / "category_summary.csv", index=False)

    latest_month = monthly.iloc[-1]
    kpis = {
        "total_income": float(cleaned["income_amount"].sum()),
        "total_expenses": float(cleaned["expense_amount"].sum()),
        "net_cash_flow": float(cleaned["income_amount"].sum() - cleaned["expense_amount"].sum()),
        "latest_month_income": float(latest_month["income"]),
        "latest_month_expenses": float(latest_month["expenses"]),
        "latest_month_net_cash_flow": float(latest_month["net_cash_flow"]),
        "latest_month_savings_rate": float(latest_month["savings_rate"]),
        "top_expense_category": categories.iloc[0]["category"],
        "top_expense_category_amount": float(categories.iloc[0]["total_spend"]),
    }
    (OUTPUT_DIR / "kpi_summary.json").write_text(
        json.dumps(kpis, indent=2), encoding="utf-8"
    )

    print(json.dumps(kpis, indent=2))


if __name__ == "__main__":
    main()
