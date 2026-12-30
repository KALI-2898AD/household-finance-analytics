const FILES = {
  summary: 'reporting_summary.csv',
  categories: 'expense_categories.csv',
  outgoing: 'outgoing_recipients.csv',
  incoming: 'incoming_senders.csv',
  merchants: 'merchant_spending.csv',
};

const STORAGE_KEY = 'hearth-finance-dashboard-v2';
const state = { data: null, view: 'overview', category: '', query: '', budgets: [], goals: [] };
const root = document.getElementById('viewRoot');
const money = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(Number(value) || 0);
const number = (value) => new Intl.NumberFormat('en-IN').format(Number(value) || 0);
const pct = (value) => `${Number(value || 0).toFixed(1)}%`;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') {
      field += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(field);
      field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  if (!rows.length) return [];
  const headers = rows.shift().map((header) => header.trim());
  return rows.map((cells) => Object.fromEntries(headers.map((header, index) => [
    header, (cells[index] ?? '').trim(),
  ])));
}

function requiredNumber(value, label) {
  if (value === '' || !Number.isFinite(Number(value))) throw new Error(`${label} must be a valid number.`);
  return Number(value);
}

function optionalNumber(value, label) {
  if (value === '') return null;
  return requiredNumber(value, label);
}

function normalizeData(inputs) {
  if (!inputs.summary.length) throw new Error('The reporting summary CSV has no data row.');
  const summaries = inputs.summary.map((summaryRow) => ({
    report_month: summaryRow.report_month,
    currency: summaryRow.currency,
    total_transactions: requiredNumber(summaryRow.total_transactions, 'Total transactions'),
    incoming_amount: requiredNumber(summaryRow.incoming_amount, 'Incoming amount'),
    incoming_count: requiredNumber(summaryRow.incoming_count, 'Incoming count'),
    outgoing_amount: requiredNumber(summaryRow.outgoing_amount, 'Outgoing amount'),
    outgoing_count: requiredNumber(summaryRow.outgoing_count, 'Outgoing count'),
    net_cash_flow: requiredNumber(summaryRow.net_cash_flow, 'Net cash flow'),
  })).sort((a, b) => a.report_month.localeCompare(b.report_month));
  const summary = summaries[summaries.length - 1];
  const categories = inputs.categories.map((row) => ({
    category: row.category,
    amount: requiredNumber(row.amount, `Amount for category "${row.category}"`),
    transaction_count: requiredNumber(row.transaction_count, `Count for category "${row.category}"`),
  }));
  const outgoing = inputs.outgoing.map((row) => ({
    recipient: row.recipient,
    amount: requiredNumber(row.amount, `Amount for recipient "${row.recipient}"`),
    transaction_count: optionalNumber(row.transaction_count, `Count for recipient "${row.recipient}"`),
    details_status: row.details_status,
  }));
  const incoming = inputs.incoming.map((row) => ({
    sender: row.sender,
    amount: requiredNumber(row.amount, `Amount for sender "${row.sender}"`),
    transaction_count: optionalNumber(row.transaction_count, `Count for sender "${row.sender}"`),
    details_status: row.details_status,
  }));
  const merchants = inputs.merchants.map((row) => ({
    merchant: row.merchant,
    category: row.category,
    amount: optionalNumber(row.amount, `Amount for merchant "${row.merchant}"`),
    amount_status: row.amount_status,
    notes: row.notes,
  }));
  const data = { summary, summaries, categories, outgoing, incoming, merchants };
  validateData(data);
  return data;
}

function validateData(data) {
  if (!data.summary || typeof data.summary !== 'object') {
    throw new Error('Missing monthly summary data.');
  }
  if (!Array.isArray(data.summaries) || !data.summaries.length) {
    throw new Error('At least one monthly summary is required.');
  }
  for (const key of ['categories', 'outgoing', 'incoming', 'merchants']) {
    if (!Array.isArray(data[key])) throw new Error(`Missing ${key} dataset.`);
    if (!data[key].length) throw new Error(`${key} CSV must contain at least one data row.`);
  }
  const months = new Set();
  for (const summary of data.summaries) {
    if (!/^\d{4}-\d{2}$/.test(summary.report_month) || summary.currency !== 'INR') {
      throw new Error('Every summary must use a YYYY-MM month and INR currency.');
    }
    if (months.has(summary.report_month)) throw new Error(`Duplicate monthly summary: ${summary.report_month}.`);
    months.add(summary.report_month);
    for (const field of ['total_transactions', 'incoming_count', 'outgoing_count']) {
      if (!Number.isInteger(summary[field]) || summary[field] < 0) {
        throw new Error(`${field} must be a non-negative whole number.`);
      }
    }
    if (Math.abs(summary.net_cash_flow - (summary.incoming_amount - summary.outgoing_amount)) > 0.01) {
      throw new Error(`Net cash flow for ${summary.report_month} must equal income minus expenses.`);
    }
    if (summary.total_transactions !== summary.incoming_count + summary.outgoing_count) {
      throw new Error(`Transaction counts for ${summary.report_month} do not add up.`);
    }
  }
  for (const row of data.categories) {
    if (!row.category || row.amount < 0 || !Number.isInteger(row.transaction_count) || row.transaction_count < 0) {
      throw new Error('Category names, non-negative amounts and whole transaction counts are required.');
    }
  }
}

