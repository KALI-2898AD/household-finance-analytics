const FILES = {
  summary: 'reporting_summary.csv',
  categories: 'expense_categories.csv',
  outgoing: 'outgoing_recipients.csv',
  incoming: 'incoming_senders.csv',
  merchants: 'merchant_spending.csv',
};

const state = { data: null, view: 'overview', category: '', query: '' };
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
  const summaryRow = inputs.summary[0];
  if (!summaryRow) throw new Error('The reporting summary CSV has no data row.');
  const summary = {
    report_month: summaryRow.report_month,
    currency: summaryRow.currency,
    total_transactions: requiredNumber(summaryRow.total_transactions, 'Total transactions'),
    incoming_amount: requiredNumber(summaryRow.incoming_amount, 'Incoming amount'),
    incoming_count: requiredNumber(summaryRow.incoming_count, 'Incoming count'),
    outgoing_amount: requiredNumber(summaryRow.outgoing_amount, 'Outgoing amount'),
    outgoing_count: requiredNumber(summaryRow.outgoing_count, 'Outgoing count'),
    net_cash_flow: requiredNumber(summaryRow.net_cash_flow, 'Net cash flow'),
  };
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
  const data = { summary, categories, outgoing, incoming, merchants };
  validateData(data);
  return data;
}

function validateData(data) {
  if (!data.summary || typeof data.summary !== 'object') {
    throw new Error('Missing monthly summary data.');
  }
  for (const key of ['categories', 'outgoing', 'incoming', 'merchants']) {
    if (!Array.isArray(data[key])) throw new Error(`Missing ${key} dataset.`);
    if (!data[key].length) throw new Error(`${key} CSV must contain at least one data row.`);
  }
  if (!/^\d{4}-\d{2}$/.test(data.summary.report_month) || data.summary.currency !== 'INR') {
    throw new Error('The summary must use a YYYY-MM month and INR currency.');
  }
  for (const field of ['total_transactions', 'incoming_count', 'outgoing_count']) {
    if (!Number.isInteger(data.summary[field]) || data.summary[field] < 0) {
      throw new Error(`${field} must be a non-negative whole number.`);
    }
  }
  if (Math.abs(data.summary.net_cash_flow - (data.summary.incoming_amount - data.summary.outgoing_amount)) > 0.01) {
    throw new Error('Net cash flow does not equal income minus outgoing expenses.');
  }
  if (data.summary.total_transactions !== data.summary.incoming_count + data.summary.outgoing_count) {
    throw new Error('The total transaction count does not equal incoming plus outgoing counts.');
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
  render();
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

function categoriesView(data) {
  const total = categoryTotal(data);
  const selected = state.category
    ? data.categories.filter((row) => row.category === state.category)
    : data.categories;
  const ranked = [...selected].sort((a, b) => b.amount - a.amount);
  const filteredTotal = selected.reduce((sum, row) => sum + row.amount, 0);
  const rows = ranked.map((row) => [
    `<strong>${esc(row.category)}</strong>`,
    money(row.amount),
    `${pct(share(row.amount, total))} of listed categories`,
    `${pct(share(row.amount, data.summary.outgoing_amount))} of reported expenses`,
    number(row.transaction_count),
    money(row.amount / row.transaction_count),
  ]);
  return `<section class="summary-grid">${metric('Category-listed spend', money(filteredTotal), state.category || 'All listed expense categories')}
      ${metric('Categories shown', number(selected.length), 'Supplied category aggregates')}
      ${metric('Largest category', ranked[0]?.category || '—', ranked[0] ? money(ranked[0].amount) : 'No matches')}
      ${metric('Category count coverage', `${number(data.categories.reduce((a, r) => a + r.transaction_count, 0))} / ${number(data.summary.outgoing_count)}`, 'Listed counts / reported outgoings')}
    </section>
    <div class="filters"><label for="categoryFilter" class="metric-label">Filter category</label>
      <select id="categoryFilter"><option value="">All categories</option>${data.categories.map((row) => `<option ${state.category === row.category ? 'selected' : ''}>${esc(row.category)}</option>`).join('')}</select>
    </div>
    <section class="content-grid">${panel('Expense distribution', 'Percentage uses the classified category subtotal; it does not force the unreconciled gap into a category.', `<div class="bar-list">${barRows(ranked, 'category', 'amount', total, null)}</div>`, 'INR')}
      ${panel('Category detail', 'The second share uses reported expenses as denominator; subtotals stay unreconciled.', makeTable(['Category', 'Amount', 'Share of listed', 'Share of reported', 'Payments', 'Average'], rows), 'DETAIL')}</section>`;
}

function peopleView(data) {
  const outgoing = [...data.outgoing].sort((a, b) => b.amount - a.amount).slice(0, 10);
  const incoming = [...data.incoming].sort((a, b) => b.amount - a.amount);
  const query = state.query.toLowerCase();
  const filterPeople = (rows, key) => rows.filter((row) => !query || row[key].toLowerCase().includes(query));
  const outRows = filterPeople(outgoing, 'recipient').map((row) => [
    esc(row.recipient), money(row.amount), row.transaction_count === null ? '<span class="muted">Not specified</span>' : number(row.transaction_count),
    esc(row.details_status),
  ]);
  const inRows = filterPeople(incoming, 'sender').map((row) => [
    esc(row.sender), money(row.amount), row.transaction_count === null ? '<span class="muted">Not specified</span>' : number(row.transaction_count),
  ]);
  const totals = data.outgoing.reduce((sum, row) => sum + row.amount, 0);
  const incomingListed = data.incoming.reduce((sum, row) => sum + row.amount, 0);
  return `<section class="summary-grid">${metric('Listed outgoing recipient totals', money(totals), `${data.outgoing.length} listed rows · not a full ledger`)}
      ${metric('Largest named outgoing', outgoing[0].recipient, money(outgoing[0].amount))}
      ${metric('Identified incoming senders', money(incomingListed), `of ${money(data.summary.incoming_amount)} total incoming`, 'positive')}
      ${metric('Sender coverage', pct(share(incomingListed, data.summary.incoming_amount)), 'Identified sender amounts / total incoming')}
    </section>
    <div class="filters"><input id="entitySearch" type="search" value="${esc(state.query)}" placeholder="Search recipients or senders" aria-label="Search recipients or senders"></div>
    <section class="content-grid">${panel('Outgoing recipients', 'Top listed outgoing payment details; counts are blank when not specified.', makeTable(['Recipient', 'Listed amount', 'Payments', 'Source note'], outRows), 'OUTGOING')}
      ${panel('Incoming sources', 'Partial list from the source; these rows do not represent all incoming payments.', makeTable(['Sender', 'Listed amount', 'Payments'], inRows), 'INCOMING')}
      ${panel('Transfer reconciliation', 'Recipient details are separate from the category report.', `<div class="callout warning">Listed recipient rows sum to ${money(totals)}. The Money Transfers category is ${money(data.categories.find((row) => row.category.startsWith('Money Transfers'))?.amount || 0)}. Recipient details include a ₹7 cashback row described as outgoing in the supplied notes; the available data does not resolve its direction. These totals are not substituted for the reported monthly total.</div>`, 'REVIEW')}</section>`;
}

function merchantsView(data) {
  const query = state.query.toLowerCase();
  const rowsData = data.merchants.filter((row) =>
    (!state.category || row.category === state.category)
    && (!query || row.merchant.toLowerCase().includes(query) || row.category.toLowerCase().includes(query)));
  const priced = rowsData.filter((row) => row.amount !== null).sort((a, b) => b.amount - a.amount);
  const unpriced = rowsData.filter((row) => row.amount === null);
  const sumKnown = priced.reduce((sum, row) => sum + row.amount, 0);
  const rows = [...priced, ...unpriced].map((row) => [
    `<strong>${esc(row.merchant)}</strong>`,
    esc(row.category),
    row.amount === null ? '<span class="muted">Not supplied</span>' : money(row.amount),
    `<span class="pill">${esc(row.amount_status)}</span>`,
  ]);
  const categoryOptions = [...new Set(data.merchants.map((row) => row.category))].sort();
  return `<section class="summary-grid">${metric('Named merchants', number(data.merchants.length), 'Includes entries with missing amounts')}
      ${metric('Merchant amounts disclosed', number(priced.length), 'Known figures only')}
      ${metric('Sum of disclosed amounts', money(sumKnown), 'Partial; not total category spend')}
      ${metric('Amounts unavailable', number(unpriced.length), 'Kept blank, not estimated')}
    </section>
    <div class="filters"><input id="entitySearch" type="search" value="${esc(state.query)}" placeholder="Search merchant or category" aria-label="Search merchants">
      <select id="categoryFilter"><option value="">All categories</option>${categoryOptions.map((name) => `<option ${state.category === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select>
    </div>
    ${panel('Merchant detail', 'Known individual amounts only. Missing amounts are explicitly shown as not supplied.', makeTable(['Merchant', 'Category', 'Amount', 'Data status'], rows), 'MERCHANTS')}
    <div class="callout warning">This list is not exhaustive. Merchant detail is incomplete, and adding known merchant amounts together does not replace category totals.</div>`;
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
  const ranked = [...data.categories].sort((a, b) => b.amount - a.amount);
  const frequent = [...data.categories].sort((a, b) => b.transaction_count - a.transaction_count);
  const dining = data.categories.find((row) => row.category === 'Eating Out') || { amount: 0, transaction_count: 0 };
  const moneyTransfers = data.categories.find((row) => row.category.startsWith('Money Transfers')) || { amount: 0 };
  const topMerchant = [...data.merchants].filter((row) => row.amount !== null).sort((a, b) => b.amount - a.amount)[0];
  const identifiedIncoming = data.incoming.reduce((sum, row) => sum + row.amount, 0);
  const cards = [
    [money(moneyTransfers.amount), 'Largest listed category', `${pct(share(moneyTransfers.amount, total))} of listed category amounts. Review purpose and whether transfers are household spending or between own accounts before treating them as consumption.`],
    [`${number(frequent[0].transaction_count)} payments`, 'Most frequent category', `${frequent[0].category} has the highest listed count. Individual dates are unavailable, so no daily frequency pattern can be inferred.`],
    [money(dining.amount), 'Potential review area', `Eating Out has ${number(dining.transaction_count)} listed payments. Compare future monthly reports before setting a savings target.`],
    [esc(topMerchant.merchant), 'Largest disclosed merchant', `${money(topMerchant.amount)} is a named merchant amount; merchant detail is partial and is not the category total.`],
    [pct(share(identifiedIncoming, data.summary.incoming_amount)), 'Incoming source visibility', 'Only identified senders are itemized. The rest of reported incoming payments are not attributed in the source.'],
    [money(data.summary.net_cash_flow), 'Monthly cash flow', 'Reported expenses exceed reported incoming payments. This snapshot does not indicate the cause or whether transfers are internal.'],
  ];
  return `<section class="insight-grid">${cards.map(([numberText, title, description]) => `<article class="insight-card"><div class="insight-number">${numberText}</div><strong>${esc(title)}</strong><p>${esc(description)}</p></article>`).join('')}</section>
    <h2 class="section-heading">Practical next steps</h2>
    ${panel('Recommendations grounded in the supplied data', 'Ideas to investigate, not financial advice or inferred transaction facts.', `<div class="quality-list">
      <article class="quality-item"><strong>Reconcile outgoing transfers first</strong><p>Confirm whether personal transfers are household expenses, repayments, or transfers between your own accounts. Keep the reported total intact until you can verify the ₹1,830.47 category gap.</p></article>
      <article class="quality-item"><strong>Review frequent discretionary spending</strong><p>Eating out is listed 16 times. Review receipts or future exports to see whether a spending cap is useful; no individual dates are available to establish timing here.</p></article>
      <article class="quality-item"><strong>Export complete transaction records for the next iteration</strong><p>Add date, direction, amount, counterparty, category, and transaction reference. A complete ledger enables date slicers, duplicate checks, monthly trends, and transaction-level outlier analysis.</p></article>
    </div>`, 'NEXT STEPS')}`;
}

function render() {
  if (!state.data) {
    const titles = {
      overview: 'November overview',
      categories: 'Expense categories',
      people: 'People & transfers',
      merchants: 'Merchant analysis',
      quality: 'Data quality',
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
    categories: ['Expense categories', categoriesView],
    people: ['People & transfers', peopleView],
    merchants: ['Merchant analysis', merchantsView],
    quality: ['Data quality', qualityView],
    recommendations: ['Insights & recommendations', recommendationsView],
  };
  const [title, view] = views[state.view];
  document.getElementById('pageTitle').textContent = title;
  document.getElementById('periodLabel').textContent = `${reportMonthLabel(state.data.summary.report_month)} · monthly aggregate`;
  document.getElementById('sidePeriod').textContent = `${state.data.summary.currency} · ${reportMonthLabel(state.data.summary.report_month)}`;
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
  }
});

document.getElementById('dismissBanner').addEventListener('click', () => {
  document.getElementById('privacyBanner').hidden = true;
});

render();
