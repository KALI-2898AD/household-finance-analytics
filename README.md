# Household Finance Analytics

A privacy-conscious analytics project for a user-provided Google Pay monthly summary. It uses Python, Pandas, NumPy and Matplotlib to validate aggregate data and produce Power BI-ready outputs. The browser dashboard has six modules: Overview, Expenses, Monthly trends, Budget planner, Savings goals, and Insights.

## Important: source data and privacy

The supplied information contains personal financial details and identifiable counterparties. The repository is public, so the five source CSVs and all derived outputs are **intentionally git-ignored** and are not included in the repository. The website does not transmit uploaded files; it reads them in the browser.

To see the populated dashboard on the public Pages site, select the five local CSV files together with **Load data files**. Uploaded data, budgets, and goals are saved in browser local storage on that device; use **Clear local data** to remove them. To run the Python analysis, put the same five files in `data/` using the schemas below. Never commit or publish those files or `data/processed/`.

## Project structure

```text
analytics/
  process_finances.py       # pandas/numpy analysis + matplotlib charts
  load_mysql.py             # load aggregate facts into a local MySQL database
data/
  reporting_summary.csv     # one row per supplied monthly report
  expense_categories.csv    # category totals and reported counts
  outgoing_recipients.csv   # supplied recipient aggregates; blank count stays blank
  incoming_senders.csv      # partial identified senders
  merchant_spending.csv     # named merchants; missing amounts stay blank
  processed/                # generated locally; ignored by Git
sql/
  schema.sql
  analytics_queries.sql
powerbi/
  Household_Finance_Theme.json
  POWER_BI_SETUP.md
docs/
  PROJECT_REPORT.md
tests/
  test_analysis.py
```

### Input CSV schemas

Create these local input files from the supplied data. Keep monetary values in INR, with two decimals where provided. Do not create per-payment records from aggregates.

- `reporting_summary.csv`: `report_month,currency,total_transactions,incoming_amount,incoming_count,outgoing_amount,outgoing_count,net_cash_flow,source`. It may contain multiple real monthly rows for overall cash-flow comparison.
- `expense_categories.csv`: `category,amount,transaction_count`
- `outgoing_recipients.csv`: `recipient,amount,transaction_count,details_status`
- `incoming_senders.csv`: `sender,amount,transaction_count,details_status`
- `merchant_spending.csv`: `merchant,category,amount,amount_status,notes`

Use an empty CSV cell for missing amounts or counts. Do not replace missing values with zero, estimated values, or fabricated dates. The other four files are entity details for the latest summary month only; adding monthly summary rows does not create historical category, recipient, sender, or merchant detail.

## Python: run the analysis

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python analytics/process_finances.py
python -m unittest discover -s tests -v
```

The analysis checks top-line counts, preserves the reported income and expenses separately, calculates category shares against the **listed category subtotal**, measures reconciliation gaps, retains unknown merchant amounts as null, computes category-level IQR outliers, and creates:

- `data/processed/dashboard_data.json` for the browser dashboard
- `data/processed/category_analysis.csv`
- `data/processed/category_expenses.png`
- `data/processed/monthly_cash_flow.png`
- `data/processed/known_merchant_amounts.png`

IQR flags here apply to the **13 category totals**, not individual payments. Without transaction-level amounts, transaction outlier detection is not possible.

## Six-module browser dashboard

On the public GitHub Pages site, use **Load data files** and select all five CSVs in one action.

- **Overview**: reported KPIs, cash-flow comparison, largest categories, and reconciliation warning.
- **Expenses**: category amounts/shares/frequencies, disclosed merchants, top 10 outgoing recipients, and identified incoming sources.
- **Monthly trends**: compares real monthly summary rows when more than one exists. With the supplied single row, the page reports that no period comparison is yet possible.
- **Budget planner**: enter monthly category limits. Plans are local-only; actuals only show for source-listed categories and the source’s category reconciliation gap remains visible.
- **Savings goals**: enter goal name, target, saved amount, and optional date. These are user-entered local plans, not inferred financial balances.
- **Insights**: grounded observations, recommendations, and source data-quality/reconciliation notes.

The period is month-level, not a daily transaction-date slicer: exact payment dates were not supplied. No transactions table is fabricated. The Expenses module filters categories and searches named merchants, recipients, and senders; budget and goal forms operate on the loaded data.

For local development:

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173`. Source CSV files remain local; they are not required to be staged or committed.

