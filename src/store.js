const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class Store {
  constructor() {
    this.dataPath = path.join(app.getPath('userData'), 'data.json');
    this.data = { tasks: [], summaries: [] };
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.dataPath)) {
        const raw = fs.readFileSync(this.dataPath, 'utf-8');
        this.data = JSON.parse(raw);
        if (!this.data.tasks) this.data.tasks = [];
        if (!this.data.summaries) this.data.summaries = [];
        if (!this.data.settings) this.data.settings = {};
      }
    } catch {
      this.data = { tasks: [], summaries: [], settings: {} };
    }
  }

  _save() {
    const dir = path.dirname(this.dataPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.dataPath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  _uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }

  // --- Tasks ---
  getTasksByDate(date) {
    return this.data.tasks.filter((t) => t.date === date);
  }

  getTasksInRange(startDate, endDate) {
    return this.data.tasks.filter((t) => t.date >= startDate && t.date <= endDate);
  }

  getAllTaskDates() {
    return [...new Set(this.data.tasks.map((t) => t.date))];
  }

  addTask(task) {
    const newTask = {
      id: this._uid(),
      date: task.date,
      title: task.title,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    this.data.tasks.push(newTask);
    this._save();
    return newTask;
  }

  toggleTask(id) {
    const task = this.data.tasks.find((t) => t.id === id);
    if (task) {
      task.completed = !task.completed;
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
    return this.data.summaries.sort(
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
      this._save();
      return true;
    }
    return false;
  }

  checkAndGenerateSummary() {
    const today = new Date();
    if (today.getDay() !== 1) return null; // Only generate on Monday

    const dayOfMonth = today.getDate();
    const weekStart = new Date(today);
    weekStart.setDate(dayOfMonth - 7);
    const weekEnd = new Date(today);
    weekEnd.setDate(dayOfMonth - 1);

    const startStr = weekStart.toISOString().slice(0, 10);
    const endStr = weekEnd.toISOString().slice(0, 10);

    // Check if summary already exists for this week
    const existing = this.data.summaries.find(
      (s) => s.weekStart === startStr && s.weekEnd === endStr
    );
    if (existing) return null;

    const tasks = this.getTasksInRange(startStr, endStr);
    const completed = tasks.filter((t) => t.completed).length;
    const total = tasks.length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    const completedTasks = tasks.filter((t) => t.completed).map((t) => t.title);
    const pendingTasks = tasks.filter((t) => !t.completed).map((t) => t.title);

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
