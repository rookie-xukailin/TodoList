// Tasks component
class TaskManager {
  constructor(listContainer, statsBar, onDataChange) {
    this.container = listContainer;
    this.statsBar = statsBar;
    this.onDataChange = onDataChange;
    this.tasks = [];
    this.currentDate = '';
    this.editable = true;
    this.emptyMsg = '今天还没有计划，添加一个吧';
    this._dragId = null;
    this._dragFill = null;
    this._dragText = null;
    this._editingId = null;
  }

  async load(date, editable, emptyMsg) {
    this.currentDate = date;
    this.editable = editable !== false;
    this.emptyMsg = emptyMsg || '今天还没有计划，添加一个吧';
    this.tasks = await window.api.getTasksByDate(date);
    this.render();
  }

  _progress(t) {
    return t.progress ?? (t.completed ? 100 : 0);
  }

  _getProgressColor(pct) {
    if (pct >= 100) return '#4CAF50';
    if (pct >= 60) return '#8BC34A';
    if (pct >= 30) return '#FFC107';
    if (pct >= 10) return '#FF9800';
    return '#81D4FA';
  }

  render() {
    const completed = this.tasks.filter((t) => this._progress(t) === 100).length;
    const total = this.tasks.length;

    if (total > 0) {
      this.statsBar.classList.remove('hidden-stats');
      this.statsBar.innerHTML = `已完成 <span class="count">${completed}</span> / <span class="count">${total}</span> 项`;
    } else {
      this.statsBar.classList.add('hidden-stats');
    }

    if (this.tasks.length === 0) {
      this.container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📝</div>
          <div class="empty-text">${this.emptyMsg}</div>
        </div>`;
    } else {
      const disableClass = this.editable ? '' : ' readonly';
      this.container.innerHTML = this.tasks
        .map((t) => {
          const prio = t.priority || 'P2';
          const pct = this._progress(t);
          const doneClass = pct === 100 ? ' completed' : '';
          const color = this._getProgressColor(pct);
          const snap = Math.round(pct / 10) * 10;
          return `
        <div class="task-item${doneClass}${disableClass}" data-id="${t.id}">
          <span class="priority-badge ${prio}">${prio}</span>
          <div class="task-checkbox" data-action="toggle">${pct === 100 ? '✓' : ''}</div>
          <div class="task-progress-area" data-action="progress">
            <div class="task-progress-bar">
              <div class="task-progress-fill" style="width:${snap}%;background:${color}"></div>
            </div>
            <span class="task-progress-text" style="color:${color}">${snap}%</span>
          </div>
          <span class="task-title" data-action="edit">${this._escape(t.title)}</span>
          <button class="task-delete" data-action="delete" title="删除"${!this.editable ? ' style="display:none"' : ''}>×</button>
        </div>`;
        })
        .join('');
    }

    this._bindEvents();
    this._bindDragEvents();
  }

  _escape(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  _bindEvents() {
    const self = this;
    this.container.querySelectorAll('.task-item:not(.readonly)').forEach((item) => {
      item.addEventListener('click', async (e) => {
        if (!this.editable) return;
        const id = item.dataset.id;
        const action = e.target.dataset.action || e.target.closest('[data-action]')?.dataset?.action;

        if (action === 'toggle') {
          await window.api.toggleTask(id);
          if (this.onDataChange) this.onDataChange();
          await this.load(this.currentDate, this.editable, this.emptyMsg);
          return;
        }

        if (action === 'delete') {
          await window.api.deleteTask(id);
          if (this.onDataChange) this.onDataChange();
          await this.load(this.currentDate, this.editable, this.emptyMsg);
          return;
        }

        if (action === 'edit') {
          self._startEdit(item, id);
          return;
        }
      });
    });
  }

  _startEdit(item, id) {
    if (!this.editable || this._editingId) return;
    this._editingId = id;
    const titleEl = item.querySelector('.task-title');
    const task = this.tasks.find(t => t.id === id);
    const oldTitle = task ? task.title : titleEl.textContent;
    const oldPriority = (task && task.priority) ? task.priority.trim().toUpperCase() : 'P2';

    titleEl.innerHTML = `
      <div class="edit-inline">
        <input class="edit-title-input" value="${this._escape(oldTitle)}" maxlength="100" />
        <select class="edit-priority-select">
          <option value="P0">P0</option>
          <option value="P1">P1</option>
          <option value="P2">P2</option>
        </select>
        <button class="edit-save-btn">保存</button>
        <button class="edit-cancel-btn">取消</button>
      </div>`;

    const input = titleEl.querySelector('.edit-title-input');
    const selectEl = titleEl.querySelector('.edit-priority-select');
    selectEl.value = ['P0','P1','P2'].includes(oldPriority) ? oldPriority : 'P2';
    const saveBtn = titleEl.querySelector('.edit-save-btn');
    const cancelBtn = titleEl.querySelector('.edit-cancel-btn');

    input.focus();
    input.select();

    const done = () => { this._editingId = null; };

    const save = (e) => {
      if (e) e.stopPropagation();
      const newTitle = input.value.trim();
      const newPriority = selectEl.value;
      if (!newTitle) return;
      done();
      window.api.updateTask(id, { title: newTitle, priority: newPriority }).then(() => {
        if (this.onDataChange) this.onDataChange();
        this.load(this.currentDate, this.editable, this.emptyMsg);
      });
    };

    const cancel = (e) => {
      if (e) e.stopPropagation();
      done();
      this.load(this.currentDate, this.editable, this.emptyMsg);
    };

    saveBtn.addEventListener('click', save);
    cancelBtn.addEventListener('click', cancel);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.stopPropagation(); save(); }
      if (e.key === 'Escape') { e.stopPropagation(); cancel(); }
    });
    // 防止下拉框点击冒泡触发父级事件
    selectEl.addEventListener('mousedown', (e) => { e.stopPropagation(); });
  }

  _bindDragEvents() {
    const self = this;

    function updateVisual(bar, pct) {
      const snap = Math.max(0, Math.min(100, Math.round(pct / 10) * 10));
      const color = self._getProgressColor(snap);
      const fill = bar.querySelector('.task-progress-fill');
      const text = bar.parentElement.querySelector('.task-progress-text');
      fill.style.width = snap + '%';
      fill.style.background = color;
      text.textContent = snap + '%';
      text.style.color = color;
    }

    this.container.querySelectorAll('.task-progress-area[data-action="progress"]').forEach((area) => {
      const bar = area.querySelector('.task-progress-bar');

      bar.addEventListener('mousedown', (e) => {
        if (!self.editable) return;
        e.preventDefault();
        e.stopPropagation();
        const item = area.closest('.task-item');
        self._dragId = item ? item.dataset.id : null;
        self._dragFill = bar.querySelector('.task-progress-fill');
        self._dragText = area.querySelector('.task-progress-text');

        const rect = bar.getBoundingClientRect();
        const raw = ((e.clientX - rect.left) / rect.width) * 100;
        updateVisual(bar, raw);
      });
    });
  }

  // Global drag handlers (attached by renderer or here via document)
  bindGlobalDrag() {
    const self = this;
    if (this._globalBound) return;
    this._globalBound = true;

    document.addEventListener('mousemove', (e) => {
      if (!self._dragId || !self._dragFill || !self._dragText) return;
      const bar = self._dragFill.closest('.task-progress-bar');
      if (!bar) return;
      const rect = bar.getBoundingClientRect();
      let raw = ((e.clientX - rect.left) / rect.width) * 100;
      const snap = Math.max(0, Math.min(100, Math.round(raw / 10) * 10));
      const color = self._getProgressColor(snap);
      self._dragFill.style.width = snap + '%';
      self._dragFill.style.background = color;
      self._dragText.textContent = snap + '%';
      self._dragText.style.color = color;
    });

    document.addEventListener('mouseup', async () => {
      if (!self._dragId) return;
      const pctText = self._dragText ? self._dragText.textContent : '0%';
      const pct = parseInt(pctText) || 0;
      const id = self._dragId;
      self._dragId = null;
      self._dragFill = null;
      self._dragText = null;

      await window.api.setProgress(id, pct);
      if (self.onDataChange) self.onDataChange();
      await self.load(self.currentDate, self.editable, self.emptyMsg);
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TaskManager;
}
