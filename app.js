'use strict';

// ============================================================
// State
// ============================================================
const STORAGE_KEY = 'todo_app_data';
const CATEGORY_COLORS = [
  '#4f8ef7', '#7c3aed', '#ec4899', '#ef4444',
  '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6',
  '#f97316', '#14b8a6', '#6366f1', '#84cc16',
];

let state = {
  todos: [],
  categories: [],
  filter: 'all',
  categoryFilter: null,
  search: '',
  sort: 'created',
  editingId: null,
  editPriority: 'medium',
  addPriority: 'medium',
  newCategoryColor: CATEGORY_COLORS[0],
  selectedIds: new Set(),
};

// ============================================================
// Persistence
// ============================================================
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      state.todos = saved.todos || [];
      state.categories = saved.categories || [];
    }
  } catch (e) {
    console.warn('Failed to load data:', e);
  }
  if (!state.categories.length) {
    state.categories = [
      { id: uid(), name: '업무', color: '#4f8ef7' },
      { id: uid(), name: '개인', color: '#10b981' },
      { id: uid(), name: '학습', color: '#7c3aed' },
    ];
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      todos: state.todos,
      categories: state.categories,
    }));
  } catch (e) {
    console.warn('Failed to save data:', e);
  }
}

// ============================================================
// Utilities
// ============================================================
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(dateStr) < today;
}

function isDueToday(dateStr) {
  if (!dateStr) return false;
  const today = new Date().toISOString().split('T')[0];
  return dateStr === today;
}

function getTodayStr() {
  return new Date().toISOString().split('T')[0];
}

function getCategoryById(id) {
  return state.categories.find(c => c.id === id) || null;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlightText(text, query) {
  if (!query) return escapeHtml(text);
  const escaped = escapeHtml(text);
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return escaped.replace(new RegExp(`(${escapedQuery})`, 'gi'), '<mark class="highlight">$1</mark>');
}

// ============================================================
// Filtering & Sorting
// ============================================================
function getFilteredTodos() {
  let list = [...state.todos];

  // Category filter
  if (state.categoryFilter) {
    list = list.filter(t => t.categoryId === state.categoryFilter);
  }

  // Main filter
  const today = getTodayStr();
  switch (state.filter) {
    case 'active':
      list = list.filter(t => !t.completed);
      break;
    case 'completed':
      list = list.filter(t => t.completed);
      break;
    case 'today':
      list = list.filter(t => t.dueDate === today);
      break;
    case 'overdue':
      list = list.filter(t => !t.completed && isOverdue(t.dueDate));
      break;
  }

  // Search
  if (state.search) {
    const q = state.search.toLowerCase();
    list = list.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.note && t.note.toLowerCase().includes(q)) ||
      (t.tags && t.tags.some(tag => tag.toLowerCase().includes(q)))
    );
  }

  // Sort
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  switch (state.sort) {
    case 'dueDate':
      list.sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
      break;
    case 'priority':
      list.sort((a, b) => (priorityOrder[a.priority] || 1) - (priorityOrder[b.priority] || 1));
      break;
    case 'title':
      list.sort((a, b) => a.title.localeCompare(b.title, 'ko'));
      break;
    default: // 'created'
      list.sort((a, b) => b.createdAt - a.createdAt);
  }

  return list;
}

function getCounts() {
  const today = getTodayStr();
  return {
    all: state.todos.length,
    today: state.todos.filter(t => t.dueDate === today).length,
    active: state.todos.filter(t => !t.completed).length,
    completed: state.todos.filter(t => t.completed).length,
    overdue: state.todos.filter(t => !t.completed && isOverdue(t.dueDate)).length,
  };
}

// ============================================================
// Actions
// ============================================================
function addTodo(title, options = {}) {
  const todo = {
    id: uid(),
    title: title.trim(),
    note: '',
    completed: false,
    priority: options.priority || 'medium',
    dueDate: options.dueDate || null,
    categoryId: options.categoryId || null,
    tags: options.tags || [],
    createdAt: Date.now(),
    order: state.todos.length,
  };
  state.todos.unshift(todo);
  saveData();
  render();
  showToast('할 일이 추가되었습니다', 'success');
  return todo;
}

function toggleTodo(id) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  todo.completedAt = todo.completed ? Date.now() : null;
  saveData();
  render();
}

