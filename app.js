/**
 * TaskCal — app.js
 * Professional Calendar Task Manager
 * ─────────────────────────────────────
 * Features:
 *  • Full calendar navigation (prev/next/today)
 *  • Task CRUD with local storage persistence
 *  • Priority levels (Low / Medium / High)
 *  • Status system (Pending / Completed)
 *  • Sidebar filter (All / Pending / Completed)
 *  • Day-panel: click day → view & add tasks for that date
 *  • Toast notifications
 *  • Responsive sidebar toggle for mobile
 */

'use strict';

/* ═══════════════════════════════════════════
   CONSTANTS & STATE
   ═══════════════════════════════════════════ */
const LS_KEY   = 'taskcal_tasks_v1';
const MONTHS   = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
const WEEKDAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

let state = {
  tasks:          [],   // Array of task objects
  currentYear:    0,
  currentMonth:   0,    // 0-based
  selectedDate:   null, // 'YYYY-MM-DD' string or null
  activeFilter:   'all',
  editingId:      null,
  deletingId:     null,
};

/* ═══════════════════════════════════════════
   LOCAL STORAGE HELPERS
   ═══════════════════════════════════════════ */
function loadTasks() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveTasks() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state.tasks));
  } catch (e) {
    console.error('LocalStorage write failed:', e);
  }
}

/* ═══════════════════════════════════════════
   UTILITY HELPERS
   ═══════════════════════════════════════════ */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function todayStr() {
  const d = new Date();
  return toDateStr(d.getFullYear(), d.getMonth(), d.getDate());
}

function toDateStr(y, m, d) {
  // month is 0-based
  return `${y}-${String(m + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}

function formatDisplay(dateStr) {
  // 'YYYY-MM-DD' → 'Mon, Jan 5, 2025'
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday:'short', month:'long', day:'numeric', year:'numeric' });
}

function priorityLabel(p) {
  return { high: '🔴 High', medium: '🟡 Medium', low: '🟢 Low' }[p] || p;
}

/* ═══════════════════════════════════════════
   DOM REFERENCES
   ═══════════════════════════════════════════ */
const $  = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

const calGrid       = $('calGrid');
const calMonthName  = $('calMonthName');
const calYear       = $('calYear');
const taskList      = $('taskList');
const emptyState    = $('emptyState');
const totalCount    = $('totalCount');
const pendingCount  = $('pendingCount');
const completedCount= $('completedCount');
const dayPanel      = $('dayPanel');
const dayPanelDate  = $('dayPanelDate');
const dayTaskList   = $('dayTaskList');
const btnAddDayTask = $('btnAddDayTask');
const modalOverlay  = $('modalOverlay');
const confirmOverlay= $('confirmOverlay');
const taskForm      = $('taskForm');
const modalTitle    = $('modalTitle');
const taskId        = $('taskId');
const taskTitle     = $('taskTitle');
const taskDesc      = $('taskDesc');
const taskDate      = $('taskDate');
const taskPriority  = $('taskPriority');
const taskStatus    = $('taskStatus');
const errTitle      = $('errTitle');
const errDate       = $('errDate');
const sidebar       = $('sidebar');
const toastContainer= $('toastContainer');

/* ═══════════════════════════════════════════
   TOAST NOTIFICATIONS
   ═══════════════════════════════════════════ */
function showToast(msg, type = 'success') {
  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info' };
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<i class="fa-solid ${icons[type]} toast-icon"></i><span>${msg}</span>`;
  toastContainer.appendChild(t);
  setTimeout(() => {
    t.classList.add('hide');
    t.addEventListener('animationend', () => t.remove());
  }, 3000);
}

/* ═══════════════════════════════════════════
   CALENDAR RENDERING
   ═══════════════════════════════════════════ */