async function loadFiles(fileList) {
  const supplied = new Map([...fileList].map((file) => [file.name, file]));
  const missing = Object.values(FILES).filter((name) => !supplied.has(name));
  if (missing.length) {
    throw new Error(`Select all five CSV files together. Missing: ${missing.join(', ')}`);
  }
  const inputs = {};
  for (const [key, filename] of Object.entries(FILES)) {
    inputs[key] = parseCsv(await supplied.get(filename).text());
  }
  state.data = normalizeData(inputs);
  saveLocalState();
  render();
}

function saveLocalState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      data: state.data,
      budgets: state.budgets,
      goals: state.goals,
    }));
    document.getElementById('clearLocalData').hidden = false;
  } catch {
    root.insertAdjacentHTML('afterbegin', '<div class="callout warning">Browser storage is unavailable or full. Your current session still works, but the data will need to be loaded again after refreshing.</div>');
  }
}

function restoreLocalState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return;
    const parsed = JSON.parse(stored);
    if (parsed.data) {
      validateData(parsed.data);
      state.data = parsed.data;
    }
    state.budgets = Array.isArray(parsed.budgets) ? parsed.budgets : [];
    state.goals = Array.isArray(parsed.goals) ? parsed.goals : [];
    document.getElementById('clearLocalData').hidden = false;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function share(value, total) {
  return total ? value / total * 100 : 0;
}

function reportMonthLabel(reportMonth) {
  const [year, month] = reportMonth.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' })
    .format(new Date(year, month - 1, 1));
}

function categoryTotal(data) {
  return data.categories.reduce((total, row) => total + row.amount, 0);
}

function barRows(rows, labelKey, valueKey, denominator, countKey, limit = rows.length) {
  const max = Math.max(...rows.map((row) => row[valueKey] || 0), 1);
  return rows.slice(0, limit).map((row) => {
    const value = Number(row[valueKey]) || 0;
    const count = countKey ? `<span class="muted">${number(row[countKey])} tx</span>` : '';
    return `<div class="bar-row">
      <span class="bar-name" title="${esc(row[labelKey])}">${esc(row[labelKey])}</span>
      <span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.max(1, value / max * 100)}%"></span></span>
      <span class="bar-value">${money(value)} ${denominator ? `<span class="muted">· ${pct(share(value, denominator))}</span>` : ''} ${count}</span>
    </div>`;
  }).join('');
}

function metric(label, value, note, tone = '') {
  return `<article class="metric-card"><div class="metric-label">${esc(label)}</div>
    <div class="metric-value">${esc(value)}</div><div class="metric-foot ${tone}">${esc(note)}</div></article>`;
}

function panel(title, subtitle, content, tag = '') {
  return `<section class="panel"><div class="panel-header"><div><h2 class="panel-title">${esc(title)}</h2>
    <p class="panel-subtitle">${esc(subtitle)}</p></div>${tag ? `<span class="panel-tag">${esc(tag)}</span>` : ''}</div>${content}</section>`;
}