function deleteTodo(id) {
  const idx = state.todos.findIndex(t => t.id === id);
  if (idx === -1) return;
  const item = document.querySelector(`[data-id="${id}"]`);
  if (item) {
    item.classList.add('removing');
    setTimeout(() => {
      state.todos.splice(idx, 1);
      state.selectedIds.delete(id);
      saveData();
      render();
    }, 200);
  } else {
    state.todos.splice(idx, 1);
    state.selectedIds.delete(id);
    saveData();
    render();
  }
}

function updateTodo(id, updates) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  Object.assign(todo, updates);
  saveData();
  render();
}

function deleteSelected() {
  if (!state.selectedIds.size) return;
  const ids = [...state.selectedIds];
  ids.forEach(id => {
    const idx = state.todos.findIndex(t => t.id === id);
    if (idx !== -1) state.todos.splice(idx, 1);
  });
  state.selectedIds.clear();
  saveData();
  render();
  showToast(`${ids.length}개 항목이 삭제되었습니다`, 'success');
}

function completeSelected(done) {
  if (!state.selectedIds.size) return;
  state.selectedIds.forEach(id => {
    const todo = state.todos.find(t => t.id === id);
    if (todo) {
      todo.completed = done;
      todo.completedAt = done ? Date.now() : null;
    }
  });
  state.selectedIds.clear();
  saveData();
  render();
}

function clearCompleted() {
  const count = state.todos.filter(t => t.completed).length;
  state.todos = state.todos.filter(t => !t.completed);
  state.selectedIds.clear();
  saveData();
  render();
  if (count) showToast(`${count}개 완료 항목이 삭제되었습니다`, 'info');
}

function addCategory(name, color) {
  const cat = { id: uid(), name: name.trim(), color };
  state.categories.push(cat);
  saveData();
  renderSidebar();
  renderCategorySelects();
  return cat;
}

function deleteCategory(id) {
  state.categories = state.categories.filter(c => c.id !== id);
  state.todos.forEach(t => { if (t.categoryId === id) t.categoryId = null; });
  if (state.categoryFilter === id) state.categoryFilter = null;
  saveData();
  render();
}

// ============================================================
// Rendering
// ============================================================
function render() {
  renderSidebar();
  renderTodoList();
  renderBulkActions();
}

function renderSidebar() {
  // Counts
  const counts = getCounts();
  document.getElementById('count-all').textContent = counts.all;
  document.getElementById('count-today').textContent = counts.today;
  document.getElementById('count-active').textContent = counts.active;
  document.getElementById('count-completed').textContent = counts.completed;
  document.getElementById('count-overdue').textContent = counts.overdue;

  // Nav active state
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === state.filter && !state.categoryFilter);
  });

  // Stats
  const total = state.todos.length;
  const done = state.todos.filter(t => t.completed).length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statDone').textContent = done;
  document.getElementById('statRate').textContent = rate + '%';
  document.getElementById('progressFill').style.width = rate + '%';

  // Categories
  const catList = document.getElementById('categoryList');
  catList.innerHTML = state.categories.map(cat => {
    const count = state.todos.filter(t => t.categoryId === cat.id).length;
    const active = state.categoryFilter === cat.id;
    return `
      <button class="category-item ${active ? 'active' : ''}" data-cat-id="${cat.id}">
        <span class="category-dot" style="background:${escapeHtml(cat.color)}"></span>
        <span class="category-name">${escapeHtml(cat.name)}</span>
        <span class="category-count">${count}</span>
        <span class="category-delete" data-delete-cat="${escapeHtml(cat.id)}" title="삭제">✕</span>
      </button>
    `;
  }).join('');
}

function renderTodoList() {
  const list = getFilteredTodos();
  const ul = document.getElementById('todoList');
  const empty = document.getElementById('emptyState');

  if (!list.length) {
    ul.innerHTML = '';
    empty.style.display = 'block';
    if (state.search) {
      empty.querySelector('.empty-icon').textContent = '🔍';
      empty.querySelector('.empty-title').textContent = '검색 결과 없음';
      empty.querySelector('.empty-desc').textContent = `"${state.search}"와 일치하는 항목이 없습니다`;
    } else {
      empty.querySelector('.empty-icon').textContent = '📝';
      empty.querySelector('.empty-title').textContent = '할 일이 없습니다';
      empty.querySelector('.empty-desc').textContent = '위에서 새 할 일을 추가해보세요!';
    }
    return;
  }
  empty.style.display = 'none';

  ul.innerHTML = list.map(todo => renderTodoItem(todo)).join('');

  // Update header title
  const titles = {
    all: '전체 할 일', today: '오늘의 할 일',
    active: '진행 중', completed: '완료된 할 일', overdue: '기한 초과'
  };
  const catFilter = state.categoryFilter && getCategoryById(state.categoryFilter);
  document.getElementById('headerTitle').textContent =
    catFilter ? catFilter.name : (titles[state.filter] || '할 일');
}

