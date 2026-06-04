const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class Store {
  constructor() {
    this.dataPath = path.join(app.getPath('userData'), 'data.json');
    this.data = { tasks: [], summaries: [] };
    this._load();
    this._cleanOrphanFiles();
  }

  _load() {
    try {
      if (fs.existsSync(this.dataPath)) {
        const raw = fs.readFileSync(this.dataPath, 'utf-8');
        this.data = JSON.parse(raw);
        if (!Array.isArray(this.data.tasks)) this.data.tasks = [];
        if (!Array.isArray(this.data.summaries)) this.data.summaries = [];
        if (!this.data.settings || typeof this.data.settings !== 'object') this.data.settings = {};
      }
    } catch (e) {
      // P0 fix: If data.json exists but is corrupted, back it up before
      // silently resetting. This prevents accidental data loss on first
      // launch after a crash mid-write (the previous version of this code
      // would discard the user's entire history without a trace).
      try {
        if (fs.existsSync(this.dataPath)) {
          const ts = new Date().toISOString().replace(/[:.]/g, '-');
          const backup = this.dataPath + '.corrupt.' + ts + '.bak';
          try { fs.copyFileSync(this.dataPath, backup); } catch {}
        }
      } catch {}
      this.data = { tasks: [], summaries: [], settings: {} };
    }
  }

  _cleanOrphanFiles() {
    try {
      const dir = path.dirname(this.dataPath);
      if (!fs.existsSync(dir)) return;
      const files = fs.readdirSync(dir);

      // Always remove orphaned .tmp.<PID> files from previous process runs
      for (const f of files) {
        if (f.startsWith('data.json.tmp.')) {
          try { fs.unlinkSync(path.join(dir, f)); } catch {}
        }
      }

      // Keep only the 5 most recent .corrupt.*.bak files for potential recovery
      const corruptFiles = files
        .filter(f => f.startsWith('data.json.corrupt.') && f.endsWith('.bak'))
        .map(f => {
          const fullPath = path.join(dir, f);
          try { return { path: fullPath, mtime: fs.statSync(fullPath).mtimeMs }; }
          catch { return { path: fullPath, mtime: 0 }; }
        })
        .sort((a, b) => b.mtime - a.mtime);

      for (let i = 5; i < corruptFiles.length; i++) {
        try { fs.unlinkSync(corruptFiles[i].path); } catch {}
      }
    } catch {
      // Silent — orphan cleanup is best-effort only
    }
  }

  _save() {
    // mkdirSync with recursive:true is a no-op if dir exists, so skip the
    // existsSync check to avoid TOCTOU races.
    const dir = path.dirname(this.dataPath);
    fs.mkdirSync(dir, { recursive: true });
    // P0 fix: write atomically via a tmp file + rename to avoid corrupting
    // data.json if the process is killed mid-write. fs.writeFileSync is not
    // atomic — a power loss or crash partway through can leave the file
    // truncated, and the next _load() would silently wipe all history.
    const tmp = this.dataPath + '.tmp.' + process.pid;
    const payload = JSON.stringify(this.data, null, 2);
    try {
      fs.writeFileSync(tmp, payload, 'utf-8');
      // rename is atomic on POSIX; on Windows it's atomic only within the
      // same filesystem (which it always is here since tmp lives next to
      // the target). Use renameSync to keep the API synchronous.
      fs.renameSync(tmp, this.dataPath);
    } catch (e) {
      // Best-effort: if the rename failed, clean up the tmp file so it
      // doesn't accumulate. Re-throw so the caller knows the save failed.
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
      throw e;
    }
  }

  _uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }

  // --- Tasks ---
  _priorityOrder(p) { return p === 'P0' ? 0 : p === 'P1' ? 1 : 2; }

  _sortTasks(tasks) {
    return tasks.sort((a, b) => {
      const p = this._priorityOrder(a.priority || 'P2') - this._priorityOrder(b.priority || 'P2');
      if (p !== 0) return p;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }

  getTasksByDate(date) {
    return this._sortTasks(this.data.tasks.filter((t) => t.date === date));
  }

  getTasksInRange(startDate, endDate) {
    return this._sortTasks(this.data.tasks.filter((t) => t.date >= startDate && t.date <= endDate));
  }

  getAllTaskDates() {
    return [...new Set(this.data.tasks.map((t) => t.date))];
  }

  addTask(task) {
    const newTask = {
      id: this._uid(),
      date: task.date,
      title: task.title,
      priority: task.priority || 'P2',
      progress: task.progress ?? 0,
      details: task.details || null,
      createdAt: new Date().toISOString(),
    };
    this.data.tasks.push(newTask);
    this._save();
    return newTask;
  }

  setProgress(id, progress) {
    const task = this.data.tasks.find((t) => t.id === id);
    if (task) {
      const val = Math.round(Number(progress) || 0);
      task.progress = Math.max(0, Math.min(100, val));
      this._save();
    }
    return task || null;
  }

  toggleTask(id) {
    const task = this.data.tasks.find((t) => t.id === id);
    if (task) {
      task.progress = (task.progress === 100) ? 0 : 100;
      this._save();
    }
    return task || null;
  }

  // Migrate unfinished tasks from yesterday to today (call after 8:00)
  // Optional `now` parameter allows callers (and tests) to inject a clock.
  migrateUnfinishedTasks(now) {
    const ref = now || new Date();
    if (ref.getHours() < 8) return 0; // Only after 8:00

    const yesterday = new Date(ref);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = this._toLocalStr(yesterday);
    const todayStr = this._toLocalStr(ref);

    const yestTasks = this.data.tasks.filter((t) => t.date === yesterdayStr && (t.progress ?? 0) < 100);
    const todayTitles = this.data.tasks.filter((t) => t.date === todayStr).map(t => t.title);

    let count = 0;
    yestTasks.forEach(t => {
      // Only migrate if not already there today (title match)
      if (!todayTitles.includes(t.title)) {
        this.data.tasks.push({
          id: this._uid(),
          date: todayStr,
          title: t.title,
          priority: t.priority || 'P2',
          progress: t.progress ?? 0,
          // P1 fix: preserve the task's details (completion/issues/notes etc.)
          // when migrating. Previously the migrated task lost everything the
          // user had written, forcing them to re-enter context every morning.
          details: t.details || null,
          createdAt: new Date().toISOString(),
        });
        count++;
      }
    });
    if (count > 0) this._save();
    return count;
  }

  updateTask(id, fields) {
    const task = this.data.tasks.find((t) => t.id === id);
    if (task) {
      if (fields.title !== undefined) task.title = fields.title;
      if (fields.priority !== undefined) task.priority = fields.priority;
      if (fields.details !== undefined) task.details = fields.details;
      this._save();
    }
    return task || null;
  }

  deleteTask(id) {
    const idx = this.data.tasks.findIndex((t) => t.id === id);
    if (idx !== -1) {
      this.data.tasks.splice(idx, 1);
      this._save();
      return true;
    }
    return false;
  }

  // --- Summaries ---
  getSummaries() {
    return [...this.data.summaries].sort(
      (a, b) => new Date(b.generatedAt) - new Date(a.generatedAt)
    );
  }

  getLatestSummary() {
    const sorted = this.getSummaries();
    return sorted.length > 0 ? sorted[0] : null;
  }

  addSummary(summary) {
    const newSummary = {
      id: this._uid(),
      weekStart: summary.weekStart,
      weekEnd: summary.weekEnd,
      content: summary.content,
      hidden: false,
      generatedAt: new Date().toISOString(),
    };
    this.data.summaries.push(newSummary);
    this._save();
    return newSummary;
  }

  hideSummary(id) {
    const s = this.data.summaries.find((s) => s.id === id);
    if (s) {
      s.hidden = true;
      this._save();
    }
    return s || null;
  }

  showSummary(id) {
    const s = this.data.summaries.find((s) => s.id === id);
    if (s) {
      s.hidden = false;
      this._save();
    }
    return s || null;
  }

  // --- Background ---
  getBackground() {
    return this.data.settings?.backgroundImage || null;
  }

  setBackground(dataUrl) {
    if (!this.data.settings) this.data.settings = {};
    this.data.settings.backgroundImage = dataUrl;
    this._save();
    return dataUrl;
  }

  clearBackground() {
    if (this.data.settings) {
      this.data.settings.backgroundImage = null;
      this.data.settings.backgroundOpacity = null;
      this._save();
      return true;
    }
    return false;
  }

  getOpacity() {
    return this.data.settings?.backgroundOpacity ?? 22;
  }

  setOpacity(value) {
    if (!this.data.settings) this.data.settings = {};
    this.data.settings.backgroundOpacity = value;
    this._save();
    return value;
  }

  // --- LLM Settings ---
  getLLMSettings() {
    return {
      apiUrl: this.data.settings?.apiUrl || '',
      apiKey: this.data.settings?.apiKey || '',
      dailyTemplate: this.data.settings?.dailyTemplate || '',
      weeklyTemplate: this.data.settings?.weeklyTemplate || '',
      dailyPrompt: this.data.settings?.dailyPrompt || '',
      weeklyPrompt: this.data.settings?.weeklyPrompt || '',
      analysisPrompt: this.data.settings?.analysisPrompt || '',
    };
  }

  setLLMSettings(fields) {
    if (!this.data.settings) this.data.settings = {};
    if (fields.apiUrl !== undefined) this.data.settings.apiUrl = fields.apiUrl;
    if (fields.apiKey !== undefined) this.data.settings.apiKey = fields.apiKey;
    if (fields.dailyTemplate !== undefined) this.data.settings.dailyTemplate = fields.dailyTemplate;
    if (fields.weeklyTemplate !== undefined) this.data.settings.weeklyTemplate = fields.weeklyTemplate;
    if (fields.dailyPrompt !== undefined) this.data.settings.dailyPrompt = fields.dailyPrompt;
    if (fields.weeklyPrompt !== undefined) this.data.settings.weeklyPrompt = fields.weeklyPrompt;
    if (fields.analysisPrompt !== undefined) this.data.settings.analysisPrompt = fields.analysisPrompt;
    this._save();
    return this.getLLMSettings();
  }

  _toLocalStr(date) {
    const y = String(date.getFullYear()).padStart(4, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  checkAndGenerateSummary() {
    const today = new Date();
    // Only generate on Friday after 16:00
    if (today.getDay() !== 5 || today.getHours() < 16) return null;

    // Current week: Monday to today (Friday)
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay() + 1); // This week's Monday
    const weekEnd = new Date(today);

    const startStr = this._toLocalStr(weekStart);
    const endStr = this._toLocalStr(weekEnd);

    // Check if summary already exists for this week
    const existing = this.data.summaries.find(
      (s) => s.weekStart === startStr && s.weekEnd === endStr
    );
    if (existing) return null;

    const tasks = this.getTasksInRange(startStr, endStr);
    const completed = tasks.filter((t) => (t.progress ?? 0) === 100).length;
    const total = tasks.length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    const completedTasks = tasks.filter((t) => (t.progress ?? 0) === 100).map((t) => t.title);
    const pendingTasks = tasks.filter((t) => (t.progress ?? 0) < 100).map((t) => t.title);

    const content = {
      completedCount: completed,
      totalCount: total,
      completionRate,
      completedTasks,
      pendingTasks,
    };

    return this.addSummary({
      weekStart: startStr,
      weekEnd: endStr,
      content: JSON.stringify(content),
    });
  }
}

module.exports = Store;
