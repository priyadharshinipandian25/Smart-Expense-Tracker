
'use strict';

/* =========================================================
   SMART EXPENSE TRACKER
   Complete Corrected Application JavaScript
   ========================================================= */

/* ---------- 1. STORAGE ---------- */

const STORAGE = {
  transactions: 'smartExpenseTrackerTransactions',
  theme: 'smartExpenseTrackerTheme',
  budget: 'smartExpenseTrackerBudget',
  goals: 'smartExpenseTrackerGoals',
  bills: 'smartExpenseTrackerBills',
  subscriptions: 'smartExpenseTrackerSubscriptions',
  networth: 'smartExpenseTrackerNetWorth',
  profiles: 'smartExpenseTrackerProfiles',
  activeProfile: 'smartExpenseTrackerActiveProfile',
  pin: 'smartExpenseTrackerPin'
};

const CATEGORIES = {
  income: [
    'Salary', 'Freelance', 'Business', 'Investment',
    'Bonus', 'Gift', 'Other Income'
  ],
  expense: [
    'Food', 'Travel', 'Shopping', 'Bills',
    'Entertainment', 'Healthcare', 'Education',
    'Groceries', 'Rent', 'Other Expense'
  ]
};

const CATEGORY_ICONS = {
  Salary: '💼',
  Freelance: '💻',
  Business: '🏢',
  Investment: '📈',
  Bonus: '🎁',
  Gift: '🎀',
  'Other Income': '💰',
  Food: '🍔',
  Travel: '🚕',
  Shopping: '🛍️',
  Bills: '🧾',
  Entertainment: '🎬',
  Healthcare: '🏥',
  Education: '📚',
  Groceries: '🛒',
  Rent: '🏠',
  'Other Expense': '💳'
};

const PAGE_INFO = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Your financial overview at a glance'
  },
  transactions: {
    title: 'Transactions',
    subtitle: 'Manage all your income and expenses'
  },
  budget: {
    title: 'Budget Management',
    subtitle: 'Plan your monthly spending'
  },
  analytics: {
    title: 'Analytics',
    subtitle: 'Understand your financial patterns'
  },
  goals: {
    title: 'Savings Goals',
    subtitle: 'Track your savings targets'
  },
  bills: {
    title: 'Bill Reminders',
    subtitle: 'Keep track of upcoming payments'
  },
  subscriptions: {
    title: 'Subscriptions',
    subtitle: 'Manage recurring payments'
  },
  networth: {
    title: 'Net Worth',
    subtitle: 'Track your assets and liabilities'
  },
  insights: {
    title: 'Smart Insights',
    subtitle: 'Understand your financial health'
  },
  settings: {
    title: 'Settings',
    subtitle: 'Manage your profile and preferences'
  }
};

/* ---------- 2. APPLICATION STATE ---------- */

let transactions = [];
let goals = [];
let bills = [];
let subscriptions = [];
let budget = 0;
let netWorth = { assets: 0, liabilities: 0 };
let charts = {};
let pendingConfirmAction = null;
let deferredInstallPrompt = null;
let activePage = 'dashboard';
let profiles = ['Default'];
let activeProfile = 'Default';

const $ = id => document.getElementById(id);

/* ---------- 3. STORAGE HELPERS ---------- */

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch (error) {
    console.error('Storage read error:', error);
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error('Storage error:', error);
    showToast(
      'Unable to save data. Browser storage may be full.',
      'error'
    );
  }
}

function generateId() {
  return window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* ---------- 4. PROFILE-AWARE STORAGE ---------- */

function profileKey(baseKey) {
  if (activeProfile === 'Default') return baseKey;

  return `${baseKey}_${activeProfile.replace(/[^a-z0-9]/gi, '_')}`;
}

function saveTransactions() {
  writeStorage(profileKey(STORAGE.transactions), transactions);
}

function saveGoals() {
  writeStorage(profileKey(STORAGE.goals), goals);
}

function saveBills() {
  writeStorage(profileKey(STORAGE.bills), bills);
}

function saveSubscriptions() {
  writeStorage(profileKey(STORAGE.subscriptions), subscriptions);
}

function saveBudget() {
  writeStorage(profileKey(STORAGE.budget), budget);
}

function saveNetWorth() {
  writeStorage(profileKey(STORAGE.networth), netWorth);
}

function loadProfileData() {
  transactions = readStorage(profileKey(STORAGE.transactions), []);
  goals = readStorage(profileKey(STORAGE.goals), []);
  bills = readStorage(profileKey(STORAGE.bills), []);
  subscriptions = readStorage(profileKey(STORAGE.subscriptions), []);

  budget = Number(readStorage(profileKey(STORAGE.budget), 0)) || 0;

  netWorth = readStorage(profileKey(STORAGE.networth), {
    assets: 0,
    liabilities: 0
  });

  if (!Array.isArray(transactions)) transactions = [];
  if (!Array.isArray(goals)) goals = [];
  if (!Array.isArray(bills)) bills = [];
  if (!Array.isArray(subscriptions)) subscriptions = [];

  if (!netWorth || typeof netWorth !== 'object') {
    netWorth = { assets: 0, liabilities: 0 };
  }

  netWorth = {
    assets: Number(netWorth.assets) || 0,
    liabilities: Number(netWorth.liabilities) || 0
  };
}

/* ---------- 5. GENERAL HELPERS ---------- */

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[character]);
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(Number(value) || 0);
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function getCurrentMonthTransactions() {
  const month = localDateString().slice(0, 7);

  return transactions.filter(item =>
    item.date?.startsWith(month)
  );
}

