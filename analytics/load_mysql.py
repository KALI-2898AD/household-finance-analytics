import os

import mysql.connector
import pandas as pd


def main() -> None:
    connection = mysql.connector.connect(
        host=os.getenv("MYSQL_HOST", "localhost"),
        port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.getenv("MYSQL_USER", "root"),
        password=os.getenv("MYSQL_PASSWORD", ""),
        database=os.getenv("MYSQL_DATABASE", "household_finance"),
    )
    cursor = connection.cursor()

    transactions = pd.read_csv("data/household_transactions.csv")
    cursor.execute("TRUNCATE TABLE transactions")
    transaction_rows = [
        tuple(row)
        for row in transactions[
            ["transaction_id", "transaction_date", "account", "category", "description", "transaction_type", "amount"]
        ].itertuples(index=False, name=None)
    ]
    cursor.executemany(
        """
        INSERT INTO transactions
        (transaction_id, transaction_date, account, category, description, transaction_type, amount)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        """,
        transaction_rows,
    )

    budgets = pd.read_csv("data/budgets.csv")
    cursor.execute("TRUNCATE TABLE budgets")
    cursor.executemany(
        "INSERT INTO budgets (month, category, budget_amount) VALUES (%s, %s, %s)",
        [tuple(row) for row in budgets.itertuples(index=False, name=None)],
    )

    goals = pd.read_csv("data/savings_goals.csv")
    cursor.execute("TRUNCATE TABLE savings_goals")
    cursor.executemany(
        """
        INSERT INTO savings_goals (goal_name, target_amount, current_amount, target_date)
        VALUES (%s, %s, %s, %s)
        """,
        [tuple(row) for row in goals.itertuples(index=False, name=None)],
    )

    connection.commit()
    cursor.close()
    connection.close()
    print("Loaded transactions, budgets and savings goals into MySQL.")


if __name__ == "__main__":
    main()
