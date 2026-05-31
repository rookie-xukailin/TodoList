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
    return '#E0E0E0';
  }

  render() {
    const completed = this.tasks.filter((t) => this._progress(t) === 100).length;
    const total = this.tasks.length;

    // Stats bar
    if (total > 0) {
      this.statsBar.classList.remove('hidden-stats');
      this.statsBar.innerHTML = `已完成 <span class="count">${completed}</span> / <span class="count">${total}</span> 项`;
    } else {
      this.statsBar.classList.add('hidden-stats');
    }

    // Task list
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
          return `
        <div class="task-item${doneClass}${disableClass}" data-id="${t.id}">
          <span class="priority-badge ${prio}">${prio}</span>
          <div class="task-checkbox" data-action="toggle">${pct === 100 ? '✓' : ''}</div>
          <div class="task-progress-area" data-action="progress" title="点击进度条设置进度">
            <div class="task-progress-bar">
              <div class="task-progress-fill" style="width:${pct}%;background:${color}"></div>
            </div>
            <span class="task-progress-text">${pct}%</span>
          </div>
          <span class="task-title">${this._escape(t.title)}</span>
          <button class="task-delete" data-action="delete" title="删除"${!this.editable ? ' style="display:none"' : ''}>×</button>
        </div>`;
        })
        .join('');
    }

    this._bindEvents();
  }

  _escape(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  _bindEvents() {
    this.container.querySelectorAll('.task-item:not(.readonly)').forEach((item) => {
      item.addEventListener('click', async (e) => {
        if (!this.editable) return;
        const id = item.dataset.id;
        const action = e.target.dataset.action || e.target.closest('[data-action]')?.dataset?.action;

        // Toggle: click checkbox → 0↔100
        if (action === 'toggle') {
          await window.api.toggleTask(id);
          if (this.onDataChange) this.onDataChange();
          await this.load(this.currentDate, this.editable, this.emptyMsg);
          return;
        }

        // Progress bar click: set progress based on click position
        if (action === 'progress') {
          const bar = e.target.closest('.task-progress-bar');
          if (bar) {
            const rect = bar.getBoundingClientRect();
            const pct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
            await window.api.setProgress(id, Math.max(0, Math.min(100, pct)));
            if (this.onDataChange) this.onDataChange();
            await this.load(this.currentDate, this.editable, this.emptyMsg);
          }
          return;
        }

        // Delete
        if (action === 'delete') {
          await window.api.deleteTask(id);
          if (this.onDataChange) this.onDataChange();
          await this.load(this.currentDate, this.editable, this.emptyMsg);
          return;
        }
      });
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TaskManager;
}