function getIncome(items = transactions) {
  return items
    .filter(item => item.type === 'income')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function getExpense(items = transactions) {
  return items
    .filter(item => item.type === 'expense')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function showToast(message, type = 'success') {
  const container = $('toastContainer');

  if (!container) {
    console.log(message);
    return;
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;

  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('show'));

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function askConfirmation(title, message, callback) {
  const modal = $('confirmModal');

  if (!modal) {
    if (window.confirm(message)) callback();
    return;
  }

  $('modalTitle').textContent = title;
  $('modalMessage').textContent = message;

  pendingConfirmAction = callback;

  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
}

function closeConfirmation() {
  const modal = $('confirmModal');

  if (modal) {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }

  pendingConfirmAction = null;
}

function setText(id, value) {
  const element = $(id);

  if (element) element.textContent = value;
}

function setHTML(id, value) {
  const element = $(id);

  if (element) element.innerHTML = value;
}

function setDefaultDate() {
  if ($('transactionDate') && !$('transactionDate').value) {
    $('transactionDate').value = localDateString();
  }

  if ($('billDueDate') && !$('billDueDate').value) {
    $('billDueDate').value = localDateString();
  }
}

/* ---------- 6. NAVIGATION ---------- */

function navigateToPage(pageName) {
  if (!PAGE_INFO[pageName]) return;

  activePage = pageName;

  document.querySelectorAll('.app-page').forEach(page => {
    const isTarget = page.dataset.page === pageName;

    page.classList.toggle('active-page', isTarget);
    page.classList.toggle('hidden', !isTarget);
  });

  document.querySelectorAll('[data-page-target]').forEach(link => {
    const isActive = link.dataset.pageTarget === pageName;

    link.classList.toggle('active', isActive);
    link.classList.toggle('active-link', isActive);

    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  setText('pageTitle', PAGE_INFO[pageName].title);
  setText('pageSubtitle', PAGE_INFO[pageName].subtitle);

  closeSidebar();

  if (pageName === 'analytics') renderCharts();
  if (pageName === 'dashboard') renderDashboard();

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
}

function openSidebar() {
  const sidebar = $('sidebar');

  if (sidebar) {
    sidebar.classList.add('sidebar-open');
  }

  document.body.classList.add('sidebar-open');
}

function closeSidebar() {
  const sidebar = $('sidebar');

  if (sidebar) {
    sidebar.classList.remove('sidebar-open');
  }

  document.body.classList.remove('sidebar-open');
}

function initializeNavigation() {
  document.querySelectorAll('[data-page-target]').forEach(button => {
    button.addEventListener('click', event => {
      event.preventDefault();
      navigateToPage(button.dataset.pageTarget);
    });
  });

  $('menuToggle')?.addEventListener('click', () => {
    const sidebar = $('sidebar');

    if (sidebar?.classList.contains('sidebar-open')) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  document.addEventListener('click', event => {
    const sidebar = $('sidebar');
    const menuToggle = $('menuToggle');

    if (!sidebar || !sidebar.classList.contains('sidebar-open')) {
      return;
    }

    if (
      !sidebar.contains(event.target) &&
      !menuToggle?.contains(event.target)
    ) {
      closeSidebar();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeSidebar();
      closeConfirmation();
    }
  });

  navigateToPage('dashboard');
}

/* ---------- 7. THEME ---------- */

function loadTheme() {
  const savedTheme = readStorage(STORAGE.theme, 'dark');
  const theme = savedTheme === 'light' ? 'light' : 'dark';

  document.documentElement.dataset.theme = theme;
  document.body.dataset.theme = theme;
}

function toggleTheme() {
  const current = readStorage(STORAGE.theme, 'dark');
  const next = current === 'dark' ? 'light' : 'dark';

  writeStorage(STORAGE.theme, next);

  document.documentElement.dataset.theme = next;
  document.body.dataset.theme = next;

  showToast(`${next === 'dark' ? 'Dark' : 'Light'} theme enabled`);

  renderCharts();
}

/* ---------- 8. TRANSACTION FORM ---------- */

function getSelectedType() {
  return document.querySelector(
    'input[name="type"]:checked'
  )?.value || 'expense';
}

function populateCategoryOptions(selected = '') {
  const categorySelect = $('category');

  if (!categorySelect) return;

  const type = getSelectedType();
  const options = CATEGORIES[type] || CATEGORIES.expense;

  categorySelect.innerHTML =
    '<option value="">Select category</option>' +
    options.map(category =>
      `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
    ).join('');

  if (selected && options.includes(selected)) {
    categorySelect.value = selected;
  }
}

function resetTransactionForm() {
  $('transactionForm')?.reset();

  if ($('editingId')) $('editingId').value = '';

  const expenseRadio = document.querySelector(
    'input[name="type"][value="expense"]'
  );

  if (expenseRadio) expenseRadio.checked = true;

  populateCategoryOptions();
  setDefaultDate();

  setText('formTitle', 'Add Transaction');
  setText('submitTransactionBtn', 'Add Transaction');

  $('cancelEditBtn')?.classList.add('hidden');

  ['amountError', 'categoryError', 'dateError'].forEach(id => {
    setText(id, '');
  });

  setText('descriptionCount', '0');
}

function validateTransaction() {
  let valid = true;

  const amount = Number($('amount')?.value);
  const category = $('category')?.value;
  const date = $('transactionDate')?.value;

  setText('amountError', '');
  setText('categoryError', '');
  setText('dateError', '');

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('amountError', 'Enter a valid amount greater than zero.');
    valid = false;
  }

  if (!category) {
    setText('categoryError', 'Please select a category.');
    valid = false;
  }

  if (!date || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) {
    setText('dateError', 'Please select a valid date.');
    valid = false;
  }

  return valid;
}

function handleTransactionSubmit(event) {
  event.preventDefault();

  if (!validateTransaction()) return;

  const editingId = $('editingId')?.value;

  const transaction = {
    id: editingId || generateId(),
    type: getSelectedType(),
    amount: Number($('amount').value),
    category: $('category').value,
    date: $('transactionDate').value,
    description: $('description')?.value.trim() || '',
    createdAt: new Date().toISOString()
  };

  if (editingId) {
    transactions = transactions.map(item =>
      item.id === editingId
        ? { ...item, ...transaction }
        : item
    );

    showToast('Transaction updated successfully');
  } else {
    transactions.unshift(transaction);
    showToast('Transaction added successfully');
  }

  saveTransactions();

  resetTransactionForm();
  refreshApplication();
}

function editTransaction(id) {
  const item = transactions.find(transaction => transaction.id === id);

  if (!item) return;

  const radio = document.querySelector(
    `input[name="type"][value="${item.type}"]`
  );

  if (radio) radio.checked = true;

  populateCategoryOptions(item.category);

  $('editingId').value = item.id;
  $('amount').value = item.amount;
  $('category').value = item.category;
  $('transactionDate').value = item.date;
  $('description').value = item.description || '';

  setText('descriptionCount', String(
    $('description')?.value.length || 0
  ));

  setText('formTitle', 'Edit Transaction');
  setText('submitTransactionBtn', 'Update Transaction');

  $('cancelEditBtn')?.classList.remove('hidden');

  navigateToPage('transactions');

  $('amount')?.focus();
}

function deleteTransaction(id) {
  askConfirmation(
    'Delete Transaction',
    'Are you sure you want to delete this transaction?',
    () => {
      transactions = transactions.filter(item => item.id !== id);

      saveTransactions();
      closeConfirmation();
      refreshApplication();

      showToast('Transaction deleted');
    }
  );
}

/* ---------- 9. TRANSACTION FILTERS ---------- */

function getFilteredTransactions() {
  const search = ($('searchInput')?.value || '').toLowerCase().trim();
  const type = $('typeFilter')?.value || 'all';
  const category = $('categoryFilter')?.value || 'all';
  const dateFilter = $('dateFilter')?.value || 'all';
  const sort = $('sortOption')?.value || 'newest';

  let result = [...transactions];

  if (search) {
    result = result.filter(item =>
      `${item.description || ''} ${item.category || ''} ${item.amount}`
        .toLowerCase()
        .includes(search)
    );
  }

  if (type !== 'all') {
    result = result.filter(item => item.type === type);
  }

  if (category !== 'all') {
    result = result.filter(item => item.category === category);
  }

  const today = localDateString();
  const currentMonth = today.slice(0, 7);

  if (dateFilter === 'today') {
    result = result.filter(item => item.date === today);
  } else if (dateFilter === 'week') {
    const start = new Date();

    start.setDate(start.getDate() - 6);

    const startDate = localDateString(start);

    result = result.filter(item =>
      item.date >= startDate && item.date <= today
    );
  } else if (dateFilter === 'month') {
    result = result.filter(item =>
      item.date?.startsWith(currentMonth)
    );
  } else if (dateFilter === 'custom') {
    const start = $('startDate')?.value;
    const end = $('endDate')?.value;

    if (start) {
      result = result.filter(item => item.date >= start);
    }

    if (end) {
      result = result.filter(item => item.date <= end);
    }
  }

  if (sort === 'newest') {
    result.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  if (sort === 'oldest') {
    result.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }

  if (sort === 'highest') {
    result.sort((a, b) => b.amount - a.amount);
  }

  if (sort === 'lowest') {
    result.sort((a, b) => a.amount - b.amount);
  }

  if (sort === 'category') {
    result.sort((a, b) =>
      (a.category || '').localeCompare(b.category || '')
    );
  }

  return result;
}

function populateCategoryFilter() {
  const select = $('categoryFilter');

  if (!select) return;

  const previous = select.value || 'all';

  const all = [
    ...new Set([
      ...CATEGORIES.income,
      ...CATEGORIES.expense
    ])
  ];

  select.innerHTML =
    '<option value="all">All Categories</option>' +
    all.map(item =>
      `<option value="${escapeHTML(item)}">${escapeHTML(item)}</option>`
    ).join('');

  select.value = all.includes(previous) ? previous : 'all';
}

function resetFilters() {
  [
    'searchInput',
    'typeFilter',
    'categoryFilter',
    'dateFilter',
    'sortOption',
    'startDate',
    'endDate'
  ].forEach(id => {
    const element = $(id);

    if (element) {
      element.value = [
        'typeFilter',
        'categoryFilter',
        'dateFilter'
      ].includes(id) ? 'all' : '';
    }
  });

  $('customDateRange')?.classList.add('hidden');

  renderTransactions();
}

/* ---------- 10. TRANSACTION TABLES ---------- */

function transactionRow(item) {
  const icon = CATEGORY_ICONS[item.category] || '💳';
  const sign = item.type === 'income' ? '+' : '-';

  return `
    <tr>
      <td>${escapeHTML(item.date)}</td>

      <td>
        <span class="category-icon">${icon}</span>
        ${escapeHTML(item.category)}
      </td>

      <td>${escapeHTML(item.description || '—')}</td>

      <td>
        <span class="transaction-type ${item.type}">
          ${item.type === 'income' ? 'Income' : 'Expense'}
        </span>
      </td>

      <td class="${item.type === 'income' ? 'income-text' : 'expense-text'}">
        ${sign}${formatCurrency(item.amount)}
      </td>

      <td>
        <button type="button"
          class="table-action"
          data-edit-id="${escapeHTML(item.id)}"
          title="Edit">✏️</button>

        <button type="button"
          class="table-action"
          data-delete-id="${escapeHTML(item.id)}"
          title="Delete">🗑️</button>
      </td>
    </tr>
  `;
}

function renderDashboardTransactions() {
  const body = $('transactionTableBody');

  if (!body) return;

  const recent = [...transactions]
    .sort((a, b) =>
      (b.date || '').localeCompare(a.date || '')
    )
    .slice(0, 5);

  body.innerHTML = recent.map(transactionRow).join('');

  $('transactionEmpty')?.classList.toggle(
    'hidden',
    recent.length > 0
  );

  $('transactionTableWrapper')?.classList.toggle(
    'hidden',
    recent.length === 0
  );

  setText('transactionCount', `${transactions.length} transactions`);
}

function createTransactionsPageTable() {
  const placeholder = document.querySelector(
    '.transaction-table-placeholder'
  );

  if (!placeholder || placeholder.dataset.tableCreated === 'true') {
    return;
  }

  placeholder.dataset.tableCreated = 'true';

  placeholder.innerHTML = `
    <div class="table-responsive">
      <table class="transaction-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Description</th>
            <th>Type</th>
            <th>Amount</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody id="allTransactionTableBody"></tbody>
      </table>
    </div>

    <p id="allTransactionsEmpty" class="empty-state hidden">
      No transactions found. Add your first transaction.
    </p>

    <p id="allTransactionsNoResults" class="empty-state hidden">
      No transactions match your filters.
    </p>
  `;
}

function renderTransactions() {
  createTransactionsPageTable();

  const filtered = getFilteredTransactions();
  const body = $('allTransactionTableBody');

  if (body) {
    body.innerHTML = filtered.map(transactionRow).join('');
  }

  const empty = $('allTransactionsEmpty');
  const noResults = $('allTransactionsNoResults');

  if (empty) {
    empty.classList.toggle('hidden', transactions.length > 0);
  }

  if (noResults) {
    noResults.classList.toggle(
      'hidden',
      !(transactions.length > 0 && filtered.length === 0)
    );
  }

  $('noResults')?.classList.toggle(
    'hidden',
    !(transactions.length > 0 && filtered.length === 0)
  );

  renderDashboardTransactions();
}

/* ---------- 11. DASHBOARD ---------- */

function renderDashboard() {
  const income = getIncome();
  const expense = getExpense();
  const balance = income - expense;

  const currentMonth = getCurrentMonthTransactions();

  const monthlyIncome = getIncome(currentMonth);
  const monthlyExpense = getExpense(currentMonth);

  const monthlySavings = monthlyIncome - monthlyExpense;

  const savingsPercentage = monthlyIncome > 0
    ? Math.max(0, (monthlySavings / monthlyIncome) * 100)
    : 0;

  setText('totalIncome', formatCurrency(income));
  setText('totalExpense', formatCurrency(expense));
  setText('currentBalance', formatCurrency(balance));
  setText('monthlySavings', formatCurrency(monthlySavings));
  setText('savingsPercentage', `${savingsPercentage.toFixed(1)}%`);

  renderDashboardTransactions();
}

/* ---------- 12. BUDGET MANAGEMENT ---------- */

function renderBudget() {
  const currentMonthExpenses = getExpense(
    getCurrentMonthTransactions()
  );

  const remaining = budget - currentMonthExpenses;

  const percentage = budget > 0
    ? (currentMonthExpenses / budget) * 100
    : 0;

  setText('budgetSpent', formatCurrency(currentMonthExpenses));
  setText('budgetRemaining', formatCurrency(remaining));
  setText('budgetPercentage', `${percentage.toFixed(1)}%`);

  const progress = $('budgetProgress');

  if (progress) {
    progress.style.width = `${Math.min(percentage, 100)}%`;

    progress.setAttribute(
      'aria-valuenow',
      String(Math.min(percentage, 100))
    );
  }

  const status = $('budgetStatus');
  const message = $('budgetMessage');

  if (budget <= 0) {
    $('budgetEmpty')?.classList.remove('hidden');
    $('budgetDetails')?.classList.add('hidden');

    if (status) status.textContent = 'No budget set';

    if (message) {
      message.textContent = 'Set a monthly budget to start tracking.';
    }

    return;
  }

  $('budgetEmpty')?.classList.add('hidden');
  $('budgetDetails')?.classList.remove('hidden');

  if (percentage >= 100) {
    if (status) status.textContent = 'Budget exceeded';

    if (message) {
      message.textContent = 'You have exceeded your monthly budget.';
    }
  } else if (percentage >= 80) {
    if (status) status.textContent = 'Approaching limit';

    if (message) {
      message.textContent = 'You are close to your monthly budget limit.';
    }
  } else {
    if (status) status.textContent = 'On track';

    if (message) {
      message.textContent = 'Your spending is within your budget.';
    }
  }
}

function handleBudgetSubmit(event) {
  event.preventDefault();

  const amount = Number($('budgetAmount')?.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('budgetError', 'Enter a valid budget amount.');
    return;
  }

  budget = amount;

  saveBudget();

  setText('budgetError', '');

  renderBudget();
  renderInsights();

  showToast('Monthly budget saved');
}

/* ---------- 13. CHARTS ---------- */

function destroyChart(name) {
  if (charts[name]) {
    charts[name].destroy();
    delete charts[name];
  }
}

function chartAvailable() {
  return typeof window.Chart !== 'undefined';
}

function showChartEmpty(canvasId, hasData) {
  const canvas = $(canvasId);

  const wrapper = canvas?.closest(
    '.chart-card, .chart-container, .analytics-card'
  );

  const empty = wrapper?.querySelector('.chart-empty');

  if (empty) {
    empty.classList.toggle('hidden', hasData);
  }

  if (canvas) {
    canvas.style.display = hasData ? '' : 'none';
  }
}

function createChart(canvasId, name, config, hasData = true) {
  const canvas = $(canvasId);

  if (!canvas || !chartAvailable()) return;

  destroyChart(name);

  showChartEmpty(canvasId, hasData);

  if (!hasData) return;

  charts[name] = new Chart(canvas, config);
}

function renderCharts() {
  if (!chartAvailable()) return;

  const income = getIncome();
  const expense = getExpense();

  createChart('incomeExpenseChart', 'incomeExpense', {
    type: 'doughnut',

    data: {
      labels: ['Income', 'Expense'],

      datasets: [{
        data: [income, expense],

        backgroundColor: [
          '#22c55e',
          '#ef4444'
        ],

        borderWidth: 0
      }]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          position: 'bottom'
        }
      }
    }
  }, income > 0 || expense > 0);

  const categoryTotals = {};

  transactions
    .filter(item => item.type === 'expense')
    .forEach(item => {
      categoryTotals[item.category] =
        (categoryTotals[item.category] || 0) +
        Number(item.amount);
    });

  const categoryLabels = Object.keys(categoryTotals);

  createChart('categoryChart', 'category', {
    type: 'doughnut',

    data: {
      labels: categoryLabels,

      datasets: [{
        data: Object.values(categoryTotals),

        backgroundColor: [
          '#8b5cf6',
          '#06b6d4',
          '#f59e0b',
          '#ec4899',
          '#22c55e',
          '#3b82f6',
          '#f97316',
          '#14b8a6'
        ],

        borderWidth: 0
      }]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          position: 'bottom'
        }
      }
    }
  }, categoryLabels.length > 0);

  const monthlyData = getLastSixMonths();

  createChart('monthlyChart', 'monthly', {
    type: 'bar',

    data: {
      labels: monthlyData.labels,

      datasets: [
        {
          label: 'Income',
          data: monthlyData.income,
          backgroundColor: '#22c55e',
          borderRadius: 6
        },
        {
          label: 'Expense',
          data: monthlyData.expense,
          backgroundColor: '#ef4444',
          borderRadius: 6
        }
      ]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          position: 'bottom'
        }
      },

      scales: {
        y: {
          beginAtZero: true
        }
      }
    }
  }, transactions.length > 0);

  createChart('trendChart', 'trend', {
    type: 'line',

    data: {
      labels: monthlyData.labels,

      datasets: [{
        label: 'Savings',

        data: monthlyData.income.map((value, index) =>
          value - monthlyData.expense[index]
        ),

        borderColor: '#8b5cf6',
        backgroundColor: 'rgba(139,92,246,.15)',
        fill: true,
        tension: 0.35
      }]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          position: 'bottom'
        }
      }
    }
  }, transactions.length > 0);

  renderYearlyChart();
}

function getLastSixMonths() {
  const labels = [];
  const income = [];
  const expense = [];

  for (let offset = 5; offset >= 0; offset--) {
    const date = new Date();

    date.setDate(1);
    date.setMonth(date.getMonth() - offset);

    const key =
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

    labels.push(
      date.toLocaleString('en-IN', {
        month: 'short',
        year: '2-digit'
      })
    );

    const monthItems = transactions.filter(item =>
      item.date?.startsWith(key)
    );

    income.push(getIncome(monthItems));
    expense.push(getExpense(monthItems));
  }

  return {
    labels,
    income,
    expense
  };
}

function renderYearlyChart() {
  const yearSelect = $('analyticsYear');

  if (yearSelect) {
    const previousYear = yearSelect.value;

    const years = [
      ...new Set([
        new Date().getFullYear(),
        ...transactions
          .map(item => Number(item.date?.slice(0, 4)))
          .filter(year => Number.isInteger(year) && year > 0)
      ])
    ].sort((a, b) => b - a);

    yearSelect.innerHTML = years.map(year =>
      `<option value="${year}">${year}</option>`
    ).join('');

    yearSelect.value = years.includes(Number(previousYear))
      ? previousYear
      : String(years[0]);
  }

  const year = Number(
    yearSelect?.value || new Date().getFullYear()
  );

  const monthlyIncome = Array(12).fill(0);
  const monthlyExpense = Array(12).fill(0);

  transactions.forEach(item => {
    if (Number(item.date?.slice(0, 4)) !== year) return;

    const month = Number(item.date.slice(5, 7)) - 1;

    if (month < 0 || month > 11) return;

    if (item.type === 'income') {
      monthlyIncome[month] += Number(item.amount);
    } else {
      monthlyExpense[month] += Number(item.amount);
    }
  });

  const labels = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  createChart('yearlyChart', 'yearly', {
    type: 'bar',

    data: {
      labels,

      datasets: [
        {
          label: 'Income',
          data: monthlyIncome,
          backgroundColor: '#22c55e'
        },
        {
          label: 'Expense',
          data: monthlyExpense,
          backgroundColor: '#ef4444'
        }
      ]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          position: 'bottom'
        }
      }
    }
  }, transactions.some(item =>
    item.date?.startsWith(String(year))
  ));

  const yearlyIncome = monthlyIncome.reduce(
    (sum, value) => sum + value,
    0
  );

  const yearlyExpense = monthlyExpense.reduce(
    (sum, value) => sum + value,
    0
  );

  setText(
    'yearlyMetrics',
    `Income: ${formatCurrency(yearlyIncome)} | Expenses: ${formatCurrency(yearlyExpense)} | Savings: ${formatCurrency(yearlyIncome - yearlyExpense)}`
  );
}

/* ---------- 14. SAVINGS GOALS ---------- */

function handleGoalSubmit(event) {
  event.preventDefault();

  const name = $('goalName')?.value.trim();
  const target = Number($('goalTarget')?.value);
  const saved = Number($('goalSaved')?.value || 0);
  const date = $('goalDate')?.value;

  if (
    !name ||
    !Number.isFinite(target) ||
    target <= 0 ||
    !Number.isFinite(saved) ||
    saved < 0
  ) {
    showToast('Please enter valid goal details.', 'error');
    return;
  }

  goals.push({
    id: generateId(),
    name,
    target,
    saved,
    date
  });

  saveGoals();

  $('goalForm').reset();

  renderGoals();

  showToast('Savings goal added');
}

function renderGoals() {
  const container = $('goalsList');

  if (!container) return;

  if (!goals.length) {
    container.innerHTML =
      '<p class="empty-state">No savings goals yet. Create your first goal.</p>';

    return;
  }

  container.innerHTML = goals.map(goal => {
    const percent = Math.min(
      (goal.saved / goal.target) * 100,
      100
    );

    return `
      <article class="goal-card">

        <div class="goal-card-header">
          <h3>${escapeHTML(goal.name)}</h3>

          <button type="button" class="table-action"
            data-delete-goal="${escapeHTML(goal.id)}"
            aria-label="Delete goal">🗑️</button>
        </div>

        <p>
          ${formatCurrency(goal.saved)}
          saved of
          ${formatCurrency(goal.target)}
        </p>

        <div class="progress-track">
          <div class="progress-fill"
            style="width:${percent}%"></div>
        </div>

        <p>${percent.toFixed(1)}% completed</p>

        ${goal.date
          ? `<small>Target date: ${escapeHTML(goal.date)}</small>`
          : ''
        }

        <button type="button"
          class="secondary-btn"
          data-update-goal="${escapeHTML(goal.id)}">
          Add Savings
        </button>

      </article>
    `;
  }).join('');
}

function addGoalSavings(id) {
  const goal = goals.find(item => item.id === id);

  if (!goal) return;

  const amount = Number(
    prompt('Enter the amount you want to add:')
  );

  if (!Number.isFinite(amount) || amount <= 0) return;

  goal.saved += amount;

  saveGoals();
  renderGoals();

  showToast('Goal savings updated');
}

function deleteGoal(id) {
  askConfirmation(
    'Delete Goal',
    'Delete this savings goal?',
    () => {
      goals = goals.filter(item => item.id !== id);

      saveGoals();
      closeConfirmation();
      renderGoals();

      showToast('Goal deleted');
    }
  );
}

/* ---------- 15. BILL REMINDERS ---------- */

function handleBillSubmit(event) {
  event.preventDefault();

  const name = $('billName')?.value.trim();
  const amount = Number($('billAmount')?.value);
  const dueDate = $('billDueDate')?.value;

  if (
    !name ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !dueDate
  ) {
    showToast('Enter valid bill details.', 'error');
    return;
  }

  bills.push({
    id: generateId(),
    name,
    amount,
    dueDate,
    paid: false
  });

  saveBills();

  $('billForm').reset();

  setDefaultDate();
  renderBills();

  showToast('Bill reminder added');
}

function renderBills() {
  const container = $('billsList');

  if (!container) return;

  if (!bills.length) {
    container.innerHTML =
      '<p class="empty-state">No bill reminders added.</p>';

    return;
  }

  const today = localDateString();

  const sortedBills = [...bills].sort((a, b) =>
    (a.dueDate || '').localeCompare(b.dueDate || '')
  );

  container.innerHTML = sortedBills.map(bill => {
    const status = bill.paid
      ? 'Paid'
      : bill.dueDate < today
        ? 'Overdue'
        : bill.dueDate === today
          ? 'Due today'
          : 'Upcoming';

    return `
      <article class="bill-card">

        <div>
          <h3>${escapeHTML(bill.name)}</h3>
          <p>${formatCurrency(bill.amount)}</p>
          <small>Due: ${escapeHTML(bill.dueDate)}</small>
          <span class="bill-status">${status}</span>
        </div>

        <div class="bill-actions">

          ${bill.paid
            ? ''
            : `<button type="button"
                class="secondary-btn"
                data-pay-bill="${escapeHTML(bill.id)}">
                Mark Paid
              </button>`
          }

          <button type="button"
            class="table-action"
            data-delete-bill="${escapeHTML(bill.id)}">
            🗑️
          </button>

        </div>

      </article>
    `;
  }).join('');
}

function markBillPaid(id) {
  const bill = bills.find(item => item.id === id);

  if (!bill) return;

  bill.paid = true;

  saveBills();
  renderBills();

  showToast('Bill marked as paid');
}

function deleteBill(id) {
  askConfirmation(
    'Delete Bill',
    'Delete this bill reminder?',
    () => {
      bills = bills.filter(item => item.id !== id);

      saveBills();
      closeConfirmation();
      renderBills();

      showToast('Bill reminder deleted');
    }
  );
}

/* ---------- 16. SUBSCRIPTIONS ---------- */

function handleSubscriptionSubmit(event) {
  event.preventDefault();

  const name = $('subscriptionName')?.value.trim();
  const amount = Number($('subscriptionAmount')?.value);

  const category =
    $('subscriptionCategory')?.value || 'Other';

  const frequency = document.querySelector(
    'input[name="subscriptionFrequency"]:checked'
  )?.value || 'monthly';

  if (
    !name ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    showToast('Enter valid subscription details.', 'error');
    return;
  }

  subscriptions.push({
    id: generateId(),
    name,
    amount,
    category,
    frequency
  });

  saveSubscriptions();

  $('subscriptionForm').reset();

  renderSubscriptions();

  showToast('Subscription added');
}

function renderSubscriptions() {
  const container = $('subscriptionsList');

  const monthlyTotal = subscriptions.reduce(
    (sum, item) =>
      sum + (
        item.frequency === 'yearly'
          ? item.amount / 12
          : item.amount
      ),
    0
  );

  const yearlyTotal = monthlyTotal * 12;

  setText('subscriptionMonthly', formatCurrency(monthlyTotal));
  setText('subscriptionYearly', formatCurrency(yearlyTotal));

  if (!container) return;

  if (!subscriptions.length) {
    container.innerHTML =
      '<p class="empty-state">No subscriptions added.</p>';

    return;
  }

  container.innerHTML = subscriptions.map(item => `
    <article class="subscription-card">

      <div>
        <h3>${escapeHTML(item.name)}</h3>

        <p>
          ${escapeHTML(item.category)}
          ·
          ${escapeHTML(item.frequency)}
        </p>

        <strong>${formatCurrency(item.amount)}</strong>
      </div>

      <button type="button"
        class="table-action"
        data-delete-subscription="${escapeHTML(item.id)}">
        🗑️
      </button>

    </article>
  `).join('');
}

function deleteSubscription(id) {
  askConfirmation(
    'Delete Subscription',
    'Delete this subscription?',
    () => {
      subscriptions = subscriptions.filter(
        item => item.id !== id
      );

      saveSubscriptions();
      closeConfirmation();
      renderSubscriptions();

      showToast('Subscription deleted');
    }
  );
}

/* ---------- 17. NET WORTH ---------- */

function handleNetWorthSubmit(event) {
  event.preventDefault();

  const assets = Number($('assetsAmount')?.value);
  const liabilities = Number($('liabilitiesAmount')?.value);

  if (
    !Number.isFinite(assets) ||
    assets < 0 ||
    !Number.isFinite(liabilities) ||
    liabilities < 0
  ) {
    showToast('Enter valid asset and liability amounts.', 'error');
    return;
  }

  netWorth = {
    assets,
    liabilities
  };

  saveNetWorth();
  renderNetWorth();

  showToast('Net worth updated');
}

function renderNetWorth() {
  setText('assetsValue', formatCurrency(netWorth.assets));
  setText('liabilitiesValue', formatCurrency(netWorth.liabilities));

  setText(
    'netWorthValue',
    formatCurrency(netWorth.assets - netWorth.liabilities)
  );

  if ($('assetsAmount')) {
    $('assetsAmount').value = netWorth.assets || '';
  }

  if ($('liabilitiesAmount')) {
    $('liabilitiesAmount').value = netWorth.liabilities || '';
  }
}

/* ---------- 18. FINANCIAL HEALTH AND INSIGHTS ---------- */

function renderInsights() {
  const monthly = getCurrentMonthTransactions();

  const income = getIncome(monthly);
  const expense = getExpense(monthly);

  const savings = income - expense;

  const savingsRate = income > 0
    ? (savings / income) * 100
    : 0;

  let score = 50;

  if (income > 0) {
    score += savingsRate >= 30 ? 30 :
      savingsRate >= 20 ? 20 :
      savingsRate >= 10 ? 10 :
      savingsRate > 0 ? 5 : -15;
  } else {
    score -= 10;
  }

  if (budget > 0) {
    const budgetUsage = (expense / budget) * 100;

    score += budgetUsage <= 70 ? 15 :
      budgetUsage <= 90 ? 5 :
      budgetUsage <= 100 ? -5 : -15;
  }

  score = Math.max(
    0,
    Math.min(100, Math.round(score))
  );

  setText('healthScore', String(score));

  const ring = $('healthScoreRing');

  if (ring) {
    ring.style.setProperty(
      '--score',
      `${score * 3.6}deg`
    );
  }

  const status = score >= 80 ? 'Excellent' :
    score >= 65 ? 'Good' :
    score >= 45 ? 'Fair' :
    'Needs Attention';

  setText('healthStatus', status);

  setText(
    'healthExplanation',
    'Your financial health score is based on savings and monthly budget usage.'
  );

  const suggestions = [];

  if (!transactions.length) {
    suggestions.push(
      'Add transactions to receive personalized financial insights.'
    );
  } else {
    if (income === 0) {
      suggestions.push(
        'Record your income to get a clearer monthly financial picture.'
      );
    }

    if (savingsRate < 10 && income > 0) {
      suggestions.push(
        'Your savings rate is low. Review non-essential expenses.'
      );
    }

    if (budget === 0) {
      suggestions.push(
        'Set a monthly budget to monitor your spending.'
      );
    } else if (expense > budget) {
      suggestions.push(
        'Your expenses have exceeded your budget. Review your spending categories.'
      );
    } else if (expense > budget * 0.8) {
      suggestions.push(
        'You have used more than 80% of your budget. Be careful with extra spending.'
      );
    }

    if (savingsRate >= 20) {
      suggestions.push(
        'Good work! You are saving at least 20% of your monthly income.'
      );
    }

    const categoryTotals = {};

    monthly
      .filter(item => item.type === 'expense')
      .forEach(item => {
        categoryTotals[item.category] =
          (categoryTotals[item.category] || 0) +
          Number(item.amount);
      });

    const largestCategory = Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])[0];

    if (largestCategory) {
      suggestions.push(
        `Your highest expense category this month is ${largestCategory[0]} (${formatCurrency(largestCategory[1])}).`
      );
    }
  }

  const grid = $('insightsGrid');
  const empty = $('insightsEmpty');

  if (grid) {
    grid.innerHTML = suggestions.map((suggestion, index) => `
      <article class="insight-card">

        <span class="insight-number">
          ${index + 1}
        </span>

        <p>${escapeHTML(suggestion)}</p>

      </article>
    `).join('');
  }

  if (empty) {
    empty.classList.toggle(
      'hidden',
      suggestions.length > 0
    );
  }

  $('smartSuggestions')?.classList.toggle(
    'hidden',
    suggestions.length === 0
  );
}

/* ---------- 19. PROFILE MANAGEMENT ---------- */

function loadProfiles() {
  profiles = readStorage(STORAGE.profiles, ['Default']);

  activeProfile = readStorage(
    STORAGE.activeProfile,
    'Default'
  );

  if (!Array.isArray(profiles) || !profiles.length) {
    profiles = ['Default'];
  }

  if (!profiles.includes('Default')) {
    profiles.unshift('Default');
  }

  if (!profiles.includes(activeProfile)) {
    activeProfile = 'Default';
  }

  writeStorage(STORAGE.profiles, profiles);
  writeStorage(STORAGE.activeProfile, activeProfile);

  renderProfiles();
}

function renderProfiles() {
  const select = $('profileSelect');

  if (!select) return;

  select.innerHTML = profiles.map(profile =>
    `<option value="${escapeHTML(profile)}">${escapeHTML(profile)}</option>`
  ).join('');

  select.value = activeProfile;

  if ($('profileName')) {
    $('profileName').value = activeProfile;
  }
}

function switchProfile(name) {
  if (!profiles.includes(name)) return;

  activeProfile = name;

  writeStorage(STORAGE.activeProfile, activeProfile);

  loadProfileData();
  renderProfiles();
  refreshApplication();

  showToast(`Switched to ${name}`);
}

function handleProfileSubmit(event) {
  event.preventDefault();

  const name = $('profileName')?.value.trim();

  if (!name) {
    showToast('Enter a profile name.', 'error');
    return;
  }

  if (
    profiles.some(profile =>
      profile.toLowerCase() === name.toLowerCase()
    )
  ) {
    showToast('This profile already exists.', 'error');
    return;
  }

  profiles.push(name);

  writeStorage(STORAGE.profiles, profiles);

  switchProfile(name);
}

/* ---------- 20. PIN LOCK ---------- */

function handlePinSubmit(event) {
  event.preventDefault();

  const pin = $('pinInput')?.value.trim();

  if (!/^\d{4,6}$/.test(pin || '')) {
    showToast('PIN must contain 4 to 6 digits.', 'error');
    return;
  }

  writeStorage(STORAGE.pin, pin);

  $('pinInput').value = '';

  showToast('PIN saved successfully');
}

function lockApplication() {
  const pin = readStorage(STORAGE.pin, null);

  if (!pin) {
    showToast(
      'Set a PIN before locking the application.',
      'error'
    );

    return;
  }

  $('pinLockOverlay')?.classList.remove('hidden');

  if ($('unlockPinInput')) {
    $('unlockPinInput').value = '';
  }
}

function unlockApplication() {
  const savedPin = readStorage(STORAGE.pin, null);
  const enteredPin = $('unlockPinInput')?.value.trim();

  if (savedPin && enteredPin === savedPin) {
    $('pinLockOverlay')?.classList.add('hidden');

    setText('unlockError', '');
  } else {
    setText(
      'unlockError',
      'Incorrect PIN. Please try again.'
    );
  }
}

/* ---------- 21. FILE DOWNLOAD HELPER ---------- */

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });

  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);

  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- 22. BACKUP AND RESTORE ---------- */

function downloadBackup() {
  const backup = {
    app: 'Smart Expense Tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: activeProfile,

    data: {
      transactions,
      budget,
      goals,
      bills,
      subscriptions,
      netWorth
    }
  };

  downloadFile(
    JSON.stringify(backup, null, 2),
    `expense-tracker-backup-${localDateString()}.json`,
    'application/json'
  );

  showToast('Backup downloaded');
}

function restoreBackup(event) {
  const file = event.target.files?.[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
      const data = backup.data || backup;

      if (!Array.isArray(data.transactions)) {
        throw new Error('Invalid backup file');
      }

      askConfirmation(
        'Restore Backup',
        'This will replace the current profile data. Continue?',
        () => {
          transactions = data.transactions;

          budget = Number(data.budget) || 0;

          goals = Array.isArray(data.goals)
            ? data.goals
            : [];

          bills = Array.isArray(data.bills)
            ? data.bills
            : [];

          subscriptions = Array.isArray(data.subscriptions)
            ? data.subscriptions
            : [];

          netWorth = {
            assets: Number(data.netWorth?.assets) || 0,
            liabilities: Number(data.netWorth?.liabilities) || 0
          };

          saveTransactions();
          saveBudget();
          saveGoals();
          saveBills();
          saveSubscriptions();
          saveNetWorth();

          closeConfirmation();
          refreshApplication();

          showToast('Backup restored successfully');
        }
      );
    } catch (error) {
      console.error('Backup restore error:', error);
      showToast('Invalid backup file.', 'error');
    }

    event.target.value = '';
  };

  reader.readAsText(file);
}

/* ---------- 23. CSV IMPORT AND EXPORT ---------- */

function csvEscape(value) {
  const text = String(value ?? '');

  return `"${text.replace(/"/g, '""')}"`;
}

function exportCSV(items = transactions) {
  const headers = [
    'id',
    'type',
    'amount',
    'category',
    'date',
    'description'
  ];

  const rows = items.map(item =>
    headers.map(header => csvEscape(item[header])).join(',')
  );

  const csv = [
    headers.join(','),
    ...rows
  ].join('\n');

  downloadFile(
    csv,
    `transactions-${localDateString()}.csv`,
    'text/csv;charset=utf-8;'
  );

  showToast('CSV exported successfully');
}

function parseCSVLine(line) {
  const result = [];

  let current = '';
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (
      char === '"' &&
      line[i + 1] === '"' &&
      insideQuotes
    ) {
      current += '"';
      i++;
    } else if (char === '"') {
      insideQuotes = !insideQuotes;
    } else if (char === ',' && !insideQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current);

  return result;
}

function importCSV(event) {
  const file = event.target.files?.[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const lines = String(reader.result)
        .split(/\r?\n/)
        .filter(Boolean);

      if (lines.length < 2) {
        throw new Error('Empty CSV');
      }

      const headers = parseCSVLine(lines[0]).map(value =>
        value.trim().toLowerCase()
      );

      const imported = lines.slice(1).map(line => {
        const values = parseCSVLine(line);

        const record = {};

        headers.forEach((header, index) => {
          record[header] = values[index] ?? '';
        });

        return {
          id: record.id || generateId(),

          type: record.type === 'income'
            ? 'income'
            : 'expense',

          amount: Number(record.amount),

          category: record.category || 'Other Expense',

          date: record.date || localDateString(),

          description: record.description || '',

          createdAt: new Date().toISOString()
        };
      }).filter(item =>
        Number.isFinite(item.amount) &&
        item.amount > 0 &&
        ['income', 'expense'].includes(item.type) &&
        !Number.isNaN(
          new Date(`${item.date}T00:00:00`).getTime()
        )
      );

      if (!imported.length) {
        throw new Error('No valid transactions');
      }

      transactions = [
        ...imported,
        ...transactions
      ];

      saveTransactions();

      refreshApplication();

      showToast(
        `${imported.length} transactions imported`
      );
    } catch (error) {
      console.error('CSV import error:', error);
      showToast(
        'Unable to import this CSV file.',
        'error'
      );
    }

    event.target.value = '';
  };

  reader.readAsText(file);
}

/* ---------- 24. PDF REPORT ---------- */

function downloadPDFReport() {
  const JsPDF = window.jspdf?.jsPDF || window.jsPDF;

  if (!JsPDF) {
    showToast(
      'PDF library is not available. Check your internet connection.',
      'error'
    );

    return;
  }

  const pdf = new JsPDF();

  const income = getIncome();
  const expense = getExpense();
  const balance = income - expense;

  pdf.setFontSize(20);
  pdf.text('Smart Expense Tracker', 14, 20);

  pdf.setFontSize(10);

  pdf.text(`Profile: ${activeProfile}`, 14, 29);
  pdf.text(`Generated: ${new Date().toLocaleString()}`, 14, 35);

  pdf.setFontSize(13);
  pdf.text('Financial Summary', 14, 48);

  pdf.setFontSize(11);

  pdf.text(`Total Income: ${formatCurrency(income)}`, 14, 58);
  pdf.text(`Total Expenses: ${formatCurrency(expense)}`, 14, 66);
  pdf.text(`Balance: ${formatCurrency(balance)}`, 14, 74);
  pdf.text(`Monthly Budget: ${formatCurrency(budget)}`, 14, 82);

  pdf.setFontSize(13);
  pdf.text('Transactions', 14, 96);

  let y = 106;

  pdf.setFontSize(9);

  pdf.text('Date', 14, y);
  pdf.text('Category', 42, y);
  pdf.text('Type', 92, y);
  pdf.text('Amount', 120, y);
  pdf.text('Description', 155, y);

  y += 7;

  transactions.forEach(item => {
    if (y > 280) {
      pdf.addPage();
      y = 20;
    }

    pdf.text(String(item.date || '').slice(0, 10), 14, y);
    pdf.text(String(item.category || '').slice(0, 18), 42, y);
    pdf.text(String(item.type || ''), 92, y);
    pdf.text(formatCurrency(item.amount), 120, y);
    pdf.text(String(item.description || '').slice(0, 22), 155, y);

    y += 7;
  });

  pdf.save(
    `expense-report-${localDateString()}.pdf`
  );

  showToast('PDF report downloaded');
}

/* ---------- 25. VOICE ENTRY ---------- */

function startVoiceEntry() {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setText(
      'voiceStatus',
      'Voice entry is not supported in this browser.'
    );

    showToast(
      'Voice entry is not supported in this browser.',
      'error'
    );

    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = 'en-IN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  setText(
    'voiceStatus',
    'Listening... Speak your transaction.'
  );

  recognition.onresult = event => {
    const spoken = event.results[0][0]
      .transcript.toLowerCase();

    const amountMatch = spoken.match(/(\d+(?:\.\d+)?)/);

    if (!amountMatch) {
      setText(
        'voiceStatus',
        'Could not identify an amount. Please try again.'
      );

      return;
    }

    const amount = Number(amountMatch[1]);

    const isIncome =
      /\b(income|salary|received|earned|credited)\b/.test(spoken);

    const type = isIncome ? 'income' : 'expense';

    const radio = document.querySelector(
      `input[name="type"][value="${type}"]`
    );

    if (radio) radio.checked = true;

    populateCategoryOptions();

    const words = {
      food: 'Food',
      travel: 'Travel',
      shopping: 'Shopping',
      bills: 'Bills',
      rent: 'Rent',
      salary: 'Salary',
      freelance: 'Freelance',
      groceries: 'Groceries',
      education: 'Education',
      healthcare: 'Healthcare',
      entertainment: 'Entertainment'
    };

    const categoryKey = Object.keys(words).find(key =>
      spoken.includes(key)
    );

    const category = categoryKey
      ? words[categoryKey]
      : type === 'income'
        ? 'Other Income'
        : 'Other Expense';

    $('amount').value = amount;

    populateCategoryOptions(category);

    $('category').value = category;
    $('transactionDate').value = localDateString();

    const description = spoken
      .replace(amountMatch[0], '')
      .replace(
        /\b(income|expense|spent|spend|paid|salary|received|earned|credited|rupees|rupee|rs)\b/g,
        ''
      )
      .trim();

    if ($('description')) {
      $('description').value = description;
    }

    setText(
      'voiceStatus',
      `Recognized: ${spoken}. Review and submit the transaction.`
    );

    navigateToPage('transactions');
  };

  recognition.onerror = () => {
    setText(
      'voiceStatus',
      'Voice recognition failed. Please try again.'
    );
  };

  recognition.onend = () => {
    if (
      ($('voiceStatus')?.textContent || '').includes('Listening')
    ) {
      setText('voiceStatus', 'Voice entry stopped.');
    }
  };

  recognition.start();
}

/* ---------- 26. PWA INSTALL ---------- */

function initializeInstallPrompt() {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();

    deferredInstallPrompt = event;

    $('installAppBtn')?.classList.remove('hidden');
  });

  $('installAppBtn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      showToast(
        'Install option is not currently available.',
        'error'
      );

      return;
    }

    deferredInstallPrompt.prompt();

    await deferredInstallPrompt.userChoice;

    deferredInstallPrompt = null;

    $('installAppBtn')?.classList.add('hidden');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./service-worker.js')
        .catch(() => {
          // Service worker is optional.
        });
    });
  }
}

