CREATE DATABASE IF NOT EXISTS household_finance;
USE household_finance;

CREATE TABLE IF NOT EXISTS transactions (
    transaction_id VARCHAR(20) PRIMARY KEY,
    transaction_date DATE NOT NULL,
    account VARCHAR(50) NOT NULL,
    category VARCHAR(50) NOT NULL,
    description VARCHAR(255),
    transaction_type VARCHAR(30) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    month CHAR(7) GENERATED ALWAYS AS (DATE_FORMAT(transaction_date, '%Y-%m')) STORED,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS budgets (
    budget_id INT AUTO_INCREMENT PRIMARY KEY,
    month CHAR(7) NOT NULL,
    category VARCHAR(50) NOT NULL,
    budget_amount DECIMAL(12,2) NOT NULL,
    UNIQUE KEY unique_month_category (month, category)
);

CREATE TABLE IF NOT EXISTS savings_goals (
    goal_id INT AUTO_INCREMENT PRIMARY KEY,
    goal_name VARCHAR(100) NOT NULL,
    target_amount DECIMAL(12,2) NOT NULL,
    current_amount DECIMAL(12,2) NOT NULL,
    target_date DATE NOT NULL
);
