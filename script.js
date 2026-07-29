'use strict';

const STORAGE_KEYS = {
  transactions: 'smartExpenseTrackerTransactions',
  legacyTransactions: ['transactions', 'expenseTrackerTransactions'],
  theme: 'smartExpenseTrackerTheme',
  legacyTheme: ['theme', 'expenseTrackerTheme'],
  budget: 'smartExpenseTrackerBudget'
};

const CATEGORIES = {
  income: ['Salary', 'Freelance', 'Business', 'Investment', 'Bonus', 'Gift', 'Other Income'],
  expense: ['Food', 'Travel', 'Shopping', 'Bills', 'Rent', 'Education', 'Healthcare', 'Entertainment', 'Groceries', 'Personal Care', 'Other Expense']
};

const CATEGORY_ICONS = {
  Salary: 'fa-briefcase', Freelance: 'fa-laptop-code', Business: 'fa-building', Investment: 'fa-chart-line', Bonus: 'fa-gift', Gift: 'fa-gift',
  Food: 'fa-utensils', Travel: 'fa-plane', Shopping: 'fa-bag-shopping', Bills: 'fa-file-invoice-dollar', Rent: 'fa-house', Education: 'fa-graduation-cap',
  Healthcare: 'fa-heart-pulse', Entertainment: 'fa-film', Groceries: 'fa-basket-shopping', 'Personal Care': 'fa-spa',
  'Other Income': 'fa-circle-plus', 'Other Expense': 'fa-circle-minus', Others: 'fa-ellipsis'
};

const state = {
  transactions: [],
  filteredTransactions: [],
  budget: 0,
  charts: {},
  pendingConfirmAction: null
};

const el = {};
let deferredInstallPrompt = null;

function initializeApp() {
  cacheElements();
  loadTheme();
  state.transactions = loadTransactions();
  state.budget = loadBudget();
  bindEvents();
  setDefaultDate();
  populateCategoryOptions('income');
  populateCategoryFilter();
  refreshApplication();
  initializeAdvancedModules();
}

function cacheElements() {
  const ids = [
    'themeToggle','installAppBtn','transactionForm','editingId','formTitle','cancelEditBtn','submitTransactionBtn','amount','category','transactionDate','description','descriptionCount',
    'amountError','categoryError','dateError','budgetForm','budgetAmount','budgetError','budgetEmpty','budgetDetails','budgetSpent','budgetRemaining','budgetProgress','budgetPercentage','budgetStatus','budgetMessage',
    'searchInput','typeFilter','categoryFilter','dateFilter','sortOption','customDateRange','startDate','endDate','clearFiltersBtn','transactionCount','transactionEmpty','noResults','transactionTableWrapper','transactionTableBody','clearAllBtn',
    'totalIncome','totalExpense','currentBalance','monthlySavings','savingsPercentage','exportAllBtn','exportFilteredBtn','importCsv','insightsEmpty','insightsGrid',
    'confirmModal','modalTitle','modalMessage','modalCancel','modalConfirm','toastContainer','incomeExpenseChart','categoryChart','monthlyChart','trendChart'
  ];
  ids.forEach(id => { el[id] = document.getElementById(id); });
}

function bindEvents() {
  el.transactionForm.addEventListener('submit', handleTransactionSubmit);
  document.querySelectorAll('input[name="type"]').forEach(radio => radio.addEventListener('change', event => populateCategoryOptions(event.target.value)));
  el.description.addEventListener('input', () => { el.descriptionCount.textContent = el.description.value.length; });
  el.cancelEditBtn.addEventListener('click', resetTransactionForm);
  el.budgetForm.addEventListener('submit', handleBudgetSubmit);
  el.themeToggle.addEventListener('click', toggleTheme);
  [el.searchInput, el.typeFilter, el.categoryFilter, el.dateFilter, el.sortOption, el.startDate, el.endDate].forEach(control => {
    control.addEventListener(control === el.searchInput ? 'input' : 'change', handleFilterChange);
  });
  el.clearFiltersBtn.addEventListener('click', resetFilters);
  el.clearAllBtn.addEventListener('click', () => requestConfirmation('Clear all transactions?', 'This permanently removes every transaction. Your saved budget and theme will remain.', clearAllTransactions));
  el.modalCancel.addEventListener('click', closeConfirmModal);
  el.modalConfirm.addEventListener('click', executeConfirmedAction);
  el.confirmModal.addEventListener('click', event => { if (event.target === el.confirmModal) closeConfirmModal(); });
  el.exportAllBtn.addEventListener('click', () => exportToCSV(state.transactions, 'all'));
  el.exportFilteredBtn.addEventListener('click', () => exportToCSV(state.filteredTransactions, 'filtered'));
  el.importCsv.addEventListener('change', importFromCSV);
  el.transactionTableBody.addEventListener('click', handleTableAction);
  window.addEventListener('resize', debounce(updateCharts, 200));

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    el.installAppBtn?.classList.remove('hidden');
  });

  el.installAppBtn?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      showToast('Use the browser menu and choose Apps → Install this site as an app.', 'info');
      return;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    el.installAppBtn.classList.add('hidden');
    showToast(choice.outcome === 'accepted' ? 'App installation started.' : 'Installation cancelled.', choice.outcome === 'accepted' ? 'success' : 'info');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    el.installAppBtn?.classList.add('hidden');
    showToast('Smart Expense Tracker installed successfully.', 'success');
  });
}

function loadTransactions() {
  let raw = localStorage.getItem(STORAGE_KEYS.transactions);
  if (!raw) {
    for (const key of STORAGE_KEYS.legacyTransactions) {
      raw = localStorage.getItem(key);
      if (raw) break;
    }
  }
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Transaction data is not an array.');
    const normalized = parsed.map(normalizeTransaction).filter(Boolean);
    localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(normalized));
    return normalized;
  } catch (error) {
    console.error(error);
    setTimeout(() => showToast('Stored transaction data was corrupted. The application recovered with an empty transaction list.', 'warning'), 100);
    return [];
  }
}

function normalizeTransaction(item, index = 0) {
  if (!item || typeof item !== 'object') return null;
  const amount = Number(item.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  let type = String(item.type || '').toLowerCase();
  if (!['income', 'expense'].includes(type)) {
    type = item.amount < 0 || String(item.category).toLowerCase().includes('expense') ? 'expense' : 'income';
  }
  const date = isValidDateString(item.date) ? item.date : toISODate(new Date(item.createdAt || Date.now()));
  return {
    id: String(item.id || `legacy-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`),
    type,
    amount: Math.abs(amount),
    category: String(item.category || (type === 'income' ? 'Other Income' : 'Other Expense')),
    date,
    description: String(item.description || item.note || '').slice(0, 120),
    createdAt: Number(item.createdAt) || Date.now()
  };
}

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(state.transactions));
    if (typeof saveCurrentProfileSnapshot === 'function') saveCurrentProfileSnapshot();
    return true;
  } catch (error) {
    console.error(error);
    showToast('Unable to save transactions in LocalStorage.', 'error');
    return false;
  }
}

function loadBudget() {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEYS.budget));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch (error) {
    showToast('Unable to load the saved monthly budget.', 'warning');
    return 0;
  }
}

function saveBudget() {
  try {
    localStorage.setItem(STORAGE_KEYS.budget, String(state.budget));
    if (typeof saveCurrentProfileSnapshot === 'function') saveCurrentProfileSnapshot();
    return true;
  } catch (error) {
    showToast('Unable to save the monthly budget.', 'error');
    return false;
  }
}

function loadTheme() {
  let theme = localStorage.getItem(STORAGE_KEYS.theme);
  if (!theme) {
    for (const key of STORAGE_KEYS.legacyTheme) {
      theme = localStorage.getItem(key);
      if (theme) break;
    }
  }
  if (!['light', 'dark'].includes(theme)) theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(theme);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  el.themeToggle.innerHTML = `<i class="fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}"></i>`;
  el.themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  try { localStorage.setItem(STORAGE_KEYS.theme, theme); } catch (error) { console.error(error); }
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  updateCharts();
}