function renderTodoItem(todo) {
  const cat = todo.categoryId ? getCategoryById(todo.categoryId) : null;
  const overdue = !todo.completed && isOverdue(todo.dueDate);
  const dueToday = !todo.completed && isDueToday(todo.dueDate);
  const selected = state.selectedIds.has(todo.id);

  let dateBadge = '';
  if (todo.dueDate) {
    const cls = overdue ? 'overdue' : dueToday ? 'due-today' : '';
    const label = overdue ? '⚠ ' + formatDate(todo.dueDate) : (dueToday ? '📅 오늘' : '📅 ' + formatDate(todo.dueDate));
    dateBadge = `<span class="todo-badge badge-date ${cls}">${label}</span>`;
  }

  const catBadge = cat
    ? `<span class="todo-badge badge-category" style="background:${escapeHtml(cat.color)}">${escapeHtml(cat.name)}</span>`
    : '';

  const tagBadges = (todo.tags || []).map(tag =>
    `<span class="todo-badge badge-tag">#${escapeHtml(tag)}</span>`
  ).join('');

  const noteLine = todo.note
    ? `<div class="todo-note">${escapeHtml(todo.note)}</div>`
    : '';

  const titleHtml = highlightText(todo.title, state.search);

  return `
    <li class="todo-item priority-${todo.priority} ${todo.completed ? 'completed' : ''} ${selected ? 'selected' : ''}"
        data-id="${todo.id}"
        draggable="true">
      <input type="checkbox" class="todo-select" ${selected ? 'checked' : ''} data-select="${todo.id}" title="선택" />
      <span class="drag-handle" title="드래그하여 순서 변경">⠿</span>
      <span class="todo-check" data-toggle="${todo.id}" title="완료 토글 (클릭)"></span>
      <div class="todo-body">
        <div class="todo-title">${titleHtml}</div>
        ${noteLine}
        <div class="todo-meta">
          ${catBadge}
          ${dateBadge}
          ${tagBadges}
        </div>
      </div>
      <div class="todo-actions">
        <button class="todo-action-btn" data-edit="${todo.id}" title="수정 (더블클릭)">✏️</button>
        <button class="todo-action-btn delete" data-delete="${todo.id}" title="삭제">🗑️</button>
      </div>
    </li>
  `;
}

function renderBulkActions() {
  const el = document.getElementById('bulkActions');
  el.style.display = state.selectedIds.size > 0 ? 'flex' : 'none';
  const allVisible = getFilteredTodos();
  const allSelected = allVisible.length > 0 && allVisible.every(t => state.selectedIds.has(t.id));
  document.getElementById('selectAllCheck').checked = allSelected;
}

function renderCategorySelects() {
  const opts = '<option value="">카테고리 없음</option>' +
    state.categories.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
  document.getElementById('addFormCategory').innerHTML = opts;
  const editCat = document.getElementById('editCategory');
  if (editCat) editCat.innerHTML = opts;
}

// ============================================================
// Edit Modal
// ============================================================
function openEditModal(id) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  state.editingId = id;
  state.editPriority = todo.priority || 'medium';

  document.getElementById('editTitle').value = todo.title;
  document.getElementById('editNote').value = todo.note || '';
  document.getElementById('editDueDate').value = todo.dueDate || '';
  document.getElementById('editTags').value = (todo.tags || []).join(', ');

  renderCategorySelects();
  document.getElementById('editCategory').value = todo.categoryId || '';

  // Priority buttons
  document.querySelectorAll('#editPriorityOptions .priority-option').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.priority === state.editPriority);
  });

  document.getElementById('editModal').style.display = 'flex';
  document.getElementById('editTitle').focus();
}

function closeEditModal() {
  document.getElementById('editModal').style.display = 'none';
  state.editingId = null;
}

function saveEditModal() {
  if (!state.editingId) return;
  const title = document.getElementById('editTitle').value.trim();
  if (!title) { showToast('제목을 입력해주세요', 'error'); return; }

  const rawTags = document.getElementById('editTags').value;
  const tags = rawTags.split(',').map(t => t.trim()).filter(Boolean);

  updateTodo(state.editingId, {
    title,
    note: document.getElementById('editNote').value.trim(),
    priority: state.editPriority,
    dueDate: document.getElementById('editDueDate').value || null,
    categoryId: document.getElementById('editCategory').value || null,
    tags,
  });

  closeEditModal();
  showToast('저장되었습니다', 'success');
}

