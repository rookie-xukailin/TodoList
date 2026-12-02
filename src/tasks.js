function safeParseJSON(str) { try { return JSON.parse(str); } catch { return {}; } }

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
    this._loading = false;
    this._copyTimers = new Set();
  }

  async load(date, editable, emptyMsg) {
    // If a load is in flight, queue this request so the latest params win.
    if (this._loadPromise) {
      this._pendingDate = date;
      this._pendingEditable = editable !== false;
      this._pendingMsg = emptyMsg;
      await this._loadPromise;
      // If another load was queued while we waited, skip (it'll handle it).
      if (this._pendingDate !== date) return;
      this._pendingDate = null;
    }
    this._loadPromise = (async () => {
      try {
        this.currentDate = date;
        this.editable = editable !== false;
        this.emptyMsg = emptyMsg || '今天还没有计划，添加一个吧';
        this.tasks = await window.api.getTasksByDate(date);
        this.render();
      } finally {
        this._loadPromise = null;
        // Process any queued load that arrived while we were fetching
        if (this._pendingDate) {
          const d = this._pendingDate, e = this._pendingEditable, m = this._pendingMsg;
          this._pendingDate = null;
          this.load(d, e, m);
        }
      }
    })();
    return this._loadPromise;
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
    // Persist any in-progress textarea edits before replacing innerHTML so
    // a background migration or concurrent load won't silently discard them.
    this._flushDirtyDetails();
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
          const d = t.details ? safeParseJSON(t.details) : {};
          const hasDetail = !!(d.completion || d.deliverables || d.issues || d.followUp || d.notes);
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
          <button class="task-detail-btn" data-action="detail" title="完成详情">📋${hasDetail ? '<i class="dot"></i>' : ''}</button>
          <button class="task-delete" data-action="delete" title="删除"${!this.editable ? ' style="display:none"' : ''}>×</button>
        </div>
        <div class="task-detail-card" data-id="${t.id}" style="display:none">
          <div class="detail-fields">
            <div class="detail-field">
              <label>📝 完成情况</label>
              <textarea placeholder="简要描述完成情况..." data-field="completion">${this._escape(d.completion || '')}</textarea>
            </div>
            <div class="detail-field">
              <label>📦 产出交付</label>
              <textarea placeholder="交付物、文档链接等..." data-field="deliverables">${this._escape(d.deliverables || '')}</textarea>
            </div>
            <div class="detail-field">
              <label>🚧 遇到的问题</label>
              <textarea placeholder="阻塞项、困难..." data-field="issues">${this._escape(d.issues || '')}</textarea>
            </div>
            <div class="detail-field">
              <label>🔜 后续跟进</label>
              <textarea placeholder="需要继续跟进的事项..." data-field="followUp">${this._escape(d.followUp || '')}</textarea>
            </div>
            <div class="detail-field">
              <label>💬 自由备注</label>
              <textarea placeholder="其他想记录的内容..." data-field="notes">${this._escape(d.notes || '')}</textarea>
            </div>
          </div>
          <div class="detail-actions">
            <button class="detail-copy-btn" data-action="copy-detail">复制详情</button>
            <span class="detail-hint">所有字段均为选填</span>
          </div>
        </div>`;
        })
        .join('');
    }

    this._bindEvents();
    this._bindDragEvents();
    this._bindDetailEvents();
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

    // Remove any orphaned overlay from previous aborted edits
    document.querySelectorAll('.edit-modal-overlay').forEach(el => el.remove());

    const task = this.tasks.find(t => t.id === id);
    const oldTitle = task ? task.title : '';
    const oldPriority = (task && task.priority) ? task.priority.trim().toUpperCase() : 'P2';

    // Create modal overlay
    const modal = document.createElement('div');
    modal.className = 'edit-modal-overlay';
    modal.innerHTML = `
      <div class="edit-modal-card">
        <div class="edit-modal-title">编辑任务</div>
        <div class="edit-modal-body">
          <label class="edit-modal-label">任务名称</label>
          <textarea class="edit-modal-input" maxlength="100" rows="3">${this._escape(oldTitle)}</textarea>
          <label class="edit-modal-label">优先级</label>
          <select class="edit-modal-priority">
            <option value="P0">P0 - 最高</option>
            <option value="P1">P1 - 重要</option>
            <option value="P2">P2 - 普通</option>
          </select>
        </div>
        <div class="edit-modal-footer">
          <button class="edit-modal-cancel">取消</button>
          <button class="edit-modal-save">保存</button>
        </div>
      </div>`;

    document.body.appendChild(modal);
    const input = modal.querySelector('.edit-modal-input');
    const selectEl = modal.querySelector('.edit-modal-priority');
    selectEl.value = ['P0','P1','P2'].includes(oldPriority) ? oldPriority : 'P2';
    const saveBtn = modal.querySelector('.edit-modal-save');
    const cancelBtn = modal.querySelector('.edit-modal-cancel');

    input.focus();
    input.select();

    const done = () => { if (modal.parentNode) modal.remove(); };

    const save = async (e) => {
      if (e) e.stopPropagation();
      const newTitle = input.value.replace(/\r?\n/g, ' ').trim();
      const newPriority = selectEl.value;
      if (!newTitle) { done(); this._editingId = null; return; }
      done();
      try {
        await window.api.updateTask(id, { title: newTitle, priority: newPriority });
        if (this.onDataChange) this.onDataChange();
        await this.load(this.currentDate, this.editable, this.emptyMsg);
      } catch (e) {
        console.error('Edit save failed:', e);
      } finally {
        this._editingId = null;
      }
    };

    const cancel = (e) => {
      if (e) e.stopPropagation();
      done();
      this._editingId = null;
    };

    saveBtn.addEventListener('click', save);
    cancelBtn.addEventListener('click', cancel);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) cancel();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.stopPropagation(); save(); }
      if (e.key === 'Escape') { e.stopPropagation(); cancel(); }
    });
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

  _bindDetailEvents() {
    const self = this;

    // Toggle detail panel
    this.container.querySelectorAll('[data-action="detail"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.closest('.task-item').dataset.id;
        const card = self.container.querySelector(`.task-detail-card[data-id="${id}"]`);
        if (!card) return;
        const showing = card.style.display !== 'none';
        card.style.display = showing ? 'none' : 'block';
      });
    });

    // Auto-save on textarea blur
    this.container.querySelectorAll('.task-detail-card textarea').forEach(ta => {
      ta.addEventListener('input', () => {
        ta._dirty = true;
      });
      ta.addEventListener('blur', () => {
        if (!ta._dirty) return;
        ta._dirty = false;
        const card = ta.closest('.task-detail-card');
        if (!card) return;
        const id = card.dataset.id;
        const details = {};
        card.querySelectorAll('textarea').forEach(t => {
          details[t.dataset.field] = t.value;
        });
        // Guard against the window being torn down mid-save. IPC invoke is
        // an async Promise; if the window is destroyed the call can still
        // resolve into a detached callback. Swallow the throw.
        try {
          window.api.updateTask(id, { details: JSON.stringify(details) }).catch(() => {});
        } catch {}
        // Update the 📋 dot indicator
        const item = self.container.querySelector(`.task-item[data-id="${id}"]`);
        if (item) {
          const btn = item.querySelector('[data-action="detail"]');
          const hasDetail = Object.values(details).some(v => v);
          if (btn) btn.innerHTML = '📋' + (hasDetail ? '<i class="dot"></i>' : '');
        }
      });
    });

    // Copy detail button (no emoji in output)
    this.container.querySelectorAll('[data-action="copy-detail"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const card = btn.closest('.task-detail-card');
        if (!card) return;
        const task = self.tasks.find(t => t.id === card.dataset.id);
        const title = task ? task.title : '';
        const labelMap = {
          completion: '完成情况', deliverables: '产出交付',
          issues: '遇到的问题', followUp: '后续跟进', notes: '自由备注',
        };
        const fields = card.querySelectorAll('.detail-field');
        let text = title;
        fields.forEach(f => {
          const ta = f.querySelector('textarea');
          const key = ta ? ta.dataset.field : null;
          if (ta && ta.value.trim() && labelMap[key]) {
            text += '\n\n[' + labelMap[key] + ']\n' + ta.value.trim();
          }
        });
        // Track the reset timer on the button so it can be cancelled if the
        // window/page is torn down before the 2-second reset fires.
        if (btn._copyResetTimer) {
          try { clearTimeout(btn._copyResetTimer); } catch {}
          self._copyTimers.delete(btn._copyResetTimer);
          btn._copyResetTimer = null;
        }
        navigator.clipboard.writeText(text).then(() => {
          btn.textContent = '已复制';
          const tid = setTimeout(() => {
            try { btn.textContent = '复制详情'; } catch {}
            self._copyTimers.delete(tid);
            btn._copyResetTimer = null;
          }, 2000);
          btn._copyResetTimer = tid;
          self._copyTimers.add(tid);
        }).catch(() => {});
      });
    });
  }

  _flushDirtyDetails() {
    if (!this.container) return;
    const textareas = this.container.querySelectorAll('.task-detail-card textarea');
    for (const ta of textareas) {
      if (!ta._dirty) continue;
      ta._dirty = false;
      const card = ta.closest('.task-detail-card');
      if (!card) continue;
      const id = card.dataset.id;
      const details = {};
      card.querySelectorAll('textarea').forEach(t => { details[t.dataset.field] = t.value; });
      const hasDetail = Object.values(details).some(v => v);
      window.api.updateTask(id, { details: JSON.stringify(details) }).catch(() => {});
      const item = this.container.querySelector(`.task-item[data-id="${id}"]`);
      if (item) {
        const btn = item.querySelector('[data-action="detail"]');
        if (btn) btn.innerHTML = '📋' + (hasDetail ? '<i class="dot"></i>' : '');
      }
    }
  }

  // Release all per-render timers the tasks module created (copy-reset).
  cancelPendingTimers() {
    if (this._copyTimers) {
      for (const tid of this._copyTimers) {
        try { clearTimeout(tid); } catch {}
      }
      this._copyTimers.clear();
    }
    if (this.container) {
      this.container.querySelectorAll('[data-action="copy-detail"]').forEach(btn => {
        if (btn._copyResetTimer) {
          try { clearTimeout(btn._copyResetTimer); } catch {}
          btn._copyResetTimer = null;
        }
      });
    }
  }

  // Global drag handlers (attached by renderer or here via document)
  bindGlobalDrag() {
    const self = this;
    if (this._globalBound) return;
    this._globalBound = true;

    this._docDragMove = (e) => {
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
    };
    document.addEventListener('mousemove', this._docDragMove);

    this._docDragUp = async () => {
      if (!self._dragId) return;
      const pctText = self._dragText ? self._dragText.textContent : '0%';
      const pct = parseInt(pctText) || 0;
      const id = self._dragId;
      // Clear drag refs BEFORE the await so a re-render or page-unload during
      // the await doesn't leave stale DOM nodes referenced.
      self._dragId = null;
      self._dragFill = null;
      self._dragText = null;
      try {
        await window.api.setProgress(id, pct);
        if (self.onDataChange) self.onDataChange();
        await self.load(self.currentDate, self.editable, self.emptyMsg);
      } catch {}
    };
    document.addEventListener('mouseup', this._docDragUp);
  }

  // Release document-level drag listeners; call before page unload so the
  // document can be GC'd and stale drags don't fire on a destroyed window.
  unbindGlobalDrag() {
    if (this._docDragMove) {
      try { document.removeEventListener('mousemove', this._docDragMove); } catch {}
      this._docDragMove = null;
    }
    if (this._docDragUp) {
      try { document.removeEventListener('mouseup', this._docDragUp); } catch {}
      this._docDragUp = null;
    }
    this._globalBound = false;
    this._dragId = null;
    this._dragFill = null;
    this._dragText = null;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TaskManager;
}
