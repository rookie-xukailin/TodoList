// Weekly summary component
class SummaryManager {
  constructor(contentContainer, historyContainer, toggleHistoryBtn) {
    this.contentContainer = contentContainer;
    this.historyContainer = historyContainer;
    this.toggleHistoryBtn = toggleHistoryBtn;
    this.summaries = [];
    this.showingHistory = false;
  }

  async init() {
    this.summaries = await window.api.getSummaries();
    await window.api.checkWeeklySummary();
    this.summaries = await window.api.getSummaries();
    this.render();
    this._bindEvents();
  }

  render() {
    const visible = this.summaries.filter((s) => !s.hidden);
    const latest = visible.length > 0 ? visible[0] : null;

    // Main content
    if (latest) {
      try {
        const data = JSON.parse(latest.content);
        this.contentContainer.innerHTML = `
          <div class="summary-card">
            <div class="summary-week">${this._formatWeek(latest.weekStart, latest.weekEnd)}</div>
            <div class="summary-stat">
              <span class="rate">${data.completionRate}%</span>
              <span>任务完成率</span>
            </div>
            <div class="summary-stat" style="font-size:13px; color:var(--text-secondary);">
              完成 ${data.completedCount}/${data.totalCount} 项任务
            </div>
            ${data.completedTasks.length > 0 ? `
              <hr class="summary-divider">
              <div class="summary-section-title">已完成</div>
              <div>${data.completedTasks.map((t) => `<span class="summary-task-tag done">${this._escape(t)}</span>`).join('')}</div>
            ` : ''}
            ${data.pendingTasks.length > 0 ? `
              <hr class="summary-divider">
              <div class="summary-section-title">未完成</div>
              <div>${data.pendingTasks.map((t) => `<span class="summary-task-tag pending">${this._escape(t)}</span>`).join('')}</div>
            ` : ''}
            <button class="hide-btn" data-action="hide" data-id="${latest.id}">隐藏此总结</button>
          </div>`;
      } catch {
        this.contentContainer.innerHTML = '<div class="no-summary">暂无总结数据</div>';
      }
    } else {
      this.contentContainer.innerHTML =
        '<div class="no-summary">暂无工作总结<br><small>每周五 16:00 自动生成本周总结</small></div>';
    }

    // History list
    if (this.showingHistory) {
      this.historyContainer.classList.remove('hidden');
      if (this.summaries.length <= 1) {
        this.historyContainer.innerHTML =
          '<div class="no-summary">暂无更多历史总结</div>';
      } else {
        this.historyContainer.innerHTML = this.summaries
          .slice(1)
          .map((s) => {
            let rate = '--';
            try {
              const d = JSON.parse(s.content);
              rate = d.completionRate + '%';
            } catch {}
            return `
            <div class="history-item" data-summary-id="${s.id}">
              <div class="history-week">${this._formatWeek(s.weekStart, s.weekEnd)}</div>
              <div class="history-rate">完成率: ${rate}</div>
            </div>`;
          })
          .join('');
      }
    } else {
      this.historyContainer.classList.add('hidden');
    }

    this._bindEvents();
  }

  _formatWeek(start, end) {
    return `${start} 至 ${end}`;
  }

  _escape(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  _bindEvents() {
    // Static button bind once
    if (!this._staticBound) {
      this._staticBound = true;
      this.toggleHistoryBtn.addEventListener('click', () => {
        this.showingHistory = !this.showingHistory;
        this.toggleHistoryBtn.textContent = this.showingHistory ? '隐藏历史总结' : '查看历史总结';
        this.render();
      });
    }

    // Dynamic content bindings (replaced by innerHTML each render)
    this.contentContainer.querySelectorAll('[data-action="hide"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.api.hideSummary(btn.dataset.id);
        this.summaries = await window.api.getSummaries();
        this.render();
      });
    });

    this.historyContainer.querySelectorAll('.history-item').forEach((item) => {
      item.addEventListener('click', async () => {
        const id = item.dataset.summaryId;
        const summary = this.summaries.find((s) => s.id === id);
        if (summary) {
          await window.api.showSummary(id);
          this.summaries = await window.api.getSummaries();
          this.showingHistory = false;
          this.toggleHistoryBtn.textContent = '查看历史总结';
          this.render();
        }
      });
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SummaryManager;
}