// ============================================================
// Category Modal
// ============================================================
function openCategoryModal() {
  document.getElementById('categoryName').value = '';
  state.newCategoryColor = CATEGORY_COLORS[0];
  renderColorOptions();
  document.getElementById('categoryModal').style.display = 'flex';
  document.getElementById('categoryName').focus();
}

function closeCategoryModal() {
  document.getElementById('categoryModal').style.display = 'none';
}

function saveCategoryModal() {
  const name = document.getElementById('categoryName').value.trim();
  if (!name) { showToast('카테고리 이름을 입력해주세요', 'error'); return; }
  addCategory(name, state.newCategoryColor);
  closeCategoryModal();
  showToast(`'${name}' 카테고리가 추가되었습니다`, 'success');
}

function renderColorOptions() {
  const el = document.getElementById('colorOptions');
  el.innerHTML = CATEGORY_COLORS.map(color => `
    <span class="color-opt ${color === state.newCategoryColor ? 'selected' : ''}"
          style="background:${color}" data-color="${color}" title="${color}"></span>
  `).join('');
}

// ============================================================
// Toast
// ============================================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 250);
  }, 2500);
}

// ============================================================
// Drag & Drop
// ============================================================
let dragId = null;

function initDragDrop() {
  const ul = document.getElementById('todoList');

  ul.addEventListener('dragstart', e => {
    const item = e.target.closest('.todo-item');
    if (!item) return;
    dragId = item.dataset.id;
    item.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  ul.addEventListener('dragend', e => {
    const item = e.target.closest('.todo-item');
    if (item) item.classList.remove('dragging');
    document.querySelectorAll('.todo-item.drag-over').forEach(el => el.classList.remove('drag-over'));
    dragId = null;
  });

  ul.addEventListener('dragover', e => {
    e.preventDefault();
    const item = e.target.closest('.todo-item');
    if (!item || item.dataset.id === dragId) return;
    document.querySelectorAll('.todo-item.drag-over').forEach(el => el.classList.remove('drag-over'));
    item.classList.add('drag-over');
  });

  ul.addEventListener('drop', e => {
    e.preventDefault();
    const target = e.target.closest('.todo-item');
    if (!target || !dragId || target.dataset.id === dragId) return;

    const fromId = dragId;
    const toId = target.dataset.id;

    const fromIdx = state.todos.findIndex(t => t.id === fromId);
    const toIdx = state.todos.findIndex(t => t.id === toId);

    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = state.todos.splice(fromIdx, 1);
    state.todos.splice(toIdx, 0, moved);

    saveData();
    state.sort = 'created'; // reset sort to preserve manual order
    document.getElementById('sortSelect').value = 'created';
    renderTodoList();
  });
}

// ============================================================
// Add Form priority cycle
// ============================================================
function cyclePriority() {
  const cycle = ['medium', 'high', 'low'];
  const idx = cycle.indexOf(state.addPriority);
  state.addPriority = cycle[(idx + 1) % cycle.length];
  updateAddPriorityBtn();
}

function updateAddPriorityBtn() {
  const btn = document.getElementById('addFormPriorityBtn');
  btn.dataset.priority = state.addPriority;
  btn.querySelector('.priority-dot').className = `priority-dot ${state.addPriority}`;
  const titles = { high: '우선순위: 높음', medium: '우선순위: 중간', low: '우선순위: 낮음' };
  btn.title = titles[state.addPriority];
}

// ============================================================
// Event Listeners
// ============================================================
function initEvents() {
  // Add form
  document.getElementById('addForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = document.getElementById('addInput');
    const title = input.value.trim();
    if (!title) return;

    const rawTags = document.getElementById('addFormTags').value;
    const tags = rawTags.split(',').map(t => t.trim()).filter(Boolean);

    addTodo(title, {
      priority: state.addPriority,
      dueDate: document.getElementById('addFormDate').value || null,
      categoryId: document.getElementById('addFormCategory').value || null,
      tags,
    });

    input.value = '';
    document.getElementById('addFormDate').value = '';
    document.getElementById('addFormTags').value = '';
    document.getElementById('addFormCategory').value = '';
    input.focus();
  });

  document.getElementById('addFormPriorityBtn').addEventListener('click', cyclePriority);

  // Theme toggle
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);

  // Nav filters
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      state.categoryFilter = null;
      state.selectedIds.clear();
      render();
    });
  });

  // Category list (delegated)
  document.getElementById('categoryList').addEventListener('click', e => {
    const deleteBtn = e.target.closest('[data-delete-cat]');
    if (deleteBtn) {
      e.stopPropagation();
      deleteCategory(deleteBtn.dataset.deleteCat);
      return;
    }
    const item = e.target.closest('.category-item');
    if (item) {
      const id = item.dataset.catId;
      state.categoryFilter = state.categoryFilter === id ? null : id;
      state.filter = 'all';
      state.selectedIds.clear();
      render();
    }
  });

  document.getElementById('addCategoryBtn').addEventListener('click', openCategoryModal);

  // Search
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  searchInput.addEventListener('input', () => {
    state.search = searchInput.value;
    searchClear.style.display = state.search ? 'inline-flex' : 'none';
    renderTodoList();
  });
  searchClear.addEventListener('click', () => {
    state.search = '';
    searchInput.value = '';
    searchClear.style.display = 'none';
    renderTodoList();
    searchInput.focus();
  });

  // Sort
  document.getElementById('sortSelect').addEventListener('change', e => {
    state.sort = e.target.value;
    renderTodoList();
  });

  // Todo list (delegated)
  const todoList = document.getElementById('todoList');
  todoList.addEventListener('click', e => {
    const toggle = e.target.closest('[data-toggle]');
    if (toggle) { toggleTodo(toggle.dataset.toggle); return; }

    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) { openEditModal(editBtn.dataset.edit); return; }

    const deleteBtn = e.target.closest('[data-delete]');
    if (deleteBtn) { deleteTodo(deleteBtn.dataset.delete); return; }

    const selectChk = e.target.closest('[data-select]');
    if (selectChk) {
      const id = selectChk.dataset.select;
      if (selectChk.checked) state.selectedIds.add(id);
      else state.selectedIds.delete(id);
      renderBulkActions();
      const item = document.querySelector(`[data-id="${id}"]`);
      if (item) item.classList.toggle('selected', selectChk.checked);
      return;
    }
  });

  todoList.addEventListener('dblclick', e => {
    const item = e.target.closest('.todo-item');
    if (item && !e.target.closest('[data-toggle]') && !e.target.closest('input')) {
      openEditModal(item.dataset.id);
    }
  });

  // Bulk actions
  document.getElementById('selectAllCheck').addEventListener('change', e => {
    const visible = getFilteredTodos();
    if (e.target.checked) visible.forEach(t => state.selectedIds.add(t.id));
    else state.selectedIds.clear();
    renderTodoList();
    renderBulkActions();
  });
  document.getElementById('bulkComplete').addEventListener('click', () => completeSelected(true));
  document.getElementById('bulkUncomplete').addEventListener('click', () => completeSelected(false));
  document.getElementById('bulkDelete').addEventListener('click', deleteSelected);
  document.getElementById('clearCompleted').addEventListener('click', clearCompleted);

  // Edit Modal
  document.getElementById('editModalClose').addEventListener('click', closeEditModal);
  document.getElementById('editModalCancel').addEventListener('click', closeEditModal);
  document.getElementById('editModalSave').addEventListener('click', saveEditModal);
  document.getElementById('editModal').addEventListener('click', e => {
    if (e.target === document.getElementById('editModal')) closeEditModal();
  });
  document.getElementById('editTitle').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveEditModal();
  });

  // Edit priority options
  document.querySelectorAll('#editPriorityOptions .priority-option').forEach(btn => {
    btn.addEventListener('click', () => {
      state.editPriority = btn.dataset.priority;
      document.querySelectorAll('#editPriorityOptions .priority-option').forEach(b =>
        b.classList.toggle('selected', b.dataset.priority === state.editPriority)
      );
    });
  });

  // Category Modal
  document.getElementById('categoryModalClose').addEventListener('click', closeCategoryModal);
  document.getElementById('categoryModalCancel').addEventListener('click', closeCategoryModal);
  document.getElementById('categoryModalSave').addEventListener('click', saveCategoryModal);
  document.getElementById('categoryModal').addEventListener('click', e => {
    if (e.target === document.getElementById('categoryModal')) closeCategoryModal();
  });
  document.getElementById('categoryName').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveCategoryModal();
  });
  document.getElementById('colorOptions').addEventListener('click', e => {
    const opt = e.target.closest('.color-opt');
    if (opt) {
      state.newCategoryColor = opt.dataset.color;
      document.querySelectorAll('.color-opt').forEach(el =>
        el.classList.toggle('selected', el.dataset.color === state.newCategoryColor)
      );
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    const tag = document.activeElement.tagName;
    const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);

    if (e.key === 'Escape') {
      if (document.getElementById('editModal').style.display !== 'none') { closeEditModal(); return; }
      if (document.getElementById('categoryModal').style.display !== 'none') { closeCategoryModal(); return; }
      if (document.getElementById('shortcutHelp').style.display !== 'none') {
        document.getElementById('shortcutHelp').style.display = 'none'; return;
      }
      if (state.search) {
        state.search = '';
        document.getElementById('searchInput').value = '';
        document.getElementById('searchClear').style.display = 'none';
        renderTodoList(); return;
      }
      state.selectedIds.clear();
      renderBulkActions();
      renderTodoList();
      return;
    }

    if (!inInput) {
      if (e.key === 't' || e.key === 'T') { toggleTheme(); return; }
      if (e.key === '?') {
        const help = document.getElementById('shortcutHelp');
        help.style.display = help.style.display === 'none' ? 'block' : 'none';
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedIds.size) {
        e.preventDefault();
        deleteSelected();
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
      e.preventDefault();
      document.getElementById('searchInput').focus();
      document.getElementById('searchInput').select();
      return;
    }
  });

  // Click outside shortcut help to close
  document.addEventListener('click', e => {
    const help = document.getElementById('shortcutHelp');
    if (help.style.display !== 'none' && !help.contains(e.target)) {
      help.style.display = 'none';
    }
  });
}