/* ---------- 27. TABLE ACTIONS ---------- */

function initializeTableActions() {
  document.addEventListener('click', event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const edit = target.closest('[data-edit-id]');
    const remove = target.closest('[data-delete-id]');

    const deleteGoalButton =
      target.closest('[data-delete-goal]');

    const updateGoalButton =
      target.closest('[data-update-goal]');

    const payBillButton =
      target.closest('[data-pay-bill]');

    const deleteBillButton =
      target.closest('[data-delete-bill]');

    const deleteSubscriptionButton =
      target.closest('[data-delete-subscription]');

    if (edit) {
      editTransaction(edit.dataset.editId);
    }

    if (remove) {
      deleteTransaction(remove.dataset.deleteId);
    }

    if (deleteGoalButton) {
      deleteGoal(deleteGoalButton.dataset.deleteGoal);
    }

    if (updateGoalButton) {
      addGoalSavings(updateGoalButton.dataset.updateGoal);
    }

    if (payBillButton) {
      markBillPaid(payBillButton.dataset.payBill);
    }

    if (deleteBillButton) {
      deleteBill(deleteBillButton.dataset.deleteBill);
    }

    if (deleteSubscriptionButton) {
      deleteSubscription(
        deleteSubscriptionButton.dataset.deleteSubscription
      );
    }
  });
}