function setDefaultDate() { el.transactionDate.value = toISODate(new Date()); }

function populateCategoryOptions(type, selected = '') {
  el.category.replaceChildren();
  const placeholder = new Option('Select category', '');
  placeholder.disabled = true;
  placeholder.selected = !selected;
  el.category.add(placeholder);
  CATEGORIES[type].forEach(category => el.category.add(new Option(category, category, false, category === selected)));
}

function populateCategoryFilter() {
  const current = el.categoryFilter.value || 'all';
  el.categoryFilter.replaceChildren(new Option('All Categories', 'all'));
  const categories = [...new Set([...CATEGORIES.income, ...CATEGORIES.expense, ...state.transactions.map(item => item.category)])].sort();
  categories.forEach(category => el.categoryFilter.add(new Option(category, category)));
  el.categoryFilter.value = categories.includes(current) ? current : 'all';
}

function handleTransactionSubmit(event) {
  event.preventDefault();
  clearFormErrors();
  const type = document.querySelector('input[name="type"]:checked').value;
  const amount = Number(el.amount.value);
  const category = el.category.value;
  const date = el.transactionDate.value;
  const description = el.description.value.trim();
  if (!validateTransaction({ amount, category, date })) return;

  const editingId = el.editingId.value;
  if (editingId) {
    const index = state.transactions.findIndex(item => item.id === editingId);
    if (index === -1) return showToast('The selected transaction could not be found.', 'error');
    state.transactions[index] = { ...state.transactions[index], type, amount, category, date, description };
    if (saveTransactions()) showToast('Transaction updated successfully.', 'success');
  } else {
    state.transactions.push({ id: generateId(), type, amount, category, date, description, createdAt: Date.now() });
    if (saveTransactions()) showToast('Transaction added successfully.', 'success');
  }
  resetTransactionForm();
  populateCategoryFilter();
  refreshApplication();
}

function validateTransaction({ amount, category, date }) {
  let valid = true;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
    el.amountError.textContent = 'Enter a valid positive amount up to ₹1,00,00,00,000.';
    valid = false;
  }
  if (!category) { el.categoryError.textContent = 'Please select a category.'; valid = false; }
  if (!isValidDateString(date)) { el.dateError.textContent = 'Please select a valid date.'; valid = false; }
  if (!valid) showToast('Please correct the highlighted fields.', 'error');
  return valid;
}

function clearFormErrors() { el.amountError.textContent = ''; el.categoryError.textContent = ''; el.dateError.textContent = ''; }

function editTransaction(id) {
  const transaction = state.transactions.find(item => item.id === id);
  if (!transaction) return;
  el.editingId.value = transaction.id;
  document.querySelector(`input[name="type"][value="${transaction.type}"]`).checked = true;
  populateCategoryOptions(transaction.type, transaction.category);
  el.amount.value = transaction.amount;
  el.transactionDate.value = transaction.date;
  el.description.value = transaction.description;
  el.descriptionCount.textContent = transaction.description.length;
  el.formTitle.textContent = 'Edit Transaction';
  el.submitTransactionBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Save Changes';
  el.cancelEditBtn.classList.remove('hidden');
  el.transactionForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.amount.focus();
}

function resetTransactionForm() {
  el.transactionForm.reset();
  el.editingId.value = '';
  document.querySelector('input[name="type"][value="income"]').checked = true;
  populateCategoryOptions('income');
  setDefaultDate();
  el.descriptionCount.textContent = '0';
  el.formTitle.textContent = 'Add Transaction';
  el.submitTransactionBtn.innerHTML = '<i class="fa-solid fa-circle-plus"></i> Add Transaction';
  el.cancelEditBtn.classList.add('hidden');
  clearFormErrors();
}

function deleteTransaction(id) {
  state.transactions = state.transactions.filter(item => item.id !== id);
  if (saveTransactions()) showToast('Transaction deleted successfully.', 'success');
  populateCategoryFilter();
  refreshApplication();
}

function clearAllTransactions() {
  state.transactions = [];
  saveTransactions();
  resetTransactionForm();
  populateCategoryFilter();
  refreshApplication();
  showToast('All transactions were cleared.', 'success');
}

function handleTableAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === 'edit') editTransaction(id);
  if (action === 'delete') requestConfirmation('Delete this transaction?', 'This action cannot be undone.', () => deleteTransaction(id));
}

function handleBudgetSubmit(event) {
  event.preventDefault();
  el.budgetError.textContent = '';
  const value = Number(el.budgetAmount.value);
  if (!Number.isFinite(value) || value <= 0 || value > 1000000000) {
    el.budgetError.textContent = 'Enter a valid positive budget amount.';
    return showToast('Please enter a valid monthly budget.', 'error');
  }
  state.budget = value;
  if (saveBudget()) showToast('Monthly budget saved successfully.', 'success');
  renderBudget();
  generateInsights();
  if (typeof refreshAdvancedModules === 'function') refreshAdvancedModules();
}

function calculateSummary(transactions = state.transactions) {
  const totalIncome = sum(transactions.filter(t => t.type === 'income').map(t => t.amount));
  const totalExpense = sum(transactions.filter(t => t.type === 'expense').map(t => t.amount));
  const currentBalance = totalIncome - totalExpense;
  const savingsPercentage = totalIncome > 0 ? (currentBalance / totalIncome) * 100 : 0;
  return { totalIncome, totalExpense, currentBalance, savingsPercentage: Number.isFinite(savingsPercentage) ? savingsPercentage : 0 };
}

function calculateMonthlySummary(offset = 0) {
  const target = new Date();
  target.setMonth(target.getMonth() + offset);
  const year = target.getFullYear();
  const month = target.getMonth();
  const items = state.transactions.filter(item => {
    const date = parseLocalDate(item.date);
    return date.getFullYear() === year && date.getMonth() === month;
  });
  return calculateSummary(items);
}

function renderDashboard() {
  const summary = calculateSummary();
  const monthly = calculateMonthlySummary(0);
  el.totalIncome.textContent = formatCurrency(summary.totalIncome);
  el.totalExpense.textContent = formatCurrency(summary.totalExpense);
  el.currentBalance.textContent = formatCurrency(summary.currentBalance);
  el.monthlySavings.textContent = formatCurrency(monthly.currentBalance);
  el.savingsPercentage.textContent = `${formatPercentage(summary.savingsPercentage)}%`;
}

function applyFilters() {
  const search = el.searchInput.value.trim().toLowerCase();
  const type = el.typeFilter.value;
  const category = el.categoryFilter.value;
  const dateMode = el.dateFilter.value;
  let filtered = state.transactions.filter(item => {
    const haystack = `${item.category} ${item.description} ${item.type} ${item.amount}`.toLowerCase();
    return (!search || haystack.includes(search)) &&
      (type === 'all' || item.type === type) &&
      (category === 'all' || item.category === category) &&
      matchesDateFilter(item.date, dateMode);
  });
  state.filteredTransactions = sortTransactions(filtered, el.sortOption.value);
}

function matchesDateFilter(dateString, mode) {
  if (mode === 'all') return true;
  const date = parseLocalDate(dateString);
  const today = startOfDay(new Date());
  if (mode === 'today') return startOfDay(date).getTime() === today.getTime();
  if (mode === 'week') {
    const start = new Date(today);
    const day = start.getDay() || 7;
    start.setDate(start.getDate() - day + 1);
    const end = new Date(start); end.setDate(start.getDate() + 6); end.setHours(23,59,59,999);
    return date >= start && date <= end;
  }
  if (mode === 'month') return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth();
  if (mode === 'custom') {
    const start = el.startDate.value ? parseLocalDate(el.startDate.value) : null;
    const end = el.endDate.value ? parseLocalDate(el.endDate.value) : null;
    if (start && date < start) return false;
    if (end) { end.setHours(23,59,59,999); if (date > end) return false; }
  }
  return true;
}

function sortTransactions(items, mode) {
  return [...items].sort((a, b) => {
    if (mode === 'oldest') return parseLocalDate(a.date) - parseLocalDate(b.date) || a.createdAt - b.createdAt;
    if (mode === 'highest') return b.amount - a.amount;
    if (mode === 'lowest') return a.amount - b.amount;
    if (mode === 'category') return a.category.localeCompare(b.category);
    return parseLocalDate(b.date) - parseLocalDate(a.date) || b.createdAt - a.createdAt;
  });
}

function renderTransactions() {
  const hasTransactions = state.transactions.length > 0;
  const hasResults = state.filteredTransactions.length > 0;
  el.transactionEmpty.classList.toggle('hidden', hasTransactions);
  el.noResults.classList.toggle('hidden', !hasTransactions || hasResults);
  el.transactionTableWrapper.classList.toggle('hidden', !hasResults);
  el.transactionCount.textContent = `${state.filteredTransactions.length} of ${state.transactions.length} transaction${state.transactions.length === 1 ? '' : 's'}`;
  el.clearAllBtn.disabled = !hasTransactions;
  el.transactionTableBody.replaceChildren();
  state.filteredTransactions.forEach(transaction => {
    const row = document.createElement('tr');
    const infoCell = document.createElement('td');
    const main = document.createElement('div'); main.className = 'transaction-main';
    const icon = document.createElement('span'); icon.className = 'transaction-icon'; icon.innerHTML = `<i class="fa-solid ${CATEGORY_ICONS[transaction.category] || 'fa-receipt'}"></i>`;
    const text = document.createElement('div');
    const category = document.createElement('strong'); category.textContent = transaction.category;
    const description = document.createElement('small'); description.textContent = transaction.description || 'No description';
    text.append(category, description); main.append(icon, text); infoCell.append(main);

    const dateCell = document.createElement('td'); dateCell.textContent = formatDate(transaction.date);
    const typeCell = document.createElement('td');
    const badge = document.createElement('span'); badge.className = `type-badge ${transaction.type}`; badge.innerHTML = `<i class="fa-solid ${transaction.type === 'income' ? 'fa-arrow-up' : 'fa-arrow-down'}"></i> ${capitalize(transaction.type)}`; typeCell.append(badge);
    const amountCell = document.createElement('td'); amountCell.className = transaction.type === 'income' ? 'amount-income' : 'amount-expense'; amountCell.textContent = `${transaction.type === 'income' ? '+' : '-'}${formatCurrency(transaction.amount)}`;
    const actionsCell = document.createElement('td');
    const actions = document.createElement('div'); actions.className = 'row-actions';
    actions.append(createActionButton('edit', transaction.id, 'fa-pen', 'Edit transaction'), createActionButton('delete', transaction.id, 'fa-trash', 'Delete transaction'));
    actionsCell.append(actions);
    row.append(infoCell, dateCell, typeCell, amountCell, actionsCell);
    el.transactionTableBody.append(row);
  });
}

function createActionButton(action, id, icon, label) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = `row-action ${action}`; button.dataset.action = action; button.dataset.id = id; button.setAttribute('aria-label', label); button.title = label;
  button.innerHTML = `<i class="fa-solid ${icon}"></i>`;
  return button;
}

function renderBudget() {
  el.budgetAmount.value = state.budget || '';
  const hasBudget = state.budget > 0;
  el.budgetEmpty.classList.toggle('hidden', hasBudget);
  el.budgetDetails.classList.toggle('hidden', !hasBudget);
  if (!hasBudget) return;
  const monthlyExpense = calculateMonthlySummary(0).totalExpense;
  const remaining = state.budget - monthlyExpense;
  const percentage = state.budget > 0 ? (monthlyExpense / state.budget) * 100 : 0;
  const visualPercentage = Math.min(Math.max(percentage, 0), 100);
  let status = 'Safe', message = 'Your spending is within the planned budget.', color = 'var(--success)';
  if (percentage > 100) { status = 'Budget Exceeded'; message = 'You have exceeded your monthly budget.'; color = 'var(--danger)'; }
  else if (percentage > 90) { status = 'Critical'; message = 'You are very close to your monthly budget limit.'; color = 'var(--danger)'; }
  else if (percentage >= 70) { status = 'Warning'; message = 'You are approaching your monthly budget limit.'; color = 'var(--warning)'; }
  el.budgetSpent.textContent = formatCurrency(monthlyExpense);
  el.budgetRemaining.textContent = formatCurrency(remaining);
  el.budgetProgress.style.width = `${visualPercentage}%`;
  el.budgetProgress.style.background = color;
  el.budgetPercentage.textContent = `${formatPercentage(percentage)}% used`;
  el.budgetStatus.textContent = status;
  el.budgetStatus.style.color = color;
  el.budgetStatus.style.background = `color-mix(in srgb, ${color} 14%, transparent)`;
  el.budgetMessage.textContent = message;
}

function updateCharts() {
  if (typeof Chart === 'undefined') return;
  const chartText = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
  const border = getComputedStyle(document.documentElement).getPropertyValue('--border').trim();
  const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
  const success = getComputedStyle(document.documentElement).getPropertyValue('--success').trim();
  const danger = getComputedStyle(document.documentElement).getPropertyValue('--danger').trim();
  const filtered = state.filteredTransactions;
  const summary = calculateSummary(filtered);

  drawChart('incomeExpense', el.incomeExpenseChart, 'doughnut', {
    labels: ['Income', 'Expense'], datasets: [{ data: [summary.totalIncome, summary.totalExpense], backgroundColor: [success, danger], borderWidth: 0 }]
  }, { plugins: { legend: { position: 'bottom', labels: { color: chartText } }, tooltip: { callbacks: { label: context => `${context.label}: ${formatCurrency(context.raw)}` } } }, cutout: '68%' }, summary.totalIncome + summary.totalExpense > 0);

  const expenseTotals = {};
  filtered.filter(t => t.type === 'expense').forEach(t => { expenseTotals[t.category] = (expenseTotals[t.category] || 0) + t.amount; });
  drawChart('category', el.categoryChart, 'bar', {
    labels: Object.keys(expenseTotals), datasets: [{ label: 'Expense', data: Object.values(expenseTotals), backgroundColor: danger, borderRadius: 8 }]
  }, chartScaleOptions(chartText, border), Object.keys(expenseTotals).length > 0);

  const months = getLastMonths(6);
  const monthlyIncome = months.map(month => sum(filtered.filter(t => t.type === 'income' && t.date.startsWith(month.key)).map(t => t.amount)));
  const monthlyExpense = months.map(month => sum(filtered.filter(t => t.type === 'expense' && t.date.startsWith(month.key)).map(t => t.amount)));
  drawChart('monthly', el.monthlyChart, 'bar', {
    labels: months.map(m => m.label), datasets: [{ label: 'Income', data: monthlyIncome, backgroundColor: success, borderRadius: 7 }, { label: 'Expense', data: monthlyExpense, backgroundColor: danger, borderRadius: 7 }]
  }, chartScaleOptions(chartText, border), monthlyIncome.some(Boolean) || monthlyExpense.some(Boolean));

  const dailyTotals = {};
  filtered.filter(t => t.type === 'expense').forEach(t => { dailyTotals[t.date] = (dailyTotals[t.date] || 0) + t.amount; });
  const trendDates = Object.keys(dailyTotals).sort();
  drawChart('trend', el.trendChart, 'line', {
    labels: trendDates.map(formatDate), datasets: [{ label: 'Daily Expense', data: trendDates.map(date => dailyTotals[date]), borderColor: primary, backgroundColor: `${primary}22`, tension: .35, fill: true, pointRadius: 4 }]
  }, chartScaleOptions(chartText, border), trendDates.length > 0);
}