function renderCalendar() {
  const { currentYear: y, currentMonth: m } = state;
  calMonthName.textContent = MONTHS[m];
  calYear.textContent      = y;

  const firstDay   = new Date(y, m, 1).getDay();   // 0=Sun
  const daysInMonth= new Date(y, m + 1, 0).getDate();
  const today      = todayStr();

  // Build task-date index for dots
  const taskIndex = {};
  state.tasks.forEach(t => {
    if (!taskIndex[t.date]) taskIndex[t.date] = [];
    taskIndex[t.date].push(t);
  });

  calGrid.innerHTML = '';

  // Empty leading cells
  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-day empty-day';
    calGrid.appendChild(empty);
  }

  // Day cells
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = toDateStr(y, m, d);
    const dayTasks = taskIndex[dateStr] || [];

    const cell = document.createElement('div');
    cell.className = 'cal-day';
    if (dateStr === today)              cell.classList.add('today');
    if (dateStr === state.selectedDate) cell.classList.add('selected');

    // Day number
    const numEl = document.createElement('div');
    numEl.className = 'day-num';
    numEl.textContent = d;
    cell.appendChild(numEl);

    // Task dots (max 5 shown)
    if (dayTasks.length) {
      const dotsEl = document.createElement('div');
      dotsEl.className = 'day-dots';
      const limit = Math.min(dayTasks.length, 5);
      for (let i = 0; i < limit; i++) {
        const dot = document.createElement('span');
        const t = dayTasks[i];
        dot.className = `day-dot ${t.status === 'completed' ? 'done' : t.priority}`;
        dotsEl.appendChild(dot);
      }
      cell.appendChild(dotsEl);

      // Count label if more than 5
      if (dayTasks.length > 0) {
        const cnt = document.createElement('span');
        cnt.className = 'day-task-count';
        cnt.textContent = dayTasks.length;
        cell.appendChild(cnt);
      }
    }

    cell.addEventListener('click', () => selectDate(dateStr));
    calGrid.appendChild(cell);
  }
}

/* ═══════════════════════════════════════════
   DATE SELECTION
   ═══════════════════════════════════════════ */
function selectDate(dateStr) {
  state.selectedDate = dateStr;
  renderCalendar();
  renderDayPanel();
}

function renderDayPanel() {
  const dateStr = state.selectedDate;
  if (!dateStr) return;

  dayPanelDate.textContent = formatDisplay(dateStr);
  btnAddDayTask.style.display = 'flex';

  const dayTasks = state.tasks.filter(t => t.date === dateStr);
  dayTaskList.innerHTML = '';

  if (!dayTasks.length) {
    dayTaskList.innerHTML = '<p class="day-empty">No tasks for this date. Click "Add Task" to create one.</p>';
    return;
  }

  dayTasks.forEach(t => {
    const item = document.createElement('div');
    item.className = `day-task-item ${t.status}`;
    item.innerHTML = `
      <span class="dti-dot day-dot ${t.status === 'completed' ? 'done' : t.priority}"></span>
      <span class="dti-title">${escHtml(t.title)}</span>
      <span class="priority-badge ${t.priority}">${priorityLabel(t.priority)}</span>
      <div class="dti-actions">
        <button class="tc-btn tc-btn-edit"  data-id="${t.id}" aria-label="Edit"><i class="fa-solid fa-pen"></i></button>
        <button class="tc-btn tc-btn-del"   data-id="${t.id}" aria-label="Delete"><i class="fa-solid fa-trash"></i></button>
      </div>`;

    item.querySelector('.tc-btn-edit').addEventListener('click', e => {
      e.stopPropagation();
      openEditModal(t.id);
    });
    item.querySelector('.tc-btn-del').addEventListener('click', e => {
      e.stopPropagation();
      openDeleteConfirm(t.id);
    });

    dayTaskList.appendChild(item);
  });
}

/* ═══════════════════════════════════════════
   SIDEBAR TASK LIST
   ═══════════════════════════════════════════ */
