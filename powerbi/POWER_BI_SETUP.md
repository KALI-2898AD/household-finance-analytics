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

### Categories

- Bar chart by category amount and share.
- Table with category, amount, source-provided count and average per listed count.
- Category slicer.

### People & transfers

- Top 10 outgoing recipient amounts.
- Identified incoming sender amounts.
- Search/name slicer.
- Clearly mark incoming sender list as partial and recipient/category totals as unreconciled.

### Merchants

- Known merchant amount chart and merchant/category table.
- Leave unavailable amounts blank; label them as missing rather than zero.

### Data quality

- Show amount and count reconciliation gaps.
- Show partial incoming coverage, recipient mismatch, missing merchant details and absent transaction dates.

### Insights

- Identify largest and most frequent listed categories.
- Discuss optional spending reviews without claiming exact daily patterns or treating all transfers as consumption.

## Slicers and date limitation

Use `DimMonth[report_month]`, `DimCategory[category]`, and merchant/recipient name fields. Distinguish incoming versus outgoing by separate visuals/fact tables. The source provides one reporting month and no exact dates, so a daily transaction-date slicer or monthly trend line would be misleading.

Import `Household_Finance_Theme.json` from the Power BI **View > Themes > Browse for themes** menu.