function drawChart(key, canvas, type, data, options, hasData) {
  if (state.charts[key]) state.charts[key].destroy();
  const empty = canvas.parentElement.querySelector('.chart-empty');
  canvas.classList.toggle('hidden', !hasData);
  empty.classList.toggle('hidden', hasData);
  if (!hasData) { state.charts[key] = null; return; }
  state.charts[key] = new Chart(canvas, { type, data, options: { responsive: true, maintainAspectRatio: false, animation: { duration: 450 }, ...options } });
}

function chartScaleOptions(textColor, gridColor) {
  return {
    plugins: { legend: { position: 'bottom', labels: { color: textColor } }, tooltip: { callbacks: { label: context => `${context.dataset.label || context.label}: ${formatCurrency(context.raw)}` } } },
    scales: { x: { ticks: { color: textColor }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: textColor, callback: value => compactCurrency(value) }, grid: { color: gridColor } } }
  };
}

function generateInsights() {
  const transactions = state.transactions;
  el.insightsEmpty.classList.toggle('hidden', transactions.length > 0);
  el.insightsGrid.classList.toggle('hidden', transactions.length === 0);
  el.insightsGrid.replaceChildren();
  if (!transactions.length) return;

  const monthly = calculateMonthlySummary(0);
  const previous = calculateMonthlySummary(-1);
  const currentMonthExpenses = transactions.filter(t => t.type === 'expense' && isCurrentMonth(t.date));
  const categoryTotals = {};
  currentMonthExpenses.forEach(t => { categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount; });
  const highestCategory = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0];
  const averageExpense = currentMonthExpenses.length ? monthly.totalExpense / currentMonthExpenses.length : 0;
  const insights = [];

  if (highestCategory) insights.push(['fa-ranking-star', 'Highest Expense Category', `${highestCategory[0]} is your highest spending category this month at ${formatCurrency(highestCategory[1])}.`]);
  insights.push(['fa-piggy-bank', 'Monthly Savings', monthly.totalIncome > 0 ? `You saved ${formatCurrency(monthly.currentBalance)} this month, equal to ${formatPercentage(monthly.savingsPercentage)}% of income.` : 'No income has been recorded for the current month.']);
  if (currentMonthExpenses.length) insights.push(['fa-calculator', 'Average Expense', `Your average expense transaction this month is ${formatCurrency(averageExpense)}.`]);
  insights.push(['fa-list-check', 'Transaction Activity', `You have recorded ${transactions.length} transaction${transactions.length === 1 ? '' : 's'} in total.`]);
  if (previous.totalExpense > 0) {
    const change = ((monthly.totalExpense - previous.totalExpense) / previous.totalExpense) * 100;
    insights.push(['fa-arrow-trend-up', 'Monthly Comparison', `Expenses ${change >= 0 ? 'increased' : 'decreased'} by ${formatPercentage(Math.abs(change))}% compared with last month.`]);
  }
  if (state.budget > 0) {
    const used = (monthly.totalExpense / state.budget) * 100;
    insights.push(['fa-bullseye', 'Budget Status', `You have used ${formatPercentage(used)}% of your monthly budget.`]);
  }
  insights.slice(0, 8).forEach(([icon, title, text]) => {
    const card = document.createElement('article'); card.className = 'insight-card';
    const iconEl = document.createElement('i'); iconEl.className = `fa-solid ${icon}`;
    const heading = document.createElement('h3'); heading.textContent = title;
    const paragraph = document.createElement('p'); paragraph.textContent = text;
    card.append(iconEl, heading, paragraph); el.insightsGrid.append(card);
  });
}

function exportToCSV(transactions, scope) {
  if (!transactions.length) return showToast('There are no transactions to export.', 'warning');
  const headers = ['Transaction ID', 'Date', 'Type', 'Category', 'Description', 'Amount'];
  const rows = transactions.map(t => [t.id, t.date, t.type, t.category, t.description, t.amount.toFixed(2)]);
  const csv = [headers, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `expense-tracker-${scope}-report-${toISODate(new Date())}.csv`;
  document.body.append(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  showToast('CSV report exported successfully.', 'success');
}

async function importFromCSV(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.csv')) return showToast('Please select a valid CSV file.', 'error');
  try {
    const text = await file.text();
    const rows = parseCSV(text);
    if (rows.length < 2) return showToast('The selected CSV file contains no transaction rows.', 'warning');
    const headers = rows[0].map(h => h.trim().toLowerCase());
    const indexes = {
      id: headers.findIndex(h => h.includes('id')),
      date: headers.findIndex(h => h === 'date'),
      type: headers.findIndex(h => h === 'type'),
      category: headers.findIndex(h => h === 'category'),
      description: headers.findIndex(h => h.includes('description') || h.includes('note')),
      amount: headers.findIndex(h => h === 'amount')
    };
    if ([indexes.date, indexes.type, indexes.category, indexes.amount].some(index => index < 0)) return showToast('CSV must include Date, Type, Category and Amount columns.', 'error');
    const existingSignatures = new Set(state.transactions.map(transactionSignature));
    const imported = []; let invalid = 0; let duplicates = 0;
    rows.slice(1).forEach((row, index) => {
      const item = normalizeTransaction({
        id: indexes.id >= 0 ? row[indexes.id] : `import-${Date.now()}-${index}`,
        date: row[indexes.date], type: row[indexes.type], category: row[indexes.category], description: indexes.description >= 0 ? row[indexes.description] : '', amount: row[indexes.amount], createdAt: Date.now() + index
      }, index);
      if (!item || !['income', 'expense'].includes(item.type) || !isValidDateString(item.date)) { invalid++; return; }
      const signature = transactionSignature(item);
      if (existingSignatures.has(signature)) { duplicates++; return; }
      existingSignatures.add(signature); imported.push(item);
    });
    if (!imported.length) return showToast(`No new transactions imported. ${invalid} invalid and ${duplicates} duplicate row(s) were skipped.`, 'warning');
    requestConfirmation('Import CSV transactions?', `${imported.length} valid transaction(s) will be added. ${invalid} invalid and ${duplicates} duplicate row(s) will be skipped. Existing data will not be overwritten.`, () => {
      state.transactions.push(...imported); saveTransactions(); populateCategoryFilter(); refreshApplication(); showToast(`${imported.length} transaction(s) imported successfully.`, 'success');
    });
  } catch (error) {
    console.error(error); showToast('The CSV file could not be read.', 'error');
  }
}

function parseCSV(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i], next = text[i + 1];
    if (char === '"' && quoted && next === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') i++;
      row.push(cell); if (row.some(value => value.trim() !== '')) rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  row.push(cell); if (row.some(value => value.trim() !== '')) rows.push(row);
  return rows;
}

function handleFilterChange() {
  el.customDateRange.classList.toggle('hidden', el.dateFilter.value !== 'custom');
  refreshApplication(false);
}

function resetFilters() {
  el.searchInput.value = ''; el.typeFilter.value = 'all'; el.categoryFilter.value = 'all'; el.dateFilter.value = 'all'; el.sortOption.value = 'newest'; el.startDate.value = ''; el.endDate.value = '';
  el.customDateRange.classList.add('hidden'); refreshApplication(false);
}

function refreshApplication(updateCategories = false) {
  if (updateCategories) populateCategoryFilter();
  renderDashboard();
  applyFilters();
  renderTransactions();
  renderBudget();
  updateCharts();
  generateInsights();
}

function requestConfirmation(title, message, action) {
  state.pendingConfirmAction = action;
  el.modalTitle.textContent = title; el.modalMessage.textContent = message; el.confirmModal.classList.remove('hidden');
  el.modalCancel.focus();
}
function closeConfirmModal() { state.pendingConfirmAction = null; el.confirmModal.classList.add('hidden'); }
function executeConfirmedAction() { const action = state.pendingConfirmAction; closeConfirmModal(); if (typeof action === 'function') action(); }

function showToast(message, type = 'info') {
  const toast = document.createElement('div'); toast.className = `toast ${type}`;
  const icon = document.createElement('i'); icon.className = `fa-solid ${type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-circle-xmark' : type === 'warning' ? 'fa-triangle-exclamation' : 'fa-circle-info'}`;
  const text = document.createElement('p'); text.textContent = message;
  toast.append(icon, text); el.toastContainer.append(toast);
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateY(-6px)'; setTimeout(() => toast.remove(), 250); }, 3400);
}

function formatCurrency(value) {
  const safe = Number.isFinite(Number(value)) ? Number(value) : 0;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: safe % 1 === 0 ? 0 : 2 }).format(safe);
}
function compactCurrency(value) { return new Intl.NumberFormat('en-IN', { notation: 'compact', style: 'currency', currency: 'INR', maximumFractionDigits: 1 }).format(value); }
function formatPercentage(value) { return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0); }
function formatDate(dateString) { return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(parseLocalDate(dateString)); }
function toISODate(date) { const d = new Date(date); if (Number.isNaN(d.getTime())) return toISODate(new Date()); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function parseLocalDate(value) { const [y,m,d] = String(value).split('-').map(Number); return new Date(y || 1970, (m || 1)-1, d || 1); }
function isValidDateString(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !Number.isNaN(parseLocalDate(value).getTime()); }
function startOfDay(date) { const copy = new Date(date); copy.setHours(0,0,0,0); return copy; }
function isCurrentMonth(dateString) { const d = parseLocalDate(dateString), now = new Date(); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); }
function getLastMonths(count) { const result = []; const now = new Date(); for (let i = count - 1; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); result.push({ key: `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`, label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }) }); } return result; }
function sum(values) { return values.reduce((total, value) => total + Number(value || 0), 0); }
function capitalize(value) { return value.charAt(0).toUpperCase() + value.slice(1); }
function generateId() { return window.crypto?.randomUUID?.() || `txn-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`; }
function escapeCsvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
function transactionSignature(item) { return `${item.date}|${item.type}|${item.category}|${Number(item.amount).toFixed(2)}|${item.description.trim().toLowerCase()}`; }
function debounce(fn, delay) { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); }; }

document.addEventListener('DOMContentLoaded', initializeApp);

/* ================= ADVANCED FINANCE MODULES ================= */
const ADVANCED_KEYS = {
  goals: 'smartExpenseTrackerGoals', bills: 'smartExpenseTrackerBills', subscriptions: 'smartExpenseTrackerSubscriptions',
  netWorth: 'smartExpenseTrackerNetWorth', profiles: 'smartExpenseTrackerProfiles', activeProfile: 'smartExpenseTrackerActiveProfile', pin: 'smartExpenseTrackerPin'
};
const advancedState = { goals: [], bills: [], subscriptions: [], netWorth: { assets: 0, liabilities: 0 }, profiles: {}, activeProfile: 'Personal', yearlyChart: null };
const adv = {};

function initializeAdvancedModules() {
  ['goalForm','goalName','goalTarget','goalSaved','goalDate','goalsList','billForm','billName','billAmount','billDueDate','billsList','subscriptionForm','subscriptionName','subscriptionAmount','subscriptionCategory','subscriptionsList','subscriptionMonthly','subscriptionYearly','netWorthForm','assetsAmount','liabilitiesAmount','assetsValue','liabilitiesValue','netWorthValue','analyticsYear','yearlyMetrics','yearlyChart','healthScoreRing','healthScore','healthStatus','healthExplanation','downloadBackupBtn','restoreBackupInput','downloadPdfBtn','profileForm','profileName','profileSelect','pinForm','pinInput','lockNowBtn','pinLockOverlay','unlockPinInput','unlockBtn','unlockError','voiceEntryBtn','voiceStatus','smartSuggestions'].forEach(id => adv[id] = document.getElementById(id));
  loadProfiles(); loadAdvancedData(); bindAdvancedEvents(); populateYearOptions(); refreshAdvancedModules();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./service-worker.js').catch(console.error);
}

function safeJson(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } }
function saveJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { showToast('Unable to save advanced data.', 'error'); return false; } }
function profileKey(base) { return `${base}:${advancedState.activeProfile}`; }

function loadProfiles() {
  advancedState.profiles = safeJson(ADVANCED_KEYS.profiles, {});
  advancedState.activeProfile = localStorage.getItem(ADVANCED_KEYS.activeProfile) || 'Personal';
  if (!advancedState.profiles[advancedState.activeProfile]) {
    advancedState.profiles[advancedState.activeProfile] = { transactions: state.transactions, budget: state.budget };
    saveJson(ADVANCED_KEYS.profiles, advancedState.profiles);
  } else {
    const data = advancedState.profiles[advancedState.activeProfile];
    state.transactions = Array.isArray(data.transactions) ? data.transactions.map(normalizeTransaction).filter(Boolean) : [];
    state.budget = Number(data.budget) || 0;
    localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(state.transactions)); localStorage.setItem(STORAGE_KEYS.budget, String(state.budget));
    refreshApplication(true);
  }
  renderProfiles();
}
function saveCurrentProfileSnapshot() {
  if (!advancedState?.profiles || !advancedState.activeProfile) return;
  advancedState.profiles[advancedState.activeProfile] = { transactions: state.transactions, budget: state.budget };
  saveJson(ADVANCED_KEYS.profiles, advancedState.profiles);
}
function renderProfiles() {
  if (!adv.profileSelect) return;
  adv.profileSelect.replaceChildren();
  Object.keys(advancedState.profiles).sort().forEach(name => adv.profileSelect.add(new Option(name, name, false, name === advancedState.activeProfile)));
}
function switchProfile(name) {
  saveCurrentProfileSnapshot(); advancedState.activeProfile = name; localStorage.setItem(ADVANCED_KEYS.activeProfile, name);
  const data = advancedState.profiles[name] || { transactions: [], budget: 0 };
  state.transactions = (data.transactions || []).map(normalizeTransaction).filter(Boolean); state.budget = Number(data.budget) || 0;
  localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(state.transactions)); localStorage.setItem(STORAGE_KEYS.budget, String(state.budget));
  loadAdvancedData(); populateCategoryFilter(); refreshApplication(); showToast(`Switched to ${name} profile.`, 'success');
}

function loadAdvancedData() {
  advancedState.goals = safeJson(profileKey(ADVANCED_KEYS.goals), []);
  advancedState.bills = safeJson(profileKey(ADVANCED_KEYS.bills), []);
  advancedState.subscriptions = safeJson(profileKey(ADVANCED_KEYS.subscriptions), []);
  advancedState.netWorth = safeJson(profileKey(ADVANCED_KEYS.netWorth), { assets: 0, liabilities: 0 });
}
function saveAdvancedData() {
  saveJson(profileKey(ADVANCED_KEYS.goals), advancedState.goals); saveJson(profileKey(ADVANCED_KEYS.bills), advancedState.bills);
  saveJson(profileKey(ADVANCED_KEYS.subscriptions), advancedState.subscriptions); saveJson(profileKey(ADVANCED_KEYS.netWorth), advancedState.netWorth);
}