function renderTaskList() {
  const filter = state.activeFilter;
  let filtered = state.tasks;
  if (filter === 'pending')   filtered = filtered.filter(t => t.status === 'pending');
  if (filter === 'completed') filtered = filtered.filter(t => t.status === 'completed');

  // Sort: pending first, then by date ascending
  filtered = filtered.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
    return a.date.localeCompare(b.date);
  });

  taskList.innerHTML = '';
  if (!filtered.length) {
    taskList.appendChild(emptyState);
    return;
  }

  filtered.forEach(t => {
    const card = document.createElement('div');
    card.className = `task-card priority-${t.priority} ${t.status}`;
    card.innerHTML = `
      <div class="tc-top">
        <div class="tc-checkbox">${t.status === 'completed' ? '<i class="fa-solid fa-check"></i>' : ''}</div>
        <div class="tc-main">
          <div class="tc-title">${escHtml(t.title)}</div>
          ${t.description ? `<div class="tc-desc">${escHtml(t.description)}</div>` : ''}
        </div>
        <div class="tc-actions">
          <button class="tc-btn tc-btn-edit" data-id="${t.id}" aria-label="Edit task"><i class="fa-solid fa-pen"></i></button>
          <button class="tc-btn tc-btn-del"  data-id="${t.id}" aria-label="Delete task"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
      <div class="tc-meta">
        <span class="tc-date"><i class="fa-regular fa-calendar"></i> ${formatDisplay(t.date)}</span>
        <span class="priority-badge ${t.priority}">${priorityLabel(t.priority)}</span>
        <span class="status-badge ${t.status}">${t.status === 'completed' ? '✅ Done' : '⏳ Pending'}</span>
      </div>`;

    // Toggle status on card click (not action buttons)
    card.addEventListener('click', e => {
      if (e.target.closest('.tc-actions')) return;
      toggleStatus(t.id);
    });

    card.querySelector('.tc-btn-edit').addEventListener('click', e => {
      e.stopPropagation();
      openEditModal(t.id);
    });
    card.querySelector('.tc-btn-del').addEventListener('click', e => {
      e.stopPropagation();
      openDeleteConfirm(t.id);
    });

    taskList.appendChild(card);
  });
}

/* ═══════════════════════════════════════════
   STATS
   ═══════════════════════════════════════════ */
function updateStats() {
  const total     = state.tasks.length;
  const completed = state.tasks.filter(t => t.status === 'completed').length;
  const pending   = total - completed;
  totalCount.textContent    = total;
  pendingCount.textContent  = pending;
  completedCount.textContent= completed;
}

/* ═══════════════════════════════════════════
   FULL RE-RENDER
   ═══════════════════════════════════════════ */
function renderAll() {
  renderCalendar();
  renderTaskList();
  updateStats();
  if (state.selectedDate) renderDayPanel();
}

/* ═══════════════════════════════════════════
   MODAL — ADD / EDIT
   ═══════════════════════════════════════════ */
function openAddModal(prefillDate) {
  state.editingId = null;
  modalTitle.textContent = '✨ New Task';
  taskForm.reset();
  taskId.value = '';
  taskDate.value = prefillDate || state.selectedDate || todayStr();
  taskPriority.value = 'medium';
  taskStatus.value   = 'pending';
  clearErrors();
  openModal(modalOverlay);
}

function openEditModal(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  state.editingId      = id;
  modalTitle.textContent = '✏️ Edit Task';
  taskId.value          = id;
  taskTitle.value       = task.title;
  taskDesc.value        = task.description || '';
  taskDate.value        = task.date;
  taskPriority.value    = task.priority;
  taskStatus.value      = task.status;
  clearErrors();
  openModal(modalOverlay);
}

function clearErrors() {
  errTitle.textContent = '';
  errDate.textContent  = '';
  taskTitle.classList.remove('invalid');
  taskDate.classList.remove('invalid');
}

function validateForm() {
  let valid = true;
  if (!taskTitle.value.trim()) {
    errTitle.textContent = 'Task title is required.';
    taskTitle.classList.add('invalid');
    valid = false;
  } else {
    errTitle.textContent = '';
    taskTitle.classList.remove('invalid');
  }
  if (!taskDate.value) {
    errDate.textContent = 'Please pick a date.';
    taskDate.classList.add('invalid');
    valid = false;
  } else {
    errDate.textContent = '';
    taskDate.classList.remove('invalid');
  }
  return valid;
}

taskForm.addEventListener('submit', e => {
  e.preventDefault();
  if (!validateForm()) return;

  const taskData = {
    id:          state.editingId || uid(),
    title:       taskTitle.value.trim(),
    description: taskDesc.value.trim(),
    date:        taskDate.value,
    priority:    taskPriority.value,
    status:      taskStatus.value,
    createdAt:   state.editingId
                   ? (state.tasks.find(t => t.id === state.editingId)?.createdAt || Date.now())
                   : Date.now(),
  };

  if (state.editingId) {
    const idx = state.tasks.findIndex(t => t.id === state.editingId);
    if (idx !== -1) state.tasks[idx] = taskData;
    showToast('Task updated successfully!', 'info');
  } else {
    state.tasks.push(taskData);
    showToast('Task added successfully!', 'success');
    // Auto-select the new task's date
    state.selectedDate = taskData.date;
  }

  saveTasks();
  renderAll();
  closeModal(modalOverlay);
});