function makeTable(headers, rows, emptyMessage = 'No rows match this filter.') {
  if (!rows.length) return `<div class="empty-state"><strong>No matching data</strong><p>${esc(emptyMessage)}</p></div>`;
  return `<div class="table-wrap"><table><thead><tr>${headers.map((header) => `<th>${esc(header)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((cell, index) => `<td class="${index === row.length - 1 ? 'amount' : ''}">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function overviewView(data) {
  const s = data.summary;
  const classified = categoryTotal(data);
  const average = (s.incoming_amount + s.outgoing_amount) / s.total_transactions;
  const highest = [...data.categories].sort((a, b) => b.amount - a.amount)[0];
  const mostFrequent = [...data.categories].sort((a, b) => b.transaction_count - a.transaction_count)[0];
  const maximumFlow = Math.max(s.incoming_amount, s.outgoing_amount, 1);
  const incomingBarHeight = Math.max(8, s.incoming_amount / maximumFlow * 100);
  const outgoingBarHeight = Math.max(8, s.outgoing_amount / maximumFlow * 100);
  const categoryContent = `<div class="bar-list">${barRows([...data.categories].sort((a, b) => b.amount - a.amount), 'category', 'amount', classified, null, 6)}</div>
    <div class="bar-foot"><span>Share is of the ${money(classified)} category-listed subtotal</span><span>${data.categories.length} categories</span></div>`;
  const flowNote = s.net_cash_flow < 0
    ? 'Reported expenses exceed incoming payments for this month.'
    : 'Reported incoming payments exceed expenses for this month.';
  const flowContent = `<div class="cash-flow-bars">
      <div class="cash-bar-wrap"><span class="cash-amount">${money(s.incoming_amount)}</span><div class="cash-bar" style="height:${incomingBarHeight}%"></div><span class="cash-label">Incoming · ${s.incoming_count}</span></div>
      <div class="cash-bar-wrap"><span class="cash-amount">${money(s.outgoing_amount)}</span><div class="cash-bar outgoing" style="height:${outgoingBarHeight}%"></div><span class="cash-label">Outgoing · ${s.outgoing_count}</span></div>
    </div><div class="callout ${s.net_cash_flow < 0 ? 'danger' : ''}"><strong>Net cash flow ${money(s.net_cash_flow)}.</strong> ${flowNote}</div>`;
  const reconciliation = `<div class="callout warning"><strong>Reconciliation gap: ${money(s.outgoing_amount - classified)}.</strong> Category-listed expenses total ${money(classified)} and do not reconcile to the reported ${money(s.outgoing_amount)} outgoing total.</div>`;
  return `<section class="summary-grid">
      ${metric('Total income', money(s.incoming_amount), `${number(s.incoming_count)} incoming payments`, 'positive')}
      ${metric('Total expenses', money(s.outgoing_amount), `${number(s.outgoing_count)} outgoing payments`, 'negative')}
      ${metric('Net cash flow', money(s.net_cash_flow), 'Income minus reported expenses', 'negative')}
      ${metric('Total transactions', number(s.total_transactions), `${s.report_month} · aggregate report`)}
      ${metric('Average transaction value', money(average), `Gross incoming + outgoing ÷ ${number(s.total_transactions)}`)}
      ${metric('Highest listed category', highest.category, `${money(highest.amount)} · ${pct(share(highest.amount, classified))} of listed categories`)}
      ${metric('Most frequent category', mostFrequent.category, `${number(mostFrequent.transaction_count)} listed payments`)}
      ${metric('Named incoming sources', number(data.incoming.length), 'Partial sender list; not all 41 credits')}
    </section>
    <section class="content-grid">
      ${panel('Income vs expenses', 'One monthly aggregate · no daily dates were supplied', flowContent, reportMonthLabel(s.report_month).toUpperCase())}
      ${panel('Largest listed categories', 'Ranked by the reported category amounts', categoryContent, 'TOP 6')}
      ${panel('Reconciliation check', 'Reported totals are preserved as supplied', reconciliation + `<p class="panel-subtitle">Listed category counts: ${number(data.categories.reduce((sum, row) => sum + row.transaction_count, 0))} vs ${number(s.outgoing_count)} reported outgoing payments.</p>`, 'REVIEW')}
      ${panel('Coverage', 'What this dataset can and cannot show', `<div class="quality-list">
        <div class="quality-item"><strong>Available: monthly totals and entity summaries</strong><p>Category, named recipient, incoming sender and selected merchant aggregates are provided.</p></div>
        <div class="quality-item"><strong>Not available: transaction ledger</strong><p>No per-payment dates, complete sender list, or complete merchant amounts. Do not interpret aggregate rows as individual transactions.</p></div>
      </div>`, 'AGGREGATE ONLY')}
    </section>`;
}

function expensesView(data) {
  const categories = [...data.categories].sort((a, b) => b.amount - a.amount);
  const categorySum = categoryTotal(data);
  const visibleCategories = state.category
    ? categories.filter((row) => row.category === state.category)
    : categories;
  const query = state.query.toLowerCase();
  const merchants = [...data.merchants]
    .filter((row) => !state.category || row.category === state.category)
    .filter((row) => !query || row.merchant.toLowerCase().includes(query) || row.category.toLowerCase().includes(query))
    .filter((row) => row.amount !== null)
    .sort((a, b) => b.amount - a.amount);
  const recipients = [...data.outgoing]
    .filter((row) => !query || row.recipient.toLowerCase().includes(query))
    .sort((a, b) => b.amount - a.amount).slice(0, 10);
  const senders = [...data.incoming]
    .filter((row) => !query || row.sender.toLowerCase().includes(query))
    .sort((a, b) => b.amount - a.amount);
  const knownMerchantSpend = data.merchants
    .filter((row) => row.amount !== null)
    .reduce((sum, row) => sum + row.amount, 0);
  const categoryRows = visibleCategories.map((row) => [
    `<strong>${esc(row.category)}</strong>`,
    money(row.amount),
    pct(share(row.amount, categorySum)),
    pct(share(row.amount, data.summary.outgoing_amount)),
    number(row.transaction_count),
  ]);
  const merchantRows = merchants.slice(0, 10).map((row) => [
    esc(row.merchant), esc(row.category), money(row.amount),
  ]);
  const recipientRows = recipients.map((row) => [
    esc(row.recipient), money(row.amount),
    row.transaction_count === null ? '<span class="muted">Not specified</span>' : number(row.transaction_count),
  ]);
  const senderRows = senders.map((row) => [
    esc(row.sender), money(row.amount),
    row.transaction_count === null ? '<span class="muted">Not specified</span>' : number(row.transaction_count),
  ]);
  const frequentCategory = [...data.categories].sort((a, b) => b.transaction_count - a.transaction_count)[0];
  return `<section class="summary-grid">
      ${metric('Classified expenses', money(categorySum), `${data.categories.length} categories; partial against total expenses`)}
      ${metric('Largest category', categories[0].category, money(categories[0].amount))}
      ${metric('Most frequent category', frequentCategory.category, `${number(frequentCategory.transaction_count)} listed payments`)}
      ${metric('Known merchant spend', money(knownMerchantSpend), 'Disclosed merchant amounts only')}
    </section>
    <div class="callout warning"><strong>Category amounts do not fully reconcile.</strong> Listed category amounts are ${money(categorySum)} versus ${money(data.summary.outgoing_amount)} reported expenses. The difference is not assigned to a category.</div>
    <div class="filters"><label for="categoryFilter" class="metric-label">Category</label>
      <select id="categoryFilter"><option value="">All categories</option>${categories.map((row) => `<option ${state.category === row.category ? 'selected' : ''}>${esc(row.category)}</option>`).join('')}</select>
      <input id="entitySearch" type="search" value="${esc(state.query)}" placeholder="Search merchant, recipient or sender" aria-label="Search expense entities">
    </div>
    <section class="content-grid">
      ${panel('Category analysis', 'Share of listed subtotal differs from share of reported expenses.', makeTable(['Category', 'Amount', 'Share listed', 'Share reported', 'Count'], categoryRows), `${visibleCategories.length} CATEGORIES`)}
      ${panel('Top named merchants', 'Only merchants with a supplied amount can be ranked.', makeTable(['Merchant', 'Category', 'Known amount'], merchantRows), 'DISCLOSED AMOUNTS')}
      ${panel('Top outgoing recipients', 'Aggregate recipient totals; not individual transaction rows.', makeTable(['Recipient', 'Amount', 'Count'], recipientRows), 'TOP 10')}
      ${panel('Incoming sources', 'Partial identified sender list; incoming transfers are not expenses.', makeTable(['Sender', 'Amount', 'Count'], senderRows), 'PARTIAL')}
    </section>`;
}

function trendsView(data) {
  const summaries = data.summaries;
  const maxFlow = Math.max(...summaries.flatMap((row) => [row.incoming_amount, row.outgoing_amount]), 1);
  const bars = summaries.map((row) => `<article class="trend-month">
    <div class="trend-month-title">${esc(reportMonthLabel(row.report_month))}</div>
    <div class="trend-pair">
      <div class="trend-column">
        <div class="trend-bar income" style="height:${Math.max(4, row.incoming_amount / maxFlow * 100)}%" title="Income ${money(row.incoming_amount)}"></div>
        <span>${money(row.incoming_amount)}</span><small>Income</small>
      </div>
      <div class="trend-column">
        <div class="trend-bar expense" style="height:${Math.max(4, row.outgoing_amount / maxFlow * 100)}%" title="Expenses ${money(row.outgoing_amount)}"></div>
        <span>${money(row.outgoing_amount)}</span><small>Expenses</small>
      </div>
    </div>
    <strong class="${row.net_cash_flow < 0 ? 'negative-text' : 'positive-text'}">Net ${money(row.net_cash_flow)}</strong>
  </article>`).join('');
  const rows = [...summaries].reverse().map((row) => [
    reportMonthLabel(row.report_month), money(row.incoming_amount), money(row.outgoing_amount),
    money(row.net_cash_flow), number(row.total_transactions),
  ]);
  const compared = summaries.length > 1;
  return `<section class="summary-grid">
      ${metric('Periods loaded', number(summaries.length), compared ? 'Monthly summary rows provided' : 'One month only; comparison needs more data')}
      ${metric('Current period income', money(data.summary.incoming_amount), reportMonthLabel(data.summary.report_month))}
      ${metric('Current period expenses', money(data.summary.outgoing_amount), reportMonthLabel(data.summary.report_month))}
      ${metric('Current period net', money(data.summary.net_cash_flow), compared ? 'Latest available summary' : 'One-month snapshot')}
    </section>
    ${compared
      ? panel('Monthly income vs expenses', 'Top-line monthly summaries only; category detail is available for the latest period.', `<div class="trend-chart">${bars}</div>`, `${summaries.length} MONTHS`)
      : panel('Monthly cash flow snapshot', 'There is only one monthly summary in the supplied report. No trend or previous-period change can be calculated yet.', `<div class="single-period">
          <div class="single-period-stat"><span>Income</span><strong>${money(data.summary.incoming_amount)}</strong></div>
          <div class="single-period-stat"><span>Expenses</span><strong>${money(data.summary.outgoing_amount)}</strong></div>
          <div class="single-period-stat"><span>Net flow</span><strong class="${data.summary.net_cash_flow < 0 ? 'negative-text' : 'positive-text'}">${money(data.summary.net_cash_flow)}</strong></div>
        </div><div class="callout warning"><strong>Comparison is waiting on more months.</strong> To activate trend comparison, add extra monthly rows to <code>reporting_summary.csv</code> and load it with the other four latest-period files. Do not copy or estimate a month.</div>`, '1 MONTH')}
    ${panel('Monthly summary table', 'Reported totals by month; does not imply daily transaction dates.', makeTable(['Month', 'Income', 'Expenses', 'Net cash flow', 'Transactions'], rows), 'SUMMARY')}`;
}

function budgetView(data) {
  const month = data.summary.report_month;
  const current = state.budgets.filter((item) => item.month === month);
  const actualByCategory = new Map(data.categories.map((row) => [row.category, row.amount]));
  const planned = current.reduce((sum, item) => sum + item.amount, 0);
  const coveredPlans = current.filter((item) => actualByCategory.has(item.category));
  const actual = coveredPlans.reduce((sum, item) => sum + actualByCategory.get(item.category), 0);
  const coveredBudget = coveredPlans.reduce((sum, item) => sum + item.amount, 0);
  const actualRows = current.map((item) => {
    const hasActual = actualByCategory.has(item.category);
    const spent = actualByCategory.get(item.category) || 0;
    const remaining = item.amount - spent;
    const width = item.amount > 0 ? Math.min(100, spent / item.amount * 100) : 0;
    return `<article class="budget-row-card">
      <div class="budget-row-heading"><strong>${esc(item.category)}</strong><span>${hasActual ? `${money(spent)} / ${money(item.amount)}` : `Actual unavailable / ${money(item.amount)}`}</span></div>
      <div class="budget-track"><span style="width:${hasActual ? width : 0}%;${spent > item.amount ? 'background:#c96e5b' : ''}"></span></div>
      <div class="budget-row-foot"><span>${!hasActual ? 'No source actual for this category' : spent > item.amount ? `Over plan by ${money(Math.abs(remaining))}` : `${money(remaining)} remaining`}</span>
      <button class="remove-button" type="button" data-remove-budget="${esc(item.id)}" aria-label="Remove ${esc(item.category)} budget">Remove</button></div>
    </article>`;
  }).join('');
  const categories = data.categories.map((row) => row.category);
  return `<section class="summary-grid">
      ${metric('Planned total', money(planned), `${reportMonthLabel(month)} · your local plan`)}
      ${metric('Actual in matched categories', money(actual), `${coveredPlans.length} plans have a category amount`)}
      ${metric('Remaining in matched plans', money(coveredBudget - actual), actual > coveredBudget ? 'Over matched plans' : 'Unmatched plans excluded', actual > coveredBudget ? 'negative' : '')}
      ${metric('Categories planned', number(current.length), 'Plans stored only in this browser')}
    </section>
    <div class="callout warning"><strong>Budget plans are not in your source data.</strong> Enter your own limits below. Actuals are category aggregates only and exclude the unreconciled ${money(data.summary.outgoing_amount - categoryTotal(data))}; categories absent from the source show actual unavailable.</div>
    ${panel('Add or update a category plan', 'Plans are saved locally in this browser. Saving replaces the same month/category plan.', `<form id="budgetForm" class="entry-form">
        <label>Category<input name="category" list="budgetCategories" maxlength="100" placeholder="Choose or enter a category" required><datalist id="budgetCategories">${categories.map((name) => `<option value="${esc(name)}"></option>`).join('')}</datalist></label>
        <label>Monthly limit (₹)<input name="amount" type="number" min="0.01" step="0.01" placeholder="Enter your limit" required></label>
        <button class="button secondary-button" type="submit">Save budget</button>
      </form>`, 'USER-ENTERED')}
    ${panel('Budget vs actual', 'Only categories with a budget entered appear here.', current.length ? `<div class="budget-list">${actualRows}</div>` : `<div class="empty-state"><strong>No budget plans yet</strong><p>Add your own monthly category limits. Nothing is assumed from this one-month summary.</p></div>`, 'MONTH VIEW')}`;
}

function goalsView() {
  const rows = state.goals.map((goal) => {
    const percent = goal.target > 0 ? Math.min(100, goal.saved / goal.target * 100) : 0;
    return `<article class="goal-card">
      <div class="goal-card-top"><div><h3>${esc(goal.name)}</h3><span>${money(goal.saved)} saved of ${money(goal.target)}</span></div>
        <div class="goal-actions"><button class="remove-button" type="button" data-edit-goal="${esc(goal.id)}" aria-label="Edit ${esc(goal.name)} goal">Edit</button>
        <button class="remove-button" type="button" data-remove-goal="${esc(goal.id)}" aria-label="Remove ${esc(goal.name)} goal">Remove</button></div></div>
      <div class="budget-track goal-track"><span style="width:${percent}%"></span></div>
      <div class="goal-card-foot"><strong>${pct(percent)} complete</strong>${goal.date ? `<span>Target ${esc(goal.date)}</span>` : '<span>No target date set</span>'}</div>
    </article>`;
  }).join('');
  const totalTarget = state.goals.reduce((sum, goal) => sum + goal.target, 0);
  const totalSaved = state.goals.reduce((sum, goal) => sum + goal.saved, 0);
  return `<section class="summary-grid">
      ${metric('Savings goals', number(state.goals.length), 'Goals you entered locally')}
      ${metric('Combined target', money(totalTarget), 'Not inferred from transaction data')}
      ${metric('Combined saved', money(totalSaved), 'User-entered amount')}
      ${metric('Combined progress', totalTarget ? pct(totalSaved / totalTarget * 100) : '—', totalTarget ? 'Across entered goals' : 'Add a goal to start')}
    </section>
    <div class="callout warning"><strong>Savings goal values are not in the supplied Google Pay report.</strong> Enter your target and current saved amount; the dashboard does not estimate savings from cash flow.</div>
    ${panel('Create a savings goal', 'Optional target date; data is stored in this browser only.', `<form id="goalForm" class="entry-form goal-form">
      <input name="id" type="hidden">
      <label>Goal name<input name="name" maxlength="60" placeholder="e.g. Emergency fund" required></label>
      <label>Target amount (₹)<input name="target" type="number" min="0.01" step="0.01" required></label>
      <label>Already saved (₹)<input name="saved" type="number" min="0" step="0.01" value="0" required></label>
      <label>Target date <span class="optional">(optional)</span><input name="date" type="date"></label>
      <button class="button secondary-button" type="submit">Add goal</button>
    </form>`, 'USER-ENTERED')}
    ${panel('Goal progress', 'Progress is calculated only from values you entered.', state.goals.length ? `<div class="goals-list">${rows}</div>` : `<div class="empty-state"><strong>No savings goals yet</strong><p>Add a goal to track progress. This report does not include savings account balances or targets.</p></div>`, 'LOCAL ONLY')}`;
}

function qualityView(data) {
  const listed = categoryTotal(data);
  const listedCounts = data.categories.reduce((sum, row) => sum + row.transaction_count, 0);
  const senders = data.incoming.reduce((sum, row) => sum + row.amount, 0);
  const recipients = data.outgoing.reduce((sum, row) => sum + row.amount, 0);
  const transferCategory = data.categories.find((row) => row.category.startsWith('Money Transfers'))?.amount || 0;
  const missingMerchants = data.merchants.filter((row) => row.amount === null).length;
  const issues = [
    ['Expense amount reconciliation', `Category amounts sum to ${money(listed)}; reported outgoing total is ${money(data.summary.outgoing_amount)}. Unreconciled difference: ${money(data.summary.outgoing_amount - listed)}. Both source figures are preserved.`],
    ['Expense count coverage', `Listed category counts sum to ${number(listedCounts)}; the summary reports ${number(data.summary.outgoing_count)} outgoing payments. ${number(data.summary.outgoing_count - listedCounts)} counts are not represented in the category list.`],
    ['Incoming source coverage', `Identified sender rows sum to ${money(senders)} of ${money(data.summary.incoming_amount)} incoming. Remaining amount not itemized: ${money(data.summary.incoming_amount - senders)}. The sender list is explicitly partial.`],
    ['Recipient/category mismatch', `Listed recipient rows sum to ${money(recipients)}; the Money Transfers category reports ${money(transferCategory)}. Recipient list includes a ${money(7)} cashback entry labelled as outgoing in source notes; source does not clarify direction.`],
    ['Missing merchant detail', `${number(missingMerchants)} named merchants have no individually supplied amount. No amount has been imputed.`],
    ['No transaction-level dates', 'Exact transaction dates and row-level transactions were not supplied. The date slicer is limited to November 2026 reporting period; there is no daily or trend-by-day view.'],
  ];
  return `<section class="summary-grid">${metric('Checks to review', number(issues.length), 'Data quality observations')}
      ${metric('Amount gap', money(data.summary.outgoing_amount - listed), 'Reported outgoings minus category sum', 'negative')}
      ${metric('Unmapped outgoing counts', number(data.summary.outgoing_count - listedCounts), 'Reported outgoings minus category counts', 'negative')}
      ${metric('Identified incoming coverage', pct(share(senders, data.summary.incoming_amount)), 'Partial incoming sender list')}
    </section>
    ${panel('Data quality and reconciliation', 'Transparent source limitations; no automatic balancing or invented rows.', `<div class="quality-list">${issues.map(([title, detail]) => `<article class="quality-item"><strong>${esc(title)}</strong><p>${esc(detail)}</p></article>`).join('')}</div>`, 'SOURCE REVIEW')}
    <div class="callout danger"><strong>Do not use the incomplete category or recipient subtotals as a reconciled ledger.</strong> The top-line monthly summary is the source of reported overall income, expense, count and net cash flow.</div>`;
}

function recommendationsView(data) {
  const total = categoryTotal(data);
  const frequent = [...data.categories].sort((a, b) => b.transaction_count - a.transaction_count);
  const dining = data.categories.find((row) => row.category === 'Eating Out') || { amount: 0, transaction_count: 0 };
  const moneyTransfers = data.categories.find((row) => row.category.startsWith('Money Transfers')) || { amount: 0 };
  const topMerchant = [...data.merchants].filter((row) => row.amount !== null).sort((a, b) => b.amount - a.amount)[0];
  const identifiedIncoming = data.incoming.reduce((sum, row) => sum + row.amount, 0);
  const categoryGap = data.summary.outgoing_amount - total;
  const merchantInsight = topMerchant
    ? [esc(topMerchant.merchant), 'Largest disclosed merchant', `${money(topMerchant.amount)} is a named merchant amount; merchant detail is partial and is not the category total.`]
    : ['No disclosed amounts', 'Merchant data unavailable', 'No merchant amount was supplied in the loaded data.'];
  const cards = [
    [money(moneyTransfers.amount), 'Largest listed category', `${pct(share(moneyTransfers.amount, total))} of listed category amounts. Review purpose and whether transfers are household spending or between own accounts before treating them as consumption.`],
    [`${number(frequent[0].transaction_count)} payments`, 'Most frequent category', `${frequent[0].category} has the highest listed count. Individual dates are unavailable, so no daily frequency pattern can be inferred.`],
    [money(dining.amount), 'Potential review area', `Eating Out has ${number(dining.transaction_count)} listed payments. Compare future monthly reports before setting a savings target.`],
    merchantInsight,
    [pct(share(identifiedIncoming, data.summary.incoming_amount)), 'Incoming source visibility', 'Only identified senders are itemized. The rest of reported incoming payments are not attributed in the source.'],
    [money(data.summary.net_cash_flow), 'Monthly cash flow', data.summary.net_cash_flow < 0
      ? 'Reported expenses exceed reported incoming payments. This snapshot does not indicate the cause or whether transfers are internal.'
      : 'Reported incoming payments exceed expenses. This snapshot does not distinguish internal transfers from household income.'],
  ];
  const quality = qualityView(data);
  return `<section class="insight-grid">${cards.map(([numberText, title, description]) => `<article class="insight-card"><div class="insight-number">${numberText}</div><strong>${esc(title)}</strong><p>${esc(description)}</p></article>`).join('')}</section>
    <h2 class="section-heading">Practical next steps</h2>
    ${panel('Recommendations grounded in the supplied data', 'Ideas to investigate, not financial advice or inferred transaction facts.', `<div class="quality-list">
      <article class="quality-item"><strong>Reconcile outgoing transfers first</strong><p>Confirm whether personal transfers are household expenses, repayments, or transfers between your own accounts. Keep the reported total intact until you can verify the ${money(categoryGap)} category gap.</p></article>
      <article class="quality-item"><strong>Review frequent discretionary spending</strong><p>Eating out is listed ${number(dining.transaction_count)} times. Review receipts or future exports to see whether a spending cap is useful; no individual dates are available to establish timing here.</p></article>
      <article class="quality-item"><strong>Export complete transaction records for the next iteration</strong><p>Add date, direction, amount, counterparty, category, and transaction reference. A complete ledger enables date slicers, duplicate checks, monthly trends, and transaction-level outlier analysis.</p></article>
    </div>`, 'NEXT STEPS')}
    ${panel('Source quality and reconciliation', 'These are source-data gaps, not application errors. Original amounts are retained.', quality, 'DATA QUALITY')}`;
}

function render() {
  if (!state.data) {
    document.getElementById('privacyMessage').innerHTML = '<strong>Source data is aggregate-only.</strong> Your original transaction dates were not provided. Upload the five CSV files to view your report. Personal data stays in this browser and is not published to GitHub; budget plans and goals are also stored locally.';
    const titles = {
      overview: 'November overview',
      expenses: 'Expense analysis',
      trends: 'Monthly trends',
      budget: 'Budget planner',
      goals: 'Savings goals',
      recommendations: 'Insights & recommendations',
    };
    document.getElementById('pageTitle').textContent = titles[state.view];
    root.innerHTML = `<section class="empty-state">
      <strong>Load your November Google Pay data to open the dashboard</strong>
      <p>Choose all five provided CSVs together: reporting summary, expense categories, outgoing recipients, incoming senders, and merchant spending. The files are processed locally in your browser.</p>
      <label for="dataFiles" class="button secondary-button">Choose five CSV files</label>
    </section>`;
    return;
  }
  const views = {
    overview: ['November overview', overviewView],
    expenses: ['Expense analysis', expensesView],
    trends: ['Monthly trends', trendsView],
    budget: ['Budget planner', budgetView],
    goals: ['Savings goals', goalsView],
    recommendations: ['Insights & recommendations', recommendationsView],
  };
  const [title, view] = views[state.view];
  document.getElementById('pageTitle').textContent = title;
  document.getElementById('privacyMessage').innerHTML = `<strong>${esc(reportMonthLabel(state.data.summary.report_month))} data loaded in this browser.</strong> The source has no transaction-level dates; no daily pattern is inferred. Data, plans, and goals are not uploaded to GitHub.`;
  document.getElementById('periodLabel').textContent = `${reportMonthLabel(state.data.summary.report_month)} · monthly aggregate`;
  document.getElementById('sidePeriod').textContent = `${state.data.summary.currency} · ${reportMonthLabel(state.data.summary.report_month)}`;
  document.getElementById('clearLocalData').hidden = false;
  root.innerHTML = view(state.data);
  document.getElementById('categoryFilter')?.addEventListener('change', (event) => {
    state.category = event.target.value;
    render();
  });
  document.getElementById('entitySearch')?.addEventListener('input', (event) => {
    const cursor = event.target.selectionStart;
    state.query = event.target.value;
    render();
    const field = document.getElementById('entitySearch');
    field.focus();
    field.setSelectionRange(cursor, cursor);
  });
  document.getElementById('budgetForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const category = String(form.get('category'));
    const amount = Number(form.get('amount'));
    if (!Number.isFinite(amount) || amount <= 0) return;
    state.budgets = state.budgets.filter((item) => !(item.month === state.data.summary.report_month && item.category === category));
    state.budgets.push({ id: `${state.data.summary.report_month}-${category}`, month: state.data.summary.report_month, category, amount });
    saveLocalState();
    render();
  });
  document.querySelectorAll('[data-remove-budget]').forEach((button) => {
    button.addEventListener('click', () => {
      state.budgets = state.budgets.filter((item) => item.id !== button.dataset.removeBudget);
      saveLocalState();
      render();
    });
  });
  document.getElementById('goalForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const target = Number(form.get('target'));
    const saved = Number(form.get('saved'));
    if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(saved) || saved < 0) return;
    const goal = {
      id: String(form.get('id') || `${Date.now()}-${Math.random().toString(16).slice(2)}`),
      name: String(form.get('name')).trim(),
      target,
      saved,
      date: String(form.get('date') || ''),
    };
    const existingIndex = state.goals.findIndex((item) => item.id === goal.id);
    if (existingIndex < 0) state.goals.push(goal);
    else state.goals[existingIndex] = goal;
    saveLocalState();
    render();
  });
  document.querySelectorAll('[data-edit-goal]').forEach((button) => {
    button.addEventListener('click', () => {
      const goal = state.goals.find((item) => item.id === button.dataset.editGoal);
      if (!goal) return;
      const form = document.getElementById('goalForm');
      form.elements.id.value = goal.id;
      form.elements.name.value = goal.name;
      form.elements.target.value = goal.target;
      form.elements.saved.value = goal.saved;
      form.elements.date.value = goal.date;
      form.querySelector('button[type="submit"]').textContent = 'Save goal changes';
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
  document.querySelectorAll('[data-remove-goal]').forEach((button) => {
    button.addEventListener('click', () => {
      state.goals = state.goals.filter((goal) => goal.id !== button.dataset.removeGoal);
      saveLocalState();
      render();
    });
  });
}

document.querySelectorAll('.nav-item').forEach((button) => {
  button.addEventListener('click', () => {
    state.view = button.dataset.view;
    state.category = '';
    state.query = '';
    document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item === button));
    render();
  });
});

document.getElementById('dataFiles').addEventListener('change', async (event) => {
  try {
    state.view = 'overview';
    await loadFiles(event.target.files);
    document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === 'overview'));
    document.getElementById('privacyBanner').classList.add('loaded');
  } catch (error) {
    root.innerHTML = `<div class="callout danger"><strong>Could not load data.</strong> ${esc(error.message)}</div>`;
  } finally {
    event.target.value = '';
  }
});

document.getElementById('clearLocalData').addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  state.data = null;
  state.budgets = [];
  state.goals = [];
  state.view = 'overview';
  document.getElementById('clearLocalData').hidden = true;
  render();
});

document.getElementById('dismissBanner').addEventListener('click', () => {
  document.getElementById('privacyBanner').hidden = true;
});

restoreLocalState();
render();