function bindAdvancedEvents() {
  adv.goalForm.addEventListener('submit', e => { e.preventDefault(); const name=adv.goalName.value.trim(), target=Number(adv.goalTarget.value), saved=Number(adv.goalSaved.value); if(!name||target<=0||saved<0)return showToast('Enter valid goal details.','error'); advancedState.goals.push({id:generateId(),name,target,saved,date:adv.goalDate.value}); saveAdvancedData(); e.target.reset(); renderGoals(); showToast('Savings goal added.','success'); });
  adv.billForm.addEventListener('submit', e => { e.preventDefault(); const name=adv.billName.value.trim(), amount=Number(adv.billAmount.value), dueDate=adv.billDueDate.value; if(!name||amount<=0||!isValidDateString(dueDate))return showToast('Enter valid bill details.','error'); advancedState.bills.push({id:generateId(),name,amount,dueDate,paid:false}); saveAdvancedData(); e.target.reset(); renderBills(); showToast('Bill reminder added.','success'); });
  adv.subscriptionForm.addEventListener('submit', e => { e.preventDefault(); const name=adv.subscriptionName.value.trim(), amount=Number(adv.subscriptionAmount.value); if(!name||amount<=0)return showToast('Enter valid subscription details.','error'); advancedState.subscriptions.push({id:generateId(),name,amount,category:adv.subscriptionCategory.value}); saveAdvancedData(); e.target.reset(); renderSubscriptions(); showToast('Subscription added.','success'); });
  adv.netWorthForm.addEventListener('submit', e => { e.preventDefault(); const assets=Number(adv.assetsAmount.value)||0, liabilities=Number(adv.liabilitiesAmount.value)||0; if(assets<0||liabilities<0)return showToast('Values cannot be negative.','error'); advancedState.netWorth={assets,liabilities}; saveAdvancedData(); renderNetWorth(); showToast('Net worth updated.','success'); });
  adv.goalsList.addEventListener('click', advancedListAction); adv.billsList.addEventListener('click', advancedListAction); adv.subscriptionsList.addEventListener('click', advancedListAction);
  adv.analyticsYear.addEventListener('change', renderYearlyAnalytics);
  adv.downloadBackupBtn.addEventListener('click', downloadBackup); adv.restoreBackupInput.addEventListener('change', restoreBackup); adv.downloadPdfBtn.addEventListener('click', downloadPdfReport);
  adv.profileForm.addEventListener('submit', e => { e.preventDefault(); const name=adv.profileName.value.trim(); if(!name)return; if(advancedState.profiles[name])return showToast('Profile already exists.','warning'); advancedState.profiles[name]={transactions:[],budget:0}; saveJson(ADVANCED_KEYS.profiles,advancedState.profiles); e.target.reset(); renderProfiles(); switchProfile(name); });
  adv.profileSelect.addEventListener('change', () => switchProfile(adv.profileSelect.value));
  adv.pinForm.addEventListener('submit', e => { e.preventDefault(); const pin=adv.pinInput.value.trim(); if(!/^\d{4}$/.test(pin))return showToast('Enter exactly 4 digits.','error'); localStorage.setItem(ADVANCED_KEYS.pin, pin); e.target.reset(); showToast('PIN saved.','success'); });
  adv.lockNowBtn.addEventListener('click', lockApplication); adv.unlockBtn.addEventListener('click', unlockApplication); adv.unlockPinInput.addEventListener('keydown', e=>{if(e.key==='Enter')unlockApplication();});
  adv.voiceEntryBtn.addEventListener('click', startVoiceEntry);
}

function advancedListAction(e) {
  const b=e.target.closest('button[data-action]'); if(!b)return; const {action,id}=b.dataset;
  if(action==='delete-goal') advancedState.goals=advancedState.goals.filter(x=>x.id!==id);
  if(action==='delete-bill') advancedState.bills=advancedState.bills.filter(x=>x.id!==id);
  if(action==='toggle-bill') {const x=advancedState.bills.find(x=>x.id===id); if(x)x.paid=!x.paid;}
  if(action==='delete-subscription') advancedState.subscriptions=advancedState.subscriptions.filter(x=>x.id!==id);
  saveAdvancedData(); refreshAdvancedModules();
}
function emptyText(text){const p=document.createElement('p');p.className='helper-text';p.textContent=text;return p;}
function actionButton(icon,label,action,id,danger=false){const b=document.createElement('button');b.type='button';b.className=`mini-icon-btn${danger?' danger':''}`;b.dataset.action=action;b.dataset.id=id;b.setAttribute('aria-label',label);b.innerHTML=`<i class="fa-solid ${icon}"></i>`;return b;}
function renderGoals(){adv.goalsList.replaceChildren(); if(!advancedState.goals.length)return adv.goalsList.append(emptyText('No savings goals yet.')); advancedState.goals.forEach(g=>{const pct=Math.min(100,(g.saved/g.target)*100||0), item=document.createElement('div');item.className='stack-item';const main=document.createElement('div');main.className='stack-main';const title=document.createElement('strong');title.textContent=`${g.name} — ${formatCurrency(g.saved)} / ${formatCurrency(g.target)}`;const meta=document.createElement('small');meta.textContent=`${formatPercentage(pct)}%${g.date?` • Target ${formatDate(g.date)}`:''}`;const prog=document.createElement('div');prog.className='goal-progress';const fill=document.createElement('span');fill.style.width=`${pct}%`;prog.append(fill);main.append(title,meta,prog);item.append(main,actionButton('fa-trash','Delete goal','delete-goal',g.id,true));adv.goalsList.append(item);});}
function renderBills(){adv.billsList.replaceChildren();if(!advancedState.bills.length)return adv.billsList.append(emptyText('No bill reminders yet.'));const today=toISODate(new Date());advancedState.bills.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).forEach(x=>{const item=document.createElement('div');item.className=`stack-item ${x.paid?'paid':''}`;const main=document.createElement('div');main.className='stack-main';const t=document.createElement('strong');t.textContent=`${x.name} — ${formatCurrency(x.amount)}`;const m=document.createElement('small');m.className=!x.paid&&x.dueDate<today?'overdue':'';m.textContent=x.paid?`Paid • ${formatDate(x.dueDate)}`:`Due ${formatDate(x.dueDate)}${x.dueDate<today?' • Overdue':''}`;main.append(t,m);const actions=document.createElement('div');actions.className='stack-actions';actions.append(actionButton(x.paid?'fa-rotate-left':'fa-check',x.paid?'Mark unpaid':'Mark paid','toggle-bill',x.id),actionButton('fa-trash','Delete bill','delete-bill',x.id,true));item.append(main,actions);adv.billsList.append(item);});}
function renderSubscriptions(){adv.subscriptionsList.replaceChildren();const monthly=sum(advancedState.subscriptions.map(x=>x.amount));adv.subscriptionMonthly.textContent=formatCurrency(monthly);adv.subscriptionYearly.textContent=formatCurrency(monthly*12);if(!advancedState.subscriptions.length)return adv.subscriptionsList.append(emptyText('No subscriptions added.'));advancedState.subscriptions.forEach(x=>{const item=document.createElement('div');item.className='stack-item';const main=document.createElement('div');main.className='stack-main';const t=document.createElement('strong');t.textContent=`${x.name} — ${formatCurrency(x.amount)}/month`;const m=document.createElement('small');m.textContent=x.category;main.append(t,m);item.append(main,actionButton('fa-trash','Delete subscription','delete-subscription',x.id,true));adv.subscriptionsList.append(item);});}
function renderNetWorth(){const {assets,liabilities}=advancedState.netWorth;adv.assetsValue.textContent=formatCurrency(assets);adv.liabilitiesValue.textContent=formatCurrency(liabilities);adv.netWorthValue.textContent=formatCurrency(assets-liabilities);adv.assetsAmount.value=assets||'';adv.liabilitiesAmount.value=liabilities||'';}

