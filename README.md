# Household Finance Analytics

A complete household finance analytics project for analysing income, expenses, budgets, monthly trends and savings goals.

## Project objective

The project converts household transaction records into cleaned data and meaningful financial insights. It helps users understand spending patterns, identify overspending, compare actual spending with budgets and track savings.

## Technology stack

- **Python**: Data loading and analysis
- **Pandas**: Cleaning and transforming datasets
- **NumPy**: Numerical calculations
- **MySQL**: Structured transaction storage
- **SQL**: Income, expense, category, budget and savings analysis
- **Power BI**: Interactive dashboards and KPIs
- **HTML/CSS/JavaScript**: Optional browser dashboard

## Project structure

```text
household-finance-analytics/
├── analytics/
│   ├── process_finances.py
│   └── load_mysql.py
├── data/
│   ├── household_transactions.csv
│   ├── budgets.csv
│   ├── savings_goals.csv
│   └── processed/
├── powerbi/
│   ├── Household_Finance_Theme.json
│   └── POWER_BI_SETUP.md
├── sql/
│   ├── schema.sql
│   └── analytics_queries.sql
├── index.html
├── styles.css
└── app.js
```

## Run the Python analysis

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python analytics/process_finances.py
```

The script:

1. Reads household transaction records.
2. Handles missing values and invalid formats.
3. Removes duplicate transaction IDs.
4. Normalizes positive income and negative expense amounts.
5. Calculates monthly and category summaries.
6. Generates Power BI-ready CSV files in `data/processed/`.

## Load data into MySQL

```bash
mysql -u root -p < sql/schema.sql
export MYSQL_PASSWORD="your_password"
python analytics/load_mysql.py
```

Optional environment variables:

```text
MYSQL_HOST
MYSQL_PORT
MYSQL_USER
MYSQL_PASSWORD
MYSQL_DATABASE
```

Run `sql/analytics_queries.sql` in MySQL Workbench for SQL-based income, expense, category and budget analysis.

## Power BI

Follow `powerbi/POWER_BI_SETUP.md`. Import the processed CSV files or connect directly to MySQL.

## Key insights

- Total household income and expenses
- Net monthly cash flow
- Savings rate
- Category-wise spending
- Budget variance
- Savings goal progress
- Spending trends over time