// ============================================================
// Theme
// ============================================================
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.dataset.theme === 'dark';
  html.dataset.theme = isDark ? 'light' : 'dark';
  document.getElementById('themeToggle').querySelector('.theme-icon').textContent = isDark ? '🌙' : '☀️';
  localStorage.setItem('todo_theme', html.dataset.theme);
}

function loadTheme() {
  const saved = localStorage.getItem('todo_theme');
  if (saved) {
    document.documentElement.dataset.theme = saved;
    document.getElementById('themeToggle').querySelector('.theme-icon').textContent =
      saved === 'dark' ? '☀️' : '🌙';
  }
}

// ============================================================
// Date header
// ============================================================
function updateDateHeader() {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ko-KR', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  });
  document.getElementById('headerDate').textContent = dateStr;
}

// ============================================================
// Demo data (first launch)
// ============================================================
function maybeAddDemoData() {
  if (state.todos.length > 0) return;
  const today = getTodayStr();
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const work = state.categories.find(c => c.name === '업무')?.id || null;
  const personal = state.categories.find(c => c.name === '개인')?.id || null;
  const study = state.categories.find(c => c.name === '학습')?.id || null;

  state.todos = [
    {
      id: uid(), title: '분기 보고서 작성', note: '3분기 KPI 분석 포함',
      completed: false, priority: 'high', dueDate: today,
      categoryId: work, tags: ['보고서', '중요'], createdAt: Date.now() - 5000,
    },
    {
      id: uid(), title: 'React 강의 수강', note: 'Udemy React 완성 강의 섹션 7',
      completed: false, priority: 'medium', dueDate: tomorrow,
      categoryId: study, tags: ['React', '프론트엔드'], createdAt: Date.now() - 4000,
    },
    {
      id: uid(), title: '운동 — 헬스장 1시간',
      completed: true, priority: 'low', dueDate: today,
      categoryId: personal, tags: ['건강'], createdAt: Date.now() - 3000,
    },
    {
      id: uid(), title: '팀 미팅 준비 (슬라이드)',
      completed: false, priority: 'high', dueDate: yesterday,
      categoryId: work, tags: [], createdAt: Date.now() - 2000,
    },
    {
      id: uid(), title: '책 읽기 — 클린 코드 5장',
      completed: false, priority: 'low', dueDate: null,
      categoryId: study, tags: ['독서'], createdAt: Date.now() - 1000,
    },
  ];
  saveData();
}

// ============================================================
// Init
// ============================================================
function init() {
  loadTheme();
  loadData();
  maybeAddDemoData();
  renderCategorySelects();
  initDragDrop();
  initEvents();
  updateDateHeader();
  render();
  document.getElementById('addInput').focus();
}

document.addEventListener('DOMContentLoaded', init);
