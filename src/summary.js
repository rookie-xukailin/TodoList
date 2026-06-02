// Weekly summary component
class SummaryManager {
  constructor(contentContainer, historyContainer, toggleHistoryBtn) {
    this.contentContainer = contentContainer;
    this.historyContainer = historyContainer;
    this.toggleHistoryBtn = toggleHistoryBtn;
    this.summaries = [];
    this.showingHistory = false;
    this.reportFiles = { daily: [], weekly: [], analysis: [] };
  }

  async init() {
    this.summaries = await window.api.getSummaries();
    await window.api.checkWeeklySummary();
    this.summaries = await window.api.getSummaries();
    await this._loadReports();
    this.render(); // render() already calls _bindEvents()
  }

  async _loadReports() {
    try { this.reportFiles = await window.api.listReports(); }
    catch { this.reportFiles = { daily: [], weekly: [], analysis: [] }; }
  }

  _currentWeekRange() {
    const now = new Date(); const dw = now.getDay();
    const mon = new Date(now); mon.setDate(now.getDate() - dw + (dw === 0 ? -6 : 1));
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    const fmt = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return { start: fmt(mon), end: fmt(sun) };
  }

  _isCurrentWeek(filename) {
    const ws = this._currentWeekRange();
    const match = filename.match(/(\d{4}-\d{2}-\d{2})/g);
    if (!match) return false;
    return match.some(d => d >= ws.start && d <= ws.end);
  }

  async refresh() {
    this.summaries = await window.api.getSummaries();
    await this._loadReports();
    this.render();
  }

  render() {
    const visible = this.summaries.filter(s => !s.hidden);
    const latest = visible.length > 0 ? visible[0] : null;
    const thisWeekAnalysis = this.reportFiles.analysis.filter(f => this._isCurrentWeek(f));

    let html = '';

    // ── Auto-summary ──
    if (latest) {
      try {
        const data = JSON.parse(latest.content);
        html += `<div class="summary-card">
          <div class="summary-week">${this._fmt(latest.weekStart, latest.weekEnd)}</div>
          <div class="summary-stat"><span class="rate">${data.completionRate}%</span><span>任务完成率</span></div>
          <div class="summary-stat" style="font-size:13px;color:var(--text-secondary)">完成 ${data.completedCount}/${data.totalCount} 项任务</div>`;
        if (data.completedTasks.length) html += '<hr class="summary-divider"><div class="summary-section-title">已完成</div><div>' + data.completedTasks.map(t => `<span class="summary-task-tag done">${this._esc(t)}</span>`).join('') + '</div>';
        if (data.pendingTasks.length) html += '<hr class="summary-divider"><div class="summary-section-title">未完成</div><div>' + data.pendingTasks.map(t => `<span class="summary-task-tag pending">${this._esc(t)}</span>`).join('') + '</div>';
        html += `<button class="hide-btn" data-action="hide" data-id="${latest.id}">隐藏此总结</button></div>`;
      } catch {
        html += '<div class="no-summary">暂无总结数据</div>';
      }
    }

    // ── This week's analysis reports ──
    if (thisWeekAnalysis.length > 0) {
      html += '<hr class="summary-divider" style="margin:14px 0;">';
      html += '<div class="summary-section-title" style="margin-bottom:6px;">本周分析报告</div>';
      thisWeekAnalysis.slice(0, 3).forEach(f => {
        html += `<div class="report-file-item" data-report-type="分析" data-report-name="${this._esc(f)}">📄 ${this._esc(f)}</div>`;
      });
    } else if (!latest) {
      html += '<div class="no-summary">暂无工作总结<br><small>周五 16:00 自动生成或点击下方按钮</small></div>';
    }

    this.contentContainer.innerHTML = html;

    // ── History ──
    if (this.showingHistory) {
      this.historyContainer.classList.remove('hidden');
      const oldAnalysis = this.reportFiles.analysis.filter(f => !this._isCurrentWeek(f));
      const oldSummaries = this.summaries.slice(thisWeekAnalysis.length > 0 || latest ? 1 : 0);

      let histHtml = '';
      if (oldSummaries.length > 0 || oldAnalysis.length > 0) {
        oldSummaries.forEach(s => {
          let rate = '--'; try { rate = JSON.parse(s.content).completionRate + '%'; } catch {}
          histHtml += `<div class="history-item" data-summary-id="${s.id}"><div class="history-week">${this._fmt(s.weekStart, s.weekEnd)}</div><div class="history-rate">完成率: ${rate}</div></div>`;
        });
        oldAnalysis.slice(0, 10).forEach(f => {
          histHtml += `<div class="history-item history-file" data-report-type="分析" data-report-name="${this._esc(f)}"><div class="history-week">📄 ${this._esc(f)}</div></div>`;
        });
      } else {
        histHtml = '<div class="no-summary">暂无更多历史记录</div>';
      }
      this.historyContainer.innerHTML = histHtml;
    } else {
      this.historyContainer.innerHTML = '';
      this.historyContainer.classList.add('hidden');
    }

    this._bindEvents();
  }

  _fmt(start, end) { return `${start} 至 ${end}`; }
  _esc(text) { const d = document.createElement('div'); d.textContent = text; return d.innerHTML; }

  _bindEvents() {
    if (!this._staticBound) {
      this._staticBound = true;
      this.toggleHistoryBtn.addEventListener('click', async () => {
        this.showingHistory = !this.showingHistory;
        this.toggleHistoryBtn.textContent = this.showingHistory ? '隐藏历史' : '查看历史总结';
        await this._loadReports();
        this.render();
      });
    }

    // Event delegation: report file clicks (CSP-safe via data-* attributes)
    const handleReportClick = (e) => {
      const el = e.target.closest('[data-report-type]');
      if (!el) return;
      const type = el.getAttribute('data-report-type');
      const name = el.getAttribute('data-report-name');
      window.api.openReport(type, name);
    };

    this.contentContainer.querySelectorAll('[data-action="hide"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await window.api.hideSummary(btn.dataset.id);
        this.summaries = await window.api.getSummaries();
        this.render();
      });
    });

    this.historyContainer.querySelectorAll('.history-item[data-summary-id]').forEach(item => {
      item.addEventListener('click', async () => {
        await window.api.showSummary(item.dataset.summaryId);
        this.summaries = await window.api.getSummaries();
        this.showingHistory = false;
        this.toggleHistoryBtn.textContent = '查看历史总结';
        this.render();
      });
    });

    // Bind report file links in BOTH content and history containers
    this.contentContainer.querySelectorAll('[data-report-type]').forEach(el => {
      el.addEventListener('click', handleReportClick);
    });
    this.historyContainer.querySelectorAll('[data-report-type]').forEach(el => {
      el.addEventListener('click', handleReportClick);
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SummaryManager;
}
