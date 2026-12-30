CREATE DATABASE IF NOT EXISTS household_finance;
USE household_finance;

-- This project receives aggregate summaries, not individual transaction rows.
CREATE TABLE IF NOT EXISTS monthly_summary (
    report_month CHAR(7) PRIMARY KEY,
    currency CHAR(3) NOT NULL,
    total_transactions INT NOT NULL,
    incoming_amount DECIMAL(14,2) NOT NULL,
    incoming_count INT NOT NULL,
    outgoing_amount DECIMAL(14,2) NOT NULL,
    outgoing_count INT NOT NULL,
    net_cash_flow DECIMAL(14,2) NOT NULL,
    source_label VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS expense_categories (
    report_month CHAR(7) NOT NULL,
    category VARCHAR(100) NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    transaction_count INT NOT NULL,
    PRIMARY KEY (report_month, category),
    FOREIGN KEY (report_month) REFERENCES monthly_summary(report_month)
);

CREATE TABLE IF NOT EXISTS outgoing_recipients (
    report_month CHAR(7) NOT NULL,
    recipient VARCHAR(150) NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    transaction_count INT NULL,
    details_status VARCHAR(100) NOT NULL,
    PRIMARY KEY (report_month, recipient),
    FOREIGN KEY (report_month) REFERENCES monthly_summary(report_month)
);

CREATE TABLE IF NOT EXISTS incoming_senders (
    report_month CHAR(7) NOT NULL,
    sender VARCHAR(150) NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    transaction_count INT NULL,
    details_status VARCHAR(100) NOT NULL,
    PRIMARY KEY (report_month, sender),
    FOREIGN KEY (report_month) REFERENCES monthly_summary(report_month)
);

CREATE TABLE IF NOT EXISTS merchant_spending (
    report_month CHAR(7) NOT NULL,
    merchant VARCHAR(150) NOT NULL,
    category VARCHAR(100) NOT NULL,
    amount DECIMAL(14,2) NULL,
    amount_status VARCHAR(100) NOT NULL,
    notes VARCHAR(255) NULL,
    PRIMARY KEY (report_month, merchant),
    FOREIGN KEY (report_month) REFERENCES monthly_summary(report_month)
);

-- User-authored plans; these values are not part of the Google Pay source data.
CREATE TABLE IF NOT EXISTS budgets (
    report_month CHAR(7) NOT NULL,
    category VARCHAR(100) NOT NULL,
    budget_amount DECIMAL(14,2) NOT NULL,
    PRIMARY KEY (report_month, category)
);

CREATE TABLE IF NOT EXISTS savings_goals (
    goal_id BIGINT AUTO_INCREMENT PRIMARY KEY,
    goal_name VARCHAR(100) NOT NULL,
    target_amount DECIMAL(14,2) NOT NULL,
    current_amount DECIMAL(14,2) NOT NULL,
    target_date DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- For a future complete export only: do not populate this from the current aggregates.
CREATE TABLE IF NOT EXISTS transactions (
    transaction_id VARCHAR(100) PRIMARY KEY,
    transaction_date DATE NOT NULL,
    direction ENUM('income', 'expense') NOT NULL,
    amount DECIMAL(14,2) NOT NULL,
    category VARCHAR(100),
    merchant_or_recipient VARCHAR(150),
    source VARCHAR(50) NOT NULL,
    notes VARCHAR(255)
);