function populateYearOptions(){const years=[...new Set([new Date().getFullYear(),...state.transactions.map(t=>parseLocalDate(t.date).getFullYear())])].sort((a,b)=>b-a);const current=Number(adv.analyticsYear.value)||new Date().getFullYear();adv.analyticsYear.replaceChildren();years.forEach(y=>adv.analyticsYear.add(new Option(y,y,false,y===current)));}
function renderYearlyAnalytics(){const year=Number(adv.analyticsYear.value)||new Date().getFullYear(), rows=state.transactions.filter(t=>parseLocalDate(t.date).getFullYear()===year), income=sum(rows.filter(t=>t.type==='income').map(t=>t.amount)), expense=sum(rows.filter(t=>t.type==='expense').map(t=>t.amount));const months=Array.from({length:12},(_,i)=>({label:new Date(year,i,1).toLocaleDateString('en-IN',{month:'short'}),income:0,expense:0}));rows.forEach(t=>months[parseLocalDate(t.date).getMonth()][t.type]+=t.amount);const best=months.reduce((a,b)=>(b.income-b.expense)>(a.income-a.expense)?b:a,months[0]);adv.yearlyMetrics.replaceChildren();[['Annual Income',income],['Annual Expense',expense],['Annual Savings',income-expense],['Monthly Average Expense',expense/12],['Best Savings Month',best.label]].forEach(([label,value])=>{const d=document.createElement('div'),s=document.createElement('span'),st=document.createElement('strong');s.textContent=label;st.textContent=typeof value==='number'?formatCurrency(value):value;d.append(s,st);adv.yearlyMetrics.append(d);});if(advancedState.yearlyChart)advancedState.yearlyChart.destroy();const empty=adv.yearlyChart.parentElement.querySelector('.chart-empty');if(!rows.length){adv.yearlyChart.classList.add('hidden');empty.classList.remove('hidden');return;}adv.yearlyChart.classList.remove('hidden');empty.classList.add('hidden');advancedState.yearlyChart=new Chart(adv.yearlyChart,{type:'bar',data:{labels:months.map(m=>m.label),datasets:[{label:'Income',data:months.map(m=>m.income)},{label:'Expense',data:months.map(m=>m.expense)}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:getComputedStyle(document.documentElement).getPropertyValue('--text-primary')}}},scales:{x:{ticks:{color:getComputedStyle(document.documentElement).getPropertyValue('--text-muted')}},y:{beginAtZero:true,ticks:{color:getComputedStyle(document.documentElement).getPropertyValue('--text-muted'),callback:v=>compactCurrency(v)}}}}});}
function renderHealthScore(){const summary=calculateSummary(state.transactions), monthly=state.transactions.filter(t=>isCurrentMonth(t.date)), income=sum(monthly.filter(t=>t.type==='income').map(t=>t.amount)), expense=sum(monthly.filter(t=>t.type==='expense').map(t=>t.amount));if(!state.transactions.length){adv.healthScore.textContent='0';adv.healthStatus.textContent='No Data';adv.healthExplanation.textContent='Add income, expenses and a budget to calculate your score.';adv.healthScoreRing.style.setProperty('--score','0%');return;}const savingsRate=income>0?Math.max(0,Math.min(1,(income-expense)/income)):0,budgetScore=state.budget>0?Math.max(0,Math.min(1,1-(expense/state.budget-0.7))):0.5,balanceScore=summary.currentBalance>=0?1:0;const score=Math.round((savingsRate*.5+budgetScore*.3+balanceScore*.2)*100);adv.healthScore.textContent=score;adv.healthScoreRing.style.setProperty('--score',`${score}%`);adv.healthStatus.textContent=score>=80?'Excellent':score>=60?'Good':score>=40?'Needs Attention':'Critical';adv.healthExplanation.textContent=score>=60?'Your savings and spending balance are generally healthy.':'Improve savings and reduce budget pressure to increase this score.';}
function renderSmartSuggestions(){adv.smartSuggestions.replaceChildren();const month=state.transactions.filter(t=>isCurrentMonth(t.date)), expenses=month.filter(t=>t.type==='expense'), income=sum(month.filter(t=>t.type==='income').map(t=>t.amount)), expense=sum(expenses.map(t=>t.amount));const suggestions=[];if(!state.transactions.length)suggestions.push('Add your first transaction to receive personalised suggestions.');else{const by={};expenses.forEach(t=>by[t.category]=(by[t.category]||0)+t.amount);const top=Object.entries(by).sort((a,b)=>b[1]-a[1])[0];if(top)suggestions.push(`${top[0]} is your highest expense category at ${formatCurrency(top[1])}. A 10% reduction could save ${formatCurrency(top[1]*.1)}.`);if(income>0)suggestions.push(`Your current-month savings rate is ${formatPercentage(((income-expense)/income)*100)}%. Aim for at least 20% where practical.`);if(state.budget>0){const pct=expense/state.budget*100;suggestions.push(`You have used ${formatPercentage(pct)}% of your budget.${pct>90?' Pause non-essential spending.':' Continue tracking regularly.'}`);}if(advancedState.subscriptions.length)suggestions.push(`Subscriptions cost ${formatCurrency(sum(advancedState.subscriptions.map(x=>x.amount))*12)} per year. Review unused services.`);const overdue=advancedState.bills.filter(x=>!x.paid&&x.dueDate<toISODate(new Date())).length;if(overdue)suggestions.push(`${overdue} bill reminder(s) are overdue. Mark them paid or take action.`);}suggestions.slice(0,6).forEach(text=>{const d=document.createElement('article');d.className='insight-card';const i=document.createElement('i');i.className='fa-solid fa-lightbulb';const p=document.createElement('p');p.textContent=text;d.append(i,p);adv.smartSuggestions.append(d);});}

