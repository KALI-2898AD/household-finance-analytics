# Household Finance Analytics — Project Report

## Project overview

This project analyses a user-provided Google Pay monthly financial summary for November 2026. Its purpose is to turn aggregate income, outgoings, expense categories, partial sender/recipient details, and selected merchant amounts into a transparent dashboard and repeatable analytics pipeline.

The source is an aggregate summary, not an export of individual payments. The project does not invent transaction rows or dates.

## Problem statement

Household payment summaries can show total inflows and outflows while leaving category totals, entity details, and counts incomplete or inconsistent. A dashboard that silently balances these values can mislead its reader. This project presents the useful information while making its coverage limits and reconciliation gaps explicit.

## Objectives

1. Keep incoming payments separate from outgoing expenses.
2. Calculate reported monthly cash flow and transaction metrics.
3. Rank category spending and show category percentages with clear denominators.
4. Analyse disclosed merchant, sender, and recipient aggregates without filling in missing values.
5. Identify category-level outliers while distinguishing them from transaction-level outliers.
6. Surface all major amount/count mismatches.
7. Provide a browser dashboard, Python analysis, SQL model, and Power BI implementation guide.

## Tools and technologies

- Python for repeatable analysis.
- Pandas for loading and shaping CSV datasets.
- NumPy for percentage calculations and numerical measures.
- Matplotlib for category, cash-flow, and merchant charts.
- MySQL for local relational storage of aggregate facts.
- SQL for ranking and reconciliation queries.
- Power BI and DAX for interactive reports.
- HTML, CSS, and JavaScript for the browser dashboard.

## Dataset description

The input set has five aggregate CSV files:

| Dataset | Grain | Fields |
|---|---|---|
| Reporting summary | One row per reporting month | Currency, total count, income amount/count, expense amount/count, net cash flow |
| Expense categories | One row per category | Category amount and source-provided payment count |
| Outgoing recipients | One row per named recipient | Amount, optional count, source note |
| Incoming senders | One row per identified sender | Amount, optional count, source note; list is partial |
| Merchant spending | One row per named merchant | Category, optional amount, source status and notes |

Currency is INR. Empty fields represent unavailable source information. Exact transaction dates and a complete transaction ledger are not available.

## Data cleaning and validation

1. Load each CSV as its own dataset, rather than pretending aggregate lines are transactions.
2. Parse amounts as numeric values and preserve blank amount/count values as null.
3. Check that the reported incoming and outgoing counts sum to the reported total transaction count.
4. Sum category amounts and counts independently from the top-line summary.
5. Compute and retain the unreconciled amount and count differences.
6. Sum identified sender and recipient rows separately from top-line amounts.
7. Flag the incomplete merchant amounts without converting blanks to zero.
8. Use explicit report-month grain; do not generate daily dates.

## Exploratory analysis

The monthly summary is the authoritative source for total income, total outgoing expenses, transaction counts, and net cash flow. Category percentages are available with two denominators:

- **Share of listed categories**: a distribution across the category rows the source supplied.
- **Share of reported expenses**: each category amount divided by the top-line reported outgoing amount. These shares do not sum to 100% while the source totals disagree.

The IQR check is applied to category aggregates only. It can identify a category whose total is far from other category totals, but cannot detect unusual individual payments. Merchant ranking uses amounts explicitly provided; merchants without amounts remain unranked.

## Suggested data model

The current model is a set of aggregate facts: `MonthlySummary`, `ExpenseCategories`, `IncomingSenders`, `OutgoingRecipients`, and `MerchantSpending`. Use a `DimMonth` with a month key and one-to-many links to each fact. Use `DimCategory` for category facts. Separate `DimSender`, `DimRecipient`, and `DimMerchant` dimensions can filter their matching entity facts; do not unify people based only on name similarity.

For a future complete export, create `Transactions` with transaction ID (text), transaction date (date), direction (category/text), amount (decimal currency), category key, and merchant/recipient key. Add a daily `DimDate` (date type) with a one-to-many relationship to `Transactions[transaction_date]`. The current aggregates cannot use that daily relationship because exact payment dates are absent.

## Dashboard explanation

- **Overview**: reported income, outgoings, net flow, transaction count, average gross movement per reported payment, highest category, inflow/outflow comparison, and reconciliation summary.
- **Expenses**: ranked category totals and percentages, source counts, disclosed merchant details, top outgoing recipients, and partial incoming sender details.
- **Monthly trends**: compares multiple real monthly summary rows. With only one period supplied, it presents a single-period view and says more monthly records are needed.
- **Budget planner**: lets the user enter or update category budgets for the selected reporting month. Plans persist in browser local storage. Actuals are shown only for supplied categories; categories absent from source are labelled actual unavailable.
- **Savings goals**: lets the user enter a goal name, target, saved amount, and optional target date. The app does not infer a goal or balance from the payment summary.
- **Insights**: grounded recommendations plus reconciliation, partial coverage, missing details, and absent-date warnings.

The browser reads selected CSV files locally and stores dashboard data, budgets, and goals in that browser's local storage. **Clear local data** removes them. The public GitHub repository intentionally does not contain personal source data.

## Key insights and recommendations

- Reported income and reported outgoing expenses imply a negative monthly cash flow.
- Personal transfers are the largest listed expense category, but their purpose should be confirmed before treating them as consumption.
- Groceries have the highest supplied category payment count; eating out is also frequent in the supplied counts.
- The identified sender rows cover only part of reported incoming payments.
- Recipient detail does not match the money-transfer category total, and the cashback direction is ambiguous in the supplied notes.
- Category amounts and outgoing transaction counts do not fully reconcile to the monthly summary.
- Review transfers, eating-out activity, and recurring merchant charges against future complete monthly exports.
- Obtain complete dated records before drawing conclusions about daily behaviour, recurring timing, or payment-level outliers.

## Business recommendations

1. Reconcile the category and recipient data with the original statement before using category subtotals as a budget baseline.
2. Classify self-transfers separately from household consumption.
3. Review high-frequency discretionary categories in a future complete ledger.
4. Track the same categories over multiple complete months before setting savings targets.
5. Keep missing source amounts missing; request a more complete export rather than estimating them.

## Technical interview notes

**Why develop this project?** To demonstrate an end-to-end analytics flow and show how to communicate uncertainty in real-world financial data.

**What problem does it solve?** It makes cash flow and spending summaries easier to explore while identifying mismatches that could otherwise lead to incorrect conclusions.

**How was the data collected and processed?** The supplied Google Pay summary was transcribed into five aggregate CSV datasets. Python/Pandas loads each grain separately; NumPy calculates shares and Matplotlib generates charts. Missing values stay null.

**How was Power BI used?** Aggregate facts are separated by grain, with month and category dimensions. DAX calculates top-line KPIs and category/merchant rankings. The guide explains why a transaction-date slicer cannot be supported by this source. Budget and goal entry currently works in the browser only; those local values are not connected to Power BI.

**What was the main challenge?** Multiple partial lists have different scopes and do not reconcile. The solution reports those differences and avoids double-counting or synthetic transaction rows.

**How could the project improve?** Import a complete, consented transaction export, validate stable IDs, establish a proper daily date dimension, distinguish internal transfers from spending, and refresh a multi-month model.

## Conclusion

The project provides an auditable view of the supplied monthly finance summary and a working local-data dashboard. Its most important design decision is to preserve the original figures and expose data-quality gaps instead of fabricating details to make the totals appear consistent.
