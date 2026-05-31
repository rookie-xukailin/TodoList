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

  render() {
    const completed = this.tasks.filter((t) => t.completed).length;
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
        .map(
          (t) => {
            const prio = t.priority || 'P2';
            return `
        <div class="task-item ${t.completed ? 'completed' : ''}${disableClass}" data-id="${t.id}">
          <span class="priority-badge ${prio}">${prio}</span>
          <div class="task-checkbox" data-action="toggle">${t.completed ? '✓' : ''}</div>
          <span class="task-title">${this._escape(t.title)}</span>
          <button class="task-delete" data-action="delete" title="删除"${!this.editable ? ' style="display:none"' : ''}>×</button>
        </div>`;
          }
        )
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
    this.container.querySelectorAll('.task-item').forEach((item) => {
      if (item.classList.contains('readonly')) return; // No interaction on past dates

      item.addEventListener('click', async (e) => {
        if (!this.editable) return;
        const id = item.dataset.id;
        const action = e.target.dataset.action;

        if (action === 'toggle' || (!action && e.target === item.querySelector('.task-title'))) {
          await window.api.toggleTask(id);
          await this.load(this.currentDate, this.editable, this.isPastDate);
          if (this.onDataChange) this.onDataChange();
        }

        if (action === 'delete') {
          await window.api.deleteTask(id);
          await this.load(this.currentDate, this.editable, this.isPastDate);
          if (this.onDataChange) this.onDataChange();
        }
      });
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TaskManager;
}
