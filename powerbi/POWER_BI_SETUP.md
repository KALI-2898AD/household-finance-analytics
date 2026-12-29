# Power BI setup

## 1. Get data
Open Power BI Desktop and use **Get Data > Text/CSV**. Import:

- `data/household_transactions.csv`
- `data/budgets.csv`
- `data/savings_goals.csv`

For the full MySQL workflow, connect to the `household_finance` database instead and load the `transactions`, `budgets`, and `savings_goals` tables.

## 2. Recommended measures

```DAX
Total Income = CALCULATE(SUM(transactions[amount]), transactions[amount] > 0)
Total Expenses = CALCULATE(SUM(transactions[amount]) * -1, transactions[amount] < 0)
Net Cash Flow = [Total Income] - [Total Expenses]
Savings Rate % = DIVIDE([Net Cash Flow], [Total Income])
Budget Remaining = SUM(budgets[budget_amount]) - [Total Expenses]
Goal Progress % = DIVIDE(SUM(savings_goals[current_amount]), SUM(savings_goals[target_amount]))
```

## 3. Recommended visuals

- KPI cards: Total Income, Total Expenses, Net Cash Flow, Savings Rate
- Line chart: Month by Month Net Cash Flow
- Donut chart: Expense by Category
- Clustered bar chart: Budget versus Actual Spending
- Line or bar chart: Monthly Income and Expenses
- Card or gauge: Savings Goal Progress
- Slicer: Month
- Table: Recent Transactions

## 4. Theme
Import `powerbi/Household_Finance_Theme.json` using the Power BI **Themes** menu.
