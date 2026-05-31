// Tasks component
class TaskManager {
  constructor(listContainer, statsBar, onDataChange) {
    this.container = listContainer;
    this.statsBar = statsBar;
    this.onDataChange = onDataChange;
    this.tasks = [];
    this.currentDate = new Date().toISOString().slice(0, 10);
  }

  async load(date) {
    this.currentDate = date;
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
          <div class="empty-text">今天还没有计划，添加一个吧</div>
        </div>`;
    } else {
      this.container.innerHTML = this.tasks
        .map(
          (t) => `
        <div class="task-item ${t.completed ? 'completed' : ''}" data-id="${t.id}">
          <div class="task-checkbox" data-action="toggle">${t.completed ? '✓' : ''}</div>
          <span class="task-title">${this._escape(t.title)}</span>
          <button class="task-delete" data-action="delete" title="删除">×</button>
        </div>`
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
      item.addEventListener('click', async (e) => {
        const id = item.dataset.id;
        const action = e.target.dataset.action;

        if (action === 'toggle' || (!action && e.target === item.querySelector('.task-title'))) {
          await window.api.toggleTask(id);
          await this.load(this.currentDate);
          if (this.onDataChange) this.onDataChange();
        }

        if (action === 'delete') {
          await window.api.deleteTask(id);
          await this.load(this.currentDate);
          if (this.onDataChange) this.onDataChange();
        }
      });
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TaskManager;
}