/* ---------- 28. EVENT BINDING ---------- */

function bindEvents() {
  $('transactionForm')?.addEventListener(
    'submit',
    handleTransactionSubmit
  );

  $('cancelEditBtn')?.addEventListener(
    'click',
    resetTransactionForm
  );

  document.querySelectorAll('input[name="type"]').forEach(radio => {
    radio.addEventListener('change', () => {
      populateCategoryOptions();
    });
  });

  $('description')?.addEventListener('input', event => {
    setText(
      'descriptionCount',
      `${event.target.value.length}`
    );
  });

  $('budgetForm')?.addEventListener(
    'submit',
    handleBudgetSubmit
  );

  $('goalForm')?.addEventListener(
    'submit',
    handleGoalSubmit
  );

  $('billForm')?.addEventListener(
    'submit',
    handleBillSubmit
  );

  $('subscriptionForm')?.addEventListener(
    'submit',
    handleSubscriptionSubmit
  );

  $('netWorthForm')?.addEventListener(
    'submit',
    handleNetWorthSubmit
  );

  $('profileForm')?.addEventListener(
    'submit',
    handleProfileSubmit
  );

  $('profileSelect')?.addEventListener('change', event => {
    switchProfile(event.target.value);
  });

  $('pinForm')?.addEventListener(
    'submit',
    handlePinSubmit
  );

  $('lockNowBtn')?.addEventListener(
    'click',
    lockApplication
  );

  $('unlockBtn')?.addEventListener(
    'click',
    unlockApplication
  );

  $('downloadBackupBtn')?.addEventListener(
    'click',
    downloadBackup
  );

  $('restoreBackupInput')?.addEventListener(
    'change',
    restoreBackup
  );

  $('downloadPdfBtn')?.addEventListener(
    'click',
    downloadPDFReport
  );

  $('voiceEntryBtn')?.addEventListener(
    'click',
    startVoiceEntry
  );

  $('themeToggle')?.addEventListener(
    'click',
    toggleTheme
  );

  $('searchInput')?.addEventListener(
    'input',
    renderTransactions
  );

  [
    'typeFilter',
    'categoryFilter',
    'dateFilter',
    'sortOption',
    'startDate',
    'endDate'
  ].forEach(id => {
    $(id)?.addEventListener('change', () => {
      if (id === 'dateFilter') {
        $('customDateRange')?.classList.toggle(
          'hidden',
          $('dateFilter').value !== 'custom'
        );
      }

      renderTransactions();
    });
  });

  $('clearFiltersBtn')?.addEventListener(
    'click',
    resetFilters
  );

  $('exportAllBtn')?.addEventListener('click', () => {
    exportCSV(transactions);
  });

  $('exportFilteredBtn')?.addEventListener('click', () => {
    exportCSV(getFilteredTransactions());
  });

  $('importCsv')?.addEventListener(
    'change',
    importCSV
  );

  $('clearAllBtn')?.addEventListener('click', () => {
    askConfirmation(
      'Clear All Transactions',
      'This will permanently delete all transactions in this profile. Continue?',
      () => {
        transactions = [];

        saveTransactions();

        closeConfirmation();
        refreshApplication();

        showToast('All transactions cleared');
      }
    );
  });

  $('analyticsYear')?.addEventListener(
    'change',
    renderYearlyChart
  );

  $('modalCancel')?.addEventListener(
    'click',
    closeConfirmation
  );

  $('modalConfirm')?.addEventListener('click', () => {
    if (typeof pendingConfirmAction === 'function') {
      const action = pendingConfirmAction;

      pendingConfirmAction = null;

      action();
    }

    closeConfirmation();
  });

  initializeTableActions();
}

/* ---------- 29. REFRESH ALL PAGE DATA ---------- */

function refreshApplication() {
  renderDashboard();
  renderTransactions();
  renderBudget();
  renderGoals();
  renderBills();
  renderSubscriptions();
  renderNetWorth();
  renderInsights();
  renderCharts();
}

/* ---------- 30. APPLICATION INITIALIZATION ---------- */

function initializeApp() {
  loadTheme();

  loadProfiles();
  loadProfileData();

  setDefaultDate();

  populateCategoryOptions();
  populateCategoryFilter();

  initializeNavigation();
  bindEvents();
  initializeInstallPrompt();

  refreshApplication();

  console.log(
    'Smart Expense Tracker initialized successfully.'
  );
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    initializeApp
  );
} else {
  initializeApp();
}
