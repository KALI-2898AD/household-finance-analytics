USE household_finance;

-- Reported top-line monthly figures. Incoming and outgoing remain separate.
SELECT
    report_month,
    currency,
    incoming_amount AS total_income,
    outgoing_amount AS total_expenses,
    net_cash_flow,
    total_transactions,
    incoming_count,
    outgoing_count
FROM monthly_summary;

-- Category-listed spending share uses only the listed category subtotal.
-- It is intentionally not forced to sum to 100% of reported expenses.
SELECT
    category,
    amount,
    transaction_count,
    ROUND(amount / NULLIF(SUM(amount) OVER (PARTITION BY report_month), 0) * 100, 2)
        AS share_of_listed_categories_pct
FROM expense_categories
WHERE report_month = '2026-11'
ORDER BY amount DESC;

-- Explicit category amount and count reconciliation.
SELECT
    s.report_month,
    s.outgoing_amount AS reported_expenses,
    COALESCE(SUM(c.amount), 0) AS listed_category_expenses,
    s.outgoing_amount - COALESCE(SUM(c.amount), 0) AS unreconciled_amount,
    s.outgoing_count AS reported_outgoing_count,
    COALESCE(SUM(c.transaction_count), 0) AS listed_category_count,
    s.outgoing_count - COALESCE(SUM(c.transaction_count), 0) AS unlisted_category_count
FROM monthly_summary s
LEFT JOIN expense_categories c ON c.report_month = s.report_month
GROUP BY s.report_month, s.outgoing_amount, s.outgoing_count;

-- Identified incoming sender amounts. This is a partial list in the supplied report.
SELECT sender, amount, transaction_count
FROM incoming_senders
WHERE report_month = '2026-11'
ORDER BY amount DESC;

-- Top 10 listed outgoing recipients. Counts may be NULL in source data.
SELECT recipient, amount, transaction_count, details_status
FROM outgoing_recipients
WHERE report_month = '2026-11'
ORDER BY amount DESC
LIMIT 10;

-- Category frequency; this does not cover every reported outgoing payment.
SELECT category, transaction_count, amount
FROM expense_categories
WHERE report_month = '2026-11'
ORDER BY transaction_count DESC, amount DESC;

-- Known merchant amounts only; NULL means the amount was not provided.
SELECT merchant, category, amount, amount_status
FROM merchant_spending
WHERE report_month = '2026-11'
ORDER BY amount DESC;

-- Top 10 merchants with disclosed amounts only.
SELECT merchant, category, amount
FROM merchant_spending
WHERE report_month = '2026-11' AND amount IS NOT NULL
ORDER BY amount DESC
LIMIT 10;

-- User-entered budget versus listed category actuals.
-- Actuals are incomplete while the category-to-summary gap is unresolved.
SELECT
    b.report_month,
    b.category,
    b.budget_amount,
    c.amount AS listed_category_actual,
    b.budget_amount - c.amount AS plan_remaining
FROM budgets b
LEFT JOIN expense_categories c
    ON c.report_month = b.report_month
   AND c.category = b.category
ORDER BY b.report_month DESC, b.category;

-- User-entered savings goal progress; no goal values are inferred from transactions.
SELECT
    goal_name,
    target_amount,
    current_amount,
    ROUND(current_amount / NULLIF(target_amount, 0) * 100, 2) AS progress_pct,
    target_date
FROM savings_goals
ORDER BY goal_name;
