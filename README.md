# Household Finance Analytics

A data analytics project that transforms household financial data into meaningful insights using Python, Pandas, NumPy, MySQL, SQL and Power BI.

The project focuses on analysing income, expenses, spending patterns, monthly cash flow, budgets and savings goals through data processing and interactive visualisations.

## Project Overview

Household Finance Analytics helps users understand how money flows into and out of their household.

The project processes financial records, organises transactions into categories, calculates important financial metrics and presents the results through analytical reports and dashboards.

## Project Objectives

- Analyse household income and expenses.
- Understand category-wise spending patterns.
- Track monthly cash flow.
- Identify high-spending categories.
- Compare actual expenses against planned budgets.
- Monitor savings goals and financial progress.
- Build interactive dashboards for financial decision-making.

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Data processing and financial analysis |
| Pandas | Data cleaning and transformation |
| NumPy | Numerical calculations |
| MySQL | Structured financial data storage |
| SQL | Financial queries and analysis |
| Power BI | Interactive dashboards and KPIs |
| HTML | Dashboard structure |
| CSS | Dashboard styling |
| JavaScript | Dashboard interactions |

## Project Structure

```text
household-finance-analytics/
│
├── analytics/
│   ├── process_finances.py
│   └── load_mysql.py
│
├── data/
│   ├── household_transactions.csv
│   ├── budgets.csv
│   ├── savings_goals.csv
│   └── processed/
│
├── powerbi/
│   ├── Household_Finance_Theme.json
│   └── POWER_BI_SETUP.md
│
├── sql/
│   ├── schema.sql
│   └── analytics_queries.sql
│
├── index.html
├── styles.css
├── app.js
├── requirements.txt
└── README.md
```

## Features

### 1. Data Processing Using Python

- Load financial datasets using Pandas.
- Handle missing and invalid values.
- Remove duplicate transaction IDs.
- Standardise transaction categories.
- Separate income and expense records.
- Calculate monthly and category-wise summaries.
- Generate cleaned datasets for further analysis.

### 2. Financial Analysis

- Total household income.
- Total household expenses.
- Net monthly cash flow.
- Average transaction amount.
- Category-wise spending.
- Monthly spending trends.
- Savings rate.
- Budget variance.
- Savings goal progress.

### 3. MySQL Database Management

Store structured financial information using MySQL.

The database supports:
- Transaction records.
- Expense categories.
- Monthly budgets.
- Savings goals.

SQL queries are used to analyse income, expenses, category-wise spending and budget performance.

### 4. Power BI Dashboard

The Power BI dashboard provides an interactive overview of household finances.

**Key KPIs:**
- Total Income
- Total Expenses
- Net Cash Flow
- Total Transactions
- Savings Rate
- Budget Utilisation

**Visualisations:**
- Income vs Expenses
- Category-wise Expense Distribution
- Monthly Spending Trends
- Top Spending Categories
- Budget vs Actual Expenses
- Savings Goal Progress

**Interactive Filters:**
- Date
- Month
- Transaction Type
- Expense Category

### 5. Web Dashboard

An optional browser-based dashboard built using HTML, CSS and JavaScript for displaying financial summaries and visual insights.

## Installation and Setup

### Step 1: Clone the Repository

```bash
git clone https://github.com/KALI-2898AD/household-finance-analytics.git

cd household-finance-analytics
```

### Step 2: Create a Virtual Environment

```bash
python -m venv .venv
```

Activate it on Windows:

```bash
.venv\Scripts\activate
```

Activate it on Linux or macOS:

```bash
source .venv/bin/activate
```

### Step 3: Install Dependencies

```bash
pip install -r requirements.txt
```

### Step 4: Run Python Analysis

```bash
python analytics/process_finances.py
```

The processing script generates cleaned and aggregated datasets inside:

```text
data/processed/
```

## MySQL Setup

### Step 1: Create the Database

```bash
mysql -u root -p < sql/schema.sql
```

### Step 2: Configure Database Credentials

Set the following environment variables:

```text
MYSQL_HOST
MYSQL_PORT
MYSQL_USER
MYSQL_PASSWORD
MYSQL_DATABASE
```

### Step 3: Load Financial Data

```bash
python analytics/load_mysql.py
```

### Step 4: Run SQL Analysis

Open the following file in MySQL Workbench:

```text
sql/analytics_queries.sql
```

Execute the queries to analyse household financial performance.

## Power BI Setup

1. Open Microsoft Power BI Desktop.
2. Import the processed CSV datasets or connect to MySQL.
3. Create relationships between the relevant tables.
4. Create DAX measures for financial KPIs.
5. Build interactive charts and dashboards.
6. Apply the custom theme from:

```text
powerbi/Household_Finance_Theme.json
```

Refer to `powerbi/POWER_BI_SETUP.md` for detailed instructions.

## Expected Analytical Insights

The project is designed to provide insights into:

- Monthly income and expenditure.
- Net cash flow and savings performance.
- Highest spending categories.
- Frequent payment recipients.
- Spending behaviour over time.
- Budget overruns.
- Savings goal progress.

Actual results depend on the completeness and accuracy of the supplied financial records.

## Data Quality and Limitations

- Financial records are cleaned before analysis.
- Missing values and invalid records are handled during processing.
- Duplicate transaction IDs are removed where identifiers are available.
- Income and expenses are classified separately.
- Summary-level financial data should not be treated as individual transaction records.
- Missing transaction details are not fabricated.

## Future Enhancements

- Automated bank statement imports.
- Monthly budget recommendations.
- Expense prediction using Machine Learning.
- Financial anomaly detection.
- Automated savings recommendations.
- More advanced interactive dashboards.

## Author

**Karthik Reddy**

GitHub: https://github.com/KALI-2898AD

Project: Household Finance Analytics

## Conclusion

Household Finance Analytics demonstrates how Python, SQL, MySQL and Power BI can be integrated to transform financial records into meaningful analytical insights.

The project combines data cleaning, database management, financial analysis and visualisation to support better household financial management.