function downloadBackup(){saveCurrentProfileSnapshot();const payload={app:'Smart Expense Tracker',version:2,exportedAt:new Date().toISOString(),profiles:advancedState.profiles,activeProfile:advancedState.activeProfile,advanced:{}};Object.keys(advancedState.profiles).forEach(name=>payload.advanced[name]={goals:safeJson(`${ADVANCED_KEYS.goals}:${name}`,[]),bills:safeJson(`${ADVANCED_KEYS.bills}:${name}`,[]),subscriptions:safeJson(`${ADVANCED_KEYS.subscriptions}:${name}`,[]),netWorth:safeJson(`${ADVANCED_KEYS.netWorth}:${name}`,{assets:0,liabilities:0})});downloadBlob(JSON.stringify(payload,null,2),`smart-expense-backup-${toISODate(new Date())}.json`,'application/json');showToast('Backup downloaded.','success');}
function restoreBackup(e){const file=e.target.files[0];e.target.value='';if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const data=JSON.parse(reader.result);if(!data.profiles||typeof data.profiles!=='object')throw new Error();requestConfirmation('Restore backup?','Existing profile data will be replaced by this backup.',()=>{advancedState.profiles=data.profiles;advancedState.activeProfile=data.activeProfile&&data.profiles[data.activeProfile]?data.activeProfile:Object.keys(data.profiles)[0];saveJson(ADVANCED_KEYS.profiles,advancedState.profiles);localStorage.setItem(ADVANCED_KEYS.activeProfile,advancedState.activeProfile);Object.entries(data.advanced||{}).forEach(([name,v])=>{saveJson(`${ADVANCED_KEYS.goals}:${name}`,v.goals||[]);saveJson(`${ADVANCED_KEYS.bills}:${name}`,v.bills||[]);saveJson(`${ADVANCED_KEYS.subscriptions}:${name}`,v.subscriptions||[]);saveJson(`${ADVANCED_KEYS.netWorth}:${name}`,v.netWorth||{assets:0,liabilities:0});});renderProfiles();switchProfile(advancedState.activeProfile);showToast('Backup restored successfully.','success');});}catch{showToast('Invalid backup file.','error');}};reader.readAsText(file);}
function downloadBlob(content,name,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);}
function downloadPdfReport(){if(!window.jspdf)return showToast('PDF library is unavailable. Check internet connection.','error');const {jsPDF}=window.jspdf,doc=new jsPDF(),summary=calculateSummary(state.transactions);doc.setFontSize(18);doc.text('Smart Personal Expense Tracker Report',14,18);doc.setFontSize(10);doc.text(`Profile: ${advancedState.activeProfile}`,14,26);doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`,14,32);doc.setFontSize(12);doc.text(`Total Income: ${formatCurrency(summary.totalIncome)}`,14,44);doc.text(`Total Expense: ${formatCurrency(summary.totalExpense)}`,14,51);doc.text(`Current Balance: ${formatCurrency(summary.currentBalance)}`,14,58);doc.text(`Monthly Budget: ${formatCurrency(state.budget)}`,14,65);doc.text(`Net Worth: ${formatCurrency(advancedState.netWorth.assets-advancedState.netWorth.liabilities)}`,14,72);doc.setFontSize(11);doc.text('Recent Transactions',14,84);let y=92;state.transactions.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,18).forEach(t=>{doc.text(`${formatDate(t.date)} | ${capitalize(t.type)} | ${t.category} | ${formatCurrency(t.amount)}`.slice(0,95),14,y);y+=7;});doc.save(`expense-report-${advancedState.activeProfile}-${toISODate(new Date())}.pdf`);showToast('PDF report downloaded.','success');}

function lockApplication(){const pin=localStorage.getItem(ADVANCED_KEYS.pin);if(!pin)return showToast('Set a 4-digit PIN first.','warning');adv.unlockPinInput.value='';adv.unlockError.textContent='';adv.pinLockOverlay.classList.remove('hidden');adv.unlockPinInput.focus();}
function unlockApplication(){const pin=localStorage.getItem(ADVANCED_KEYS.pin);if(adv.unlockPinInput.value===pin){adv.pinLockOverlay.classList.add('hidden');adv.unlockError.textContent='';showToast('Application unlocked.','success');}else adv.unlockError.textContent='Incorrect PIN.';}
function startVoiceEntry() {
  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Recognition) {
    showToast("Voice recognition is not supported in this browser.", "error");
    return;
  }

  const recognition = new Recognition();

  recognition.lang = "en-IN";
  recognition.interimResults = false;
  recognition.continuous = false;
  recognition.maxAlternatives = 3;

  showToast("Speak now. Example: Food expense 500 rupees.", "info");

  recognition.onresult = function (event) {
    const alternatives = Array.from(event.results[0]).map(result =>
      result.transcript.toLowerCase().trim()
    );

    const text = alternatives.join(" ");
    alert("Recognized: " + text);
console.log("Recognized:", text);
    console.log("Voice recognized:", alternatives);

    const amount = extractVoiceAmount(text);

    if (!amount) {
      showToast(
        `Amount not understood. Recognized: "${alternatives[0]}"`,
        "error"
      );
      return;
    }

    const isIncome =
      /\b(income|salary|bonus|freelance|credit|received|earning)\b/i.test(text);

    const isExpense =
      /\b(expense|spent|spend|food|travel|shopping|rent|bill|medical)\b/i.test(
        text
      );

    const type = isIncome && !isExpense ? "income" : "expense";

    const amountInput =
      document.getElementById("amount") ||
      document.querySelector('input[name="amount"]');

    if (amountInput) {
      amountInput.value = amount;
      amountInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    setVoiceTransactionType(type);
    setVoiceCategory(text, type);

    const descriptionInput =
      document.getElementById("description") ||
      document.querySelector('textarea[name="description"]');

    if (descriptionInput) {
      descriptionInput.value = alternatives[0];
      descriptionInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    showToast(`Amount ₹${Number(amount).toLocaleString("en-IN")} detected.`, "success");
  };

  recognition.onerror = function (event) {
    console.error("Voice recognition error:", event.error);

    const messages = {
      "not-allowed": "Microphone permission denied.",
      "no-speech": "No speech detected. Please speak again.",
      "audio-capture": "Microphone is not available.",
      network: "Voice recognition needs an internet connection."
    };

    showToast(
      messages[event.error] || `Voice error: ${event.error}`,
      "error"
    );
  };
recognition.onstart = () => {
    console.log("Started");
};

recognition.onspeechstart = () => {
    console.log("Speech Started");
};

recognition.onspeechend = () => {
    console.log("Speech Ended");
};

recognition.onend = () => {
    console.log("Recognition Ended");
};
recognition.onstart = () => console.log("Started");
recognition.onaudiostart = () => console.log("Audio Started");
recognition.onsoundstart = () => console.log("Sound Started");
recognition.onspeechstart = () => console.log("Speech Started");
recognition.onspeechend = () => console.log("Speech Ended");
recognition.onerror = event => console.log("Voice Error:", event.error);
recognition.onend = () => console.log("Recognition Ended");
  recognition.start();
}

function extractVoiceAmount(text) {
  const cleaned = text
    .toLowerCase()
    .replace(/₹/g, " ")
    .replace(/,/g, "")
    .replace(/\brupees?\b/g, " ")
    .replace(/\brs\.?\b/g, " ")
    .trim();

  const digitMatch = cleaned.match(/\b\d+(?:\.\d{1,2})?\b/);

  if (digitMatch) {
    return Number(digitMatch[0]);
  }

  return wordsToNumber(cleaned);
}

function wordsToNumber(text) {
  const smallNumbers = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90
  };

  const multipliers = {
    hundred: 100,
    thousand: 1000,
    lakh: 100000,
    lakhs: 100000
  };

  const words = text
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let foundNumberWord = false;

  for (const word of words) {
    if (Object.prototype.hasOwnProperty.call(smallNumbers, word)) {
      current += smallNumbers[word];
      foundNumberWord = true;
      continue;
    }

    if (word === "hundred") {
      current = (current || 1) * 100;
      foundNumberWord = true;
      continue;
    }

    if (word === "thousand") {
      total += (current || 1) * 1000;
      current = 0;
      foundNumberWord = true;
      continue;
    }

    if (word === "lakh" || word === "lakhs") {
      total += (current || 1) * 100000;
      current = 0;
      foundNumberWord = true;
    }
  }

  const result = total + current;
  return foundNumberWord && result > 0 ? result : null;
}

function setVoiceTransactionType(type) {
  const incomeButton =
    document.getElementById("incomeBtn") ||
    document.querySelector('[data-type="income"]');

  const expenseButton =
    document.getElementById("expenseBtn") ||
    document.querySelector('[data-type="expense"]');

  if (type === "income" && incomeButton) {
    incomeButton.click();
  }

  if (type === "expense" && expenseButton) {
    expenseButton.click();
  }
}

function setVoiceCategory(text, type) {
  const categorySelect =
    document.getElementById("category") ||
    document.querySelector('select[name="category"]');

  if (!categorySelect) return;

  const categoryMap = {
    food: ["food", "hotel", "restaurant", "grocery"],
    travel: ["travel", "bus", "train", "petrol", "fuel", "taxi"],
    shopping: ["shopping", "dress", "clothes"],
    bills: ["bill", "electricity", "internet", "mobile"],
    medical: ["medical", "hospital", "medicine"],
    rent: ["rent", "house"],
    salary: ["salary"],
    freelance: ["freelance"],
    bonus: ["bonus"]
  };

  const detectedCategory = Object.entries(categoryMap).find(([, words]) =>
    words.some(word => text.includes(word))
  );

  if (!detectedCategory) return;

  const wanted = detectedCategory[0];

  const matchingOption = Array.from(categorySelect.options).find(option =>
    option.value.toLowerCase().includes(wanted) ||
    option.textContent.toLowerCase().includes(wanted)
  );

  if (matchingOption) {
    categorySelect.value = matchingOption.value;
    categorySelect.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
function refreshAdvancedModules(){if(!adv.goalsList)return;renderGoals();renderBills();renderSubscriptions();renderNetWorth();populateYearOptions();renderYearlyAnalytics();renderHealthScore();renderSmartSuggestions();renderProfiles();}