/* ═══════════════════════════════════════════
   DELETE
   ═══════════════════════════════════════════ */
function openDeleteConfirm(id) {
  state.deletingId = id;
  openModal(confirmOverlay);
}

$('btnConfirmDelete').addEventListener('click', () => {
  if (!state.deletingId) return;
  state.tasks = state.tasks.filter(t => t.id !== state.deletingId);
  saveTasks();
  renderAll();
  closeModal(confirmOverlay);
  showToast('Task deleted.', 'error');
  state.deletingId = null;
});

$('btnCancelDelete').addEventListener('click', () => {
  closeModal(confirmOverlay);
  state.deletingId = null;
});

/* ═══════════════════════════════════════════
   STATUS TOGGLE
   ═══════════════════════════════════════════ */
function toggleStatus(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  task.status = task.status === 'pending' ? 'completed' : 'pending';
  saveTasks();
  renderAll();
  showToast(
    task.status === 'completed' ? 'Task marked as completed! 🎉' : 'Task set back to pending.',
    task.status === 'completed' ? 'success' : 'info'
  );
}

/* ═══════════════════════════════════════════
   MODAL OPEN / CLOSE HELPERS
   ═══════════════════════════════════════════ */
function openModal(overlay) {
  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeModal(overlay) {
  overlay.classList.remove('open');
  document.body.style.overflow = '';
}

// Close on overlay background click
modalOverlay.addEventListener('click', e => {
  if (e.target === modalOverlay) closeModal(modalOverlay);
});
confirmOverlay.addEventListener('click', e => {
  if (e.target === confirmOverlay) closeModal(confirmOverlay);
});

// Keyboard ESC
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (modalOverlay.classList.contains('open'))  closeModal(modalOverlay);
    if (confirmOverlay.classList.contains('open')) closeModal(confirmOverlay);
  }
});

/* ═══════════════════════════════════════════
   NAVIGATION BUTTONS
   ═══════════════════════════════════════════ */
$('btnPrev').addEventListener('click', () => {
  state.currentMonth--;
  if (state.currentMonth < 0) { state.currentMonth = 11; state.currentYear--; }
  renderCalendar();
});
$('btnNext').addEventListener('click', () => {
  state.currentMonth++;
  if (state.currentMonth > 11) { state.currentMonth = 0; state.currentYear++; }
  renderCalendar();
});
$('btnToday').addEventListener('click', () => {
  const now = new Date();
  state.currentYear  = now.getFullYear();
  state.currentMonth = now.getMonth();
  state.selectedDate = todayStr();
  renderAll();
});

/* ═══════════════════════════════════════════
   FILTER TABS
   ═══════════════════════════════════════════ */
$$('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.activeFilter = btn.dataset.filter;
    renderTaskList();
  });
});

/* ═══════════════════════════════════════════
   ADD / EDIT MODAL TRIGGERS
   ═══════════════════════════════════════════ */
$('btnOpenModal').addEventListener('click', () => openAddModal());
$('btnCloseModal').addEventListener('click', () => closeModal(modalOverlay));
$('btnCancelModal').addEventListener('click', () => closeModal(modalOverlay));

btnAddDayTask.addEventListener('click', () => openAddModal(state.selectedDate));

/* ═══════════════════════════════════════════
   MOBILE SIDEBAR TOGGLE
   ═══════════════════════════════════════════ */
$('btnMenuToggle').addEventListener('click', () => {
  sidebar.classList.toggle('open');
});

/* Close sidebar when clicking outside on mobile */
document.addEventListener('click', e => {
  if (window.innerWidth <= 820 &&
      sidebar.classList.contains('open') &&
      !sidebar.contains(e.target) &&
      !$('btnMenuToggle').contains(e.target)) {
    sidebar.classList.remove('open');
  }
});

/* ═══════════════════════════════════════════
   SECURITY HELPER
   ═══════════════════════════════════════════ */
function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

/* ═══════════════════════════════════════════
   INITIALISE APP
   ═══════════════════════════════════════════ */
function init() {
  const now = new Date();
  state.currentYear  = now.getFullYear();
  state.currentMonth = now.getMonth();
  state.selectedDate = todayStr();
  state.tasks        = loadTasks();
  renderAll();
}

// Run on DOM ready
document.addEventListener('DOMContentLoaded', init);
file_path:
/home/user/calendar-task-manager/app.js