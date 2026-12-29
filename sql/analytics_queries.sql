USE household_finance;

-- Total income, expenses and net cash flow
SELECT
    SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) AS total_income,
    SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) AS total_expenses,
    SUM(amount) AS net_cash_flow
FROM transactions;

-- Monthly income, expenses and savings rate
SELECT
    month,
    SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) AS income,
    SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END) AS expenses,
    SUM(amount) AS net_cash_flow,
    ROUND(
        SUM(amount) / NULLIF(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) * 100,
        2
    ) AS savings_rate_percent
FROM transactions
GROUP BY month
ORDER BY month;

-- Category-wise spending
SELECT
    category,
    SUM(ABS(amount)) AS total_spend,
    COUNT(*) AS transaction_count,
    ROUND(AVG(ABS(amount)), 2) AS average_transaction
FROM transactions
WHERE amount < 0
GROUP BY category
ORDER BY total_spend DESC;

-- Latest month budget versus actual spending
SELECT
    b.category,
    b.budget_amount,
    COALESCE(SUM(CASE WHEN t.amount < 0 THEN ABS(t.amount) ELSE 0 END), 0) AS actual_spend,
    b.budget_amount -
        COALESCE(SUM(CASE WHEN t.amount < 0 THEN ABS(t.amount) ELSE 0 END), 0) AS remaining_budget
FROM budgets b
LEFT JOIN transactions t
    ON t.category = b.category
   AND t.month = b.month
WHERE b.month = '2026-12'
GROUP BY b.category, b.budget_amount
ORDER BY actual_spend DESC;

-- Savings goal progress
SELECT
    goal_name,
    target_amount,
    current_amount,
    ROUND(current_amount / target_amount * 100, 2) AS completion_percent,
    target_date
FROM savings_goals;