## MySQL

Install MySQL locally, create the aggregate schema, then load the local CSVs:

```bash
mysql -u root -p < sql/schema.sql
export MYSQL_PASSWORD='your-local-password'
python analytics/load_mysql.py
```

Optional connection variables: `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`. Run `sql/analytics_queries.sql` in MySQL Workbench.

The schema contains separate monthly summary, category, sender, recipient and merchant aggregate tables. Optional budgets and savings-goal tables are for user-entered plans, not Google Pay source data. A future `transactions` table is present for a complete export only; the provided aggregate data does not populate it. The loader imports summary periods and latest-period detail; it does not invent or import plans.

## Power BI

Follow `powerbi/POWER_BI_SETUP.md`. Import local input CSVs, or connect to the local MySQL aggregate tables. The date slicer should use reporting month only. A transaction-date slicer requires a future, complete dated transaction export.

## Data model

- **MonthlySummary**: one row per source month, with reported income, expenses, counts, net cash flow and currency.
- **ExpenseCategories**: one row per month and category, with category amount and source-provided count.
- **IncomingSenders** and **OutgoingRecipients**: separate aggregate facts. Counts remain blank when not supplied.
- **MerchantSpending**: one row per named merchant and category. Amount remains null when missing.
- **DimMonth**: one row per reporting month. Current data has a single available month.
- **DimCategory**: unique category names, related to ExpenseCategories and MerchantSpending.
- **DimMerchant**, **DimRecipient**, and **DimSender**: optional distinct-name dimensions for the three entity facts; do not merge identities based on similar names alone.
- **DimDate**: daily date dimension for a future transaction ledger. The current monthly aggregates cannot join to exact days.

Use one-to-many, single-direction relationships from dimensions to facts. During import, add the summary's reporting month to the four entity aggregate tables. Do not join incoming senders and outgoing recipients into expense categories. A proper transaction fact and daily date dimension can be added when dated transaction records are available.

## Data interpretation

- Use the monthly summary as the authoritative overall income, expense, count and net cash flow.
- Category totals and counts do not fully reconcile to reported outgoing amounts/counts. The project surfaces, never plugs, those gaps.
- Incoming sender details are partial.
- Recipient amounts do not fully match the money-transfer category; cashback direction is ambiguous in the supplied notes.
- Merchant list and amounts are incomplete.
- Internal transfers may not be household consumption. Validate transfer purpose before interpreting it as spending.

## Portfolio and interview summary

**Why this project?** To turn a real-world, incomplete household-finance summary into an auditable analytics workflow rather than hide its data-quality limitations.

**What problem does it address?** It provides a clear view of reported cash flow, category totals, named counterparties and where the source information is incomplete.

**How was the data processed?** I represented the provided monthly and entity aggregates as separate datasets, retained missing fields, calculated category shares and reconciliation differences, and produced charts and JSON/CSV outputs using Pandas, NumPy and Matplotlib.

**How does Power BI fit?** Power BI connects to aggregate fact and dimension tables and uses DAX measures for the reported KPIs, category share and named merchant rankings.

**Main challenge?** The category amounts and counts, recipient details and monthly summary are not fully reconcilable, and transaction dates are missing. The analysis displays these issues instead of inventing records or silently balancing totals.

**Next improvement?** Use a complete, consented transaction export with date, direction, amount, reference, category and counterparty. Then add duplicate checks, true daily/monthly trends, transaction-level outlier analysis and date slicers.
