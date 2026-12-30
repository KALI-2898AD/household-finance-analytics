# Power BI setup

## Import the data

In Power BI Desktop, choose **Get data > Text/CSV** and select the local CSV files in `data/`:

- `reporting_summary.csv`
- `expense_categories.csv`
- `outgoing_recipients.csv`
- `incoming_senders.csv`
- `merchant_spending.csv`

Alternatively, connect to the local MySQL tables documented in `sql/schema.sql`. Do not publish identifiable financial data to a public Power BI workspace. The GitHub repository intentionally excludes the supplied CSVs.

## Model and relationships

Create `DimMonth` from the distinct `report_month` values. Add the summary row's `report_month` value to the four aggregate CSVs during Power Query import because their source grain is one monthly snapshot. Create `DimCategory`, `DimMerchant`, `DimRecipient`, and `DimSender` from distinct names in their corresponding inputs.

Set one-to-many, single-direction relationships:

- `DimMonth[report_month]` -> each aggregate fact's `[report_month]`
- `DimCategory[category]` -> `ExpenseCategories[category]`
- `DimCategory[category]` -> `MerchantSpending[category]`
- `DimMerchant[merchant]` -> `MerchantSpending[merchant]`
- `DimRecipient[recipient]` -> `OutgoingRecipients[recipient]`
- `DimSender[sender]` -> `IncomingSenders[sender]`

Keep incoming senders and outgoing recipients as separate fact tables. Do not relate recipient rows to expense categories. Amount columns are decimal/currency, transaction counts are whole numbers, and unknown amount/count values are blank. Use a month field for the period slicer: exact transaction dates were not supplied.

For a future complete ledger, add `Transactions` with transaction ID, transaction date, direction, amount, category key and merchant/recipient key. Create a daily `DimDate[Date]` and relate it one-to-many to `Transactions[transaction_date]`. Do not derive that ledger from the current aggregates; `DimDate` cannot filter this month-only summary by day.

## Measures

The examples use the table names above. Set the report's currency formatting to INR (₹).

```DAX
Total Income =
SUM ( MonthlySummary[incoming_amount] )

Total Expenses =
SUM ( MonthlySummary[outgoing_amount] )

Net Cash Flow =
[Total Income] - [Total Expenses]

Total Transactions =
SUM ( MonthlySummary[total_transactions] )

Average Transaction Amount =
DIVIDE ( [Total Income] + [Total Expenses], [Total Transactions] )

Category-wise Spending =
SUM ( ExpenseCategories[amount] )

Expense Percentage =
DIVIDE (
    [Category-wise Spending],
    CALCULATE ( [Category-wise Spending], REMOVEFILTERS ( DimCategory ) )
)

Expense % of Reported Total =
DIVIDE ( [Category-wise Spending], [Total Expenses] )

Highest Expense Category =
VAR RankedCategory =
    TOPN (
        1,
        ALL ( DimCategory[category] ),
        CALCULATE ( [Category-wise Spending] ), DESC,
        DimCategory[category], ASC
    )
RETURN
    CONCATENATEX ( RankedCategory, DimCategory[category], ", " )

Top Spending Merchant =
VAR KnownMerchants =
    FILTER ( ALL ( MerchantSpending ), NOT ISBLANK ( MerchantSpending[amount] ) )
VAR RankedMerchant =
    TOPN (
        1,
        KnownMerchants,
        MerchantSpending[amount], DESC,
        MerchantSpending[merchant], ASC
    )
RETURN
    CONCATENATEX ( RankedMerchant, MerchantSpending[merchant], ", " )

Income-to-Expense Ratio =
DIVIDE ( [Total Income], [Total Expenses] )

Listed Category Amount Gap =
[Total Expenses]
    - CALCULATE ( [Category-wise Spending], REMOVEFILTERS ( DimCategory ) )

Named Incoming Sources =
SUM ( IncomingSenders[amount] )
```

`Average Transaction Amount` is gross reported inflow plus outflow divided by total reported count; it is not the mean of individual rows because those rows were not supplied. `Expense Percentage` is against the classified category subtotal. `Expense % of Reported Total` uses the reported outgoing total, so category shares will not sum to 100% while the source gap remains. The gap measure intentionally remains visible.

## Dashboard pages and interactions

### Overview

- KPI cards: total income, total expenses, net cash flow, transaction count, average amount and highest category.
- Income versus expenses comparison for the one reporting month.
- Category expense distribution.
- Reconciliation warning and data-coverage note.

### Expenses

- Bar chart by category amount and share.
- Table with category, amount, source-provided count and average per listed count.
- Top 10 outgoing recipient amounts.
- Identified incoming sender amounts.
- Disclosed merchant amounts.
- Clearly mark incoming sender list as partial and recipient/category totals as unreconciled.

### Monthly trends

- Compare income, expenses and net cash flow by `DimMonth`.
- One month is available in the supplied report, so show the snapshot and a note rather than a trend claim.
- Do not create a daily trend from the month-only aggregate.

### Budget planner and savings goals

- These are not in the supplied data. For a Power BI version, create or import separate user-entered `Budgets` (`report_month`, `category`, `budget_amount`) and `SavingsGoals` (`goal_name`, `target_amount`, `current_amount`, optional `target_date`) tables. Keep them in a private source.
- Relate `Budgets` to `DimMonth` and `DimCategory`. Keep `SavingsGoals` separate unless goals get a real date/category mapping.
- Do not prefill a budget or savings target from the November report. Keep budget actuals subject to the source category reconciliation gap.

```DAX
Budget Amount =
SUM ( Budgets[budget_amount] )

Budget Actual (Listed Categories) =
[Category-wise Spending]

Budget Remaining =
[Budget Amount] - [Budget Actual (Listed Categories)]

Savings Goal Target =
SUM ( SavingsGoals[target_amount] )

Savings Amount Entered =
SUM ( SavingsGoals[current_amount] )

Savings Goal Progress % =
DIVIDE ( [Savings Amount Entered], [Savings Goal Target] )
```

Budget actual is limited to the source-listed category amounts and does not include the unresolved expense gap. A savings goal progress measure is based only on values the user supplied.

### Insights

- Identify largest and most frequent listed categories.
- Show amount/count gaps, partial sender coverage, recipient mismatch, missing merchant details and absent transaction dates.
- Discuss optional spending reviews without claiming exact daily patterns or treating all transfers as consumption.

## Slicers and date limitation

Use `DimMonth[report_month]`, `DimCategory[category]`, and merchant/recipient name fields. Distinguish incoming versus outgoing by separate visuals/fact tables. The source provides one reporting month and no exact dates, so a daily transaction-date slicer would be misleading. A monthly comparison can use the summary table if real additional months are added.

Import `Household_Finance_Theme.json` from the Power BI **View > Themes > Browse for themes** menu.
