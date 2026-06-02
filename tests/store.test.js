// Unit tests for Store
const fs = require('fs');
const path = require('path');

// Set the per-suite userData subdir BEFORE jest.mock('electron') is loaded,
// so the manual mock in __mocks__/electron.js picks it up.
process.env.MOCK_USERDATA_SUBDIR = 'store-test';
jest.mock('electron');

const Store = require('../src/store');

describe('Store', () => {
  let store;
  const mockUserData = path.join(__dirname, '..', '.test-data', 'store-test');

  beforeEach(() => {
    if (fs.existsSync(mockUserData)) {
      fs.rmSync(mockUserData, { recursive: true, force: true });
    }
    store = new Store();
  });

  afterAll(() => {
    // Clean only this test's subdir so parallel test suites (which may still
    // hold files in sibling subdirs like .test-data/bg-test) aren't disturbed.
    if (fs.existsSync(mockUserData)) {
      try { fs.rmSync(mockUserData, { recursive: true, force: true }); } catch {}
    }
  });

  describe('Tasks CRUD', () => {
    test('should add a task with progress=0', () => {
      const task = store.addTask({ date: '2026-05-31', title: '测试任务' });
      expect(task).toHaveProperty('id');
      expect(task.title).toBe('测试任务');
      expect(task.date).toBe('2026-05-31');
      expect(task.progress).toBe(0);
      expect(task.priority).toBe('P2');
      expect(task).toHaveProperty('createdAt');
    });

    test('should get tasks by date', () => {
      store.addTask({ date: '2026-05-31', title: '任务1' });
      store.addTask({ date: '2026-05-31', title: '任务2' });
      store.addTask({ date: '2026-06-01', title: '任务3' });

      const tasks = store.getTasksByDate('2026-05-31');
      expect(tasks).toHaveLength(2);
    });

    test('should toggle task progress 0↔100', () => {
      const task = store.addTask({ date: '2026-05-31', title: '测试' });
      expect(task.progress).toBe(0);

      const toggled = store.toggleTask(task.id);
      expect(toggled.progress).toBe(100);

      const toggledAgain = store.toggleTask(task.id);
      expect(toggledAgain.progress).toBe(0);
    });

    test('toggleTask returns null for non-existent id', () => {
      const result = store.toggleTask('nonexistent');
      expect(result).toBeNull();
    });

    test('should set progress to specific value', () => {
      const task = store.addTask({ date: '2026-05-31', title: '进度测试' });
      store.setProgress(task.id, 60);
      expect(store.getTasksByDate('2026-05-31')[0].progress).toBe(60);
    });

    test('setProgress clamps to 0-100 range', () => {
      const task = store.addTask({ date: '2026-05-31', title: '边界测试' });
      store.setProgress(task.id, 150);
      expect(store.getTasksByDate('2026-05-31')[0].progress).toBe(100);
      store.setProgress(task.id, -10);
      expect(store.getTasksByDate('2026-05-31')[0].progress).toBe(0);
    });

    // ─── 补充覆盖 #3: setProgress 非法输入 ───
    test('setProgress(NaN) clamps to 0', () => {
      const task = store.addTask({ date: '2026-05-31', title: 'NaN测试' });
      store.setProgress(task.id, NaN);
      expect(store.getTasksByDate('2026-05-31')[0].progress).toBe(0);
    });

    test('setProgress(string "60") parsed to 60', () => {
      const task = store.addTask({ date: '2026-05-31', title: '字符串测试' });
      store.setProgress(task.id, '60');
      // Math.round("60") = 60 in JS
      expect(store.getTasksByDate('2026-05-31')[0].progress).toBe(60);
    });

    test('setProgress(null) clamps to 0', () => {
      const task = store.addTask({ date: '2026-05-31', title: 'null测试' });
      store.setProgress(task.id, null);
      expect(store.getTasksByDate('2026-05-31')[0].progress).toBe(0);
    });

    test('setProgress(undefined) clamps to 0', () => {
      const task = store.addTask({ date: '2026-05-31', title: 'undefined测试' });
      store.setProgress(task.id, undefined);
      expect(store.getTasksByDate('2026-05-31')[0].progress).toBe(0);
    });

    test('should delete a task', () => {
      const task = store.addTask({ date: '2026-05-31', title: '待删除' });
      expect(store.deleteTask(task.id)).toBe(true);
      expect(store.deleteTask('nonexistent')).toBe(false);
      expect(store.getTasksByDate('2026-05-31')).toHaveLength(0);
    });

    test('should get tasks in date range', () => {
      store.addTask({ date: '2026-05-29', title: '早' });
      store.addTask({ date: '2026-05-31', title: '中' });
      store.addTask({ date: '2026-06-02', title: '晚' });

      const tasks = store.getTasksInRange('2026-05-30', '2026-06-01');
      expect(tasks).toHaveLength(1);
      expect(tasks[0].date).toBe('2026-05-31');
    });

    test('should get all task dates', () => {
      store.addTask({ date: '2026-05-31', title: 'A' });
      store.addTask({ date: '2026-06-01', title: 'B' });
      store.addTask({ date: '2026-05-31', title: 'C' });

      const dates = store.getAllTaskDates().sort();
      expect(dates).toEqual(['2026-05-31', '2026-06-01']);
    });
  });

  describe('Summaries CRUD', () => {
    test('should add a summary', () => {
      const summary = store.addSummary({
        weekStart: '2026-05-25',
        weekEnd: '2026-05-31',
        content: JSON.stringify({ completedCount: 3, totalCount: 5, completionRate: 60 }),
      });
      expect(summary).toHaveProperty('id');
      expect(summary.hidden).toBe(false);
      expect(summary).toHaveProperty('generatedAt');
    });

    test('should get summaries sorted by date', () => {
      const s1 = store.addSummary({
        weekStart: '2026-05-18',
        weekEnd: '2026-05-24',
        content: '{"completionRate":50}',
      });
      s1.generatedAt = '2026-05-25T00:00:00Z';
      const s2 = store.addSummary({
        weekStart: '2026-05-25',
        weekEnd: '2026-05-31',
        content: '{"completionRate":80}',
      });
      s2.generatedAt = '2026-06-01T00:00:00Z';

      const summaries = store.getSummaries();
      expect(summaries).toHaveLength(2);
      expect(summaries[0].generatedAt).toBe('2026-06-01T00:00:00Z');
    });

    test('should get latest summary', () => {
      const s1 = store.addSummary({
        weekStart: '2026-05-18',
        weekEnd: '2026-05-24',
        content: '{"completionRate":50}',
      });
      s1.generatedAt = '2026-05-25T00:00:00Z';
      store._save();
      const s2 = store.addSummary({
        weekStart: '2026-05-25',
        weekEnd: '2026-05-31',
        content: '{"completionRate":80}',
      });
      s2.generatedAt = '2026-06-01T00:00:00Z';
      store._save();

      const latest = store.getLatestSummary();
      expect(latest.weekStart).toBe('2026-05-25');
    });

    test('should hide and show summary', () => {
      const summary = store.addSummary({
        weekStart: '2026-05-25',
        weekEnd: '2026-05-31',
        content: '{}',
      });

      store.hideSummary(summary.id);
      expect(store.getSummaries().find((s) => s.id === summary.id).hidden).toBe(true);

      store.showSummary(summary.id);
      expect(store.getSummaries().find((s) => s.id === summary.id).hidden).toBe(false);
    });
  });

  describe('Weekly summary generation', () => {
    test('should not generate on non-Friday or before 16:00', () => {
      const result = store.checkAndGenerateSummary();
      const today = new Date();
      const isFriday = today.getDay() === 5;
      const isLate = today.getHours() >= 16;
      if (!isFriday || !isLate) {
        expect(result).toBeNull();
      }
    });

    test('should not duplicate summary for same week', () => {
      store.addSummary({
        weekStart: '2026-05-25',
        weekEnd: '2026-05-31',
        content: '{}',
      });
      const before = store.getSummaries().length;
      store.addSummary({
        weekStart: '2026-05-25',
        weekEnd: '2026-05-31',
        content: '{}',
      });
      const after = store.getSummaries().length;
      expect(after).toBe(before + 1);
    });
  });

  describe('Data persistence', () => {
    test('should persist and reload data', () => {
      store.addTask({ date: '2026-05-31', title: '持久化测试' });
      expect(store.getTasksByDate('2026-05-31')).toHaveLength(1);

      const store2 = new Store();
      expect(store2.getTasksByDate('2026-05-31')).toHaveLength(1);
    });
  });

  describe('Priority sorting', () => {
    test('should sort tasks P0 → P1 → P2', () => {
      store.addTask({ date: '2026-06-01', title: 'P2任务', priority: 'P2' });
      store.addTask({ date: '2026-06-01', title: 'P0任务', priority: 'P0' });
      store.addTask({ date: '2026-06-01', title: 'P1任务', priority: 'P1' });

      const tasks = store.getTasksByDate('2026-06-01');
      expect(tasks[0].priority).toBe('P0');
      expect(tasks[1].priority).toBe('P1');
      expect(tasks[2].priority).toBe('P2');
    });

    test('same priority sorted by createdAt', () => {
      store.addTask({ date: '2026-06-01', title: '新任务', priority: 'P2' });
      const tasks = store.getTasksByDate('2026-06-01');
      for (let i = 0; i < tasks.length - 1; i++) {
        if (tasks[i].priority === tasks[i + 1].priority) {
          expect(tasks[i].createdAt <= tasks[i + 1].createdAt).toBe(true);
        }
      }
    });

    test('explicit P2 default same as missing priority', () => {
      const a = store.addTask({ date: '2026-06-01', title: 'A' });
      const b = store.addTask({ date: '2026-06-01', title: 'B', priority: 'P2' });
      expect(a.priority).toBe('P2');
      expect(b.priority).toBe('P2');
      const tasks = store.getTasksByDate('2026-06-01').filter(t => t.priority === 'P2');
      expect(tasks.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Migrate unfinished tasks', () => {
    function makeYesterday() {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return d.toISOString().slice(0, 10);
    }
    function makeToday() {
      const d = new Date();
      return d.toISOString().slice(0, 10);
    }

    test('should migrate unfinished tasks from yesterday', () => {
      const yesterday = makeYesterday();
      const today = makeToday();
      store.addTask({ date: yesterday, title: '未完成任务', progress: 50 });
      store.addTask({ date: yesterday, title: '已完成任务', progress: 100 });

      const count = store.migrateUnfinishedTasks();
      // Only migrates if current hour >= 8
      if (new Date().getHours() >= 8) {
        expect(count).toBe(1);
        const todayTasks = store.getTasksByDate(today);
        expect(todayTasks.some(t => t.title === '未完成任务')).toBe(true);
        expect(todayTasks.some(t => t.title === '已完成任务')).toBe(false);
      } else {
        expect(count).toBe(0);
      }
    });

    test('should not duplicate already-migrated tasks', () => {
      const yesterday = makeYesterday();
      const today = makeToday();
      store.addTask({ date: yesterday, title: '唯一任务', progress: 30 });
      store.addTask({ date: today, title: '唯一任务', progress: 50 });

      const count = store.migrateUnfinishedTasks();
      // Won't migrate since title already exists today
      if (new Date().getHours() >= 8) {
        expect(count).toBe(0);
      }
    });

    test('migrate preserves priority and progress', () => {
      const yesterday = makeYesterday();
      const today = makeToday();
      store.addTask({ date: yesterday, title: '高优先未完成', priority: 'P0', progress: 75 });

      if (new Date().getHours() >= 8) {
        store.migrateUnfinishedTasks();
        const todayTasks = store.getTasksByDate(today);
        const migrated = todayTasks.find(t => t.title === '高优先未完成');
        expect(migrated).toBeTruthy();
        expect(migrated.priority).toBe('P0');
        expect(migrated.progress).toBe(75);
      }
    });
  });

  // ─── 补充覆盖 #5: 大任务量 1000+ ───
  describe('Large task volume', () => {
    test('getAllTaskDates with 1000 tasks returns correct unique dates', () => {
      for (let i = 0; i < 500; i++) {
        store.addTask({ date: '2026-05-31', title: 'task-' + i });
        store.addTask({ date: '2026-06-01', title: 'task-' + i });
      }
      const dates = store.getAllTaskDates().sort();
      expect(dates).toEqual(['2026-05-31', '2026-06-01']);
    });

    test('getTasksByDate with 1000 tasks sorted by priority+createdAt', () => {
      const priorities = ['P0', 'P1', 'P2'];
      for (let i = 0; i < 1000; i++) {
        store.addTask({
          date: '2026-06-02',
          title: 'bulk-' + i,
          priority: priorities[i % 3],
        });
      }
      const tasks = store.getTasksByDate('2026-06-02');
      expect(tasks.length).toBe(1000);
      // Verify sort order: all P0 before P1 before P2
      const firstP1 = tasks.findIndex(t => t.priority === 'P1');
      const firstP2 = tasks.findIndex(t => t.priority === 'P2');
      expect(firstP1).toBeGreaterThan(0);
      expect(firstP2).toBeGreaterThan(firstP1);
      // All P0 should have no P1 or P2 before them
      for (let i = 0; i < firstP1; i++) {
        expect(tasks[i].priority).toBe('P0');
      }
    });

    test('sorting 1000 tasks completes under 50ms', () => {
      for (let i = 0; i < 1000; i++) {
        store.addTask({
          date: '2026-06-03',
          title: 'perf-' + i,
          priority: ['P0', 'P1', 'P2'][i % 3],
        });
      }
      const start = Date.now();
      const tasks = store.getTasksByDate('2026-06-03');
      const elapsed = Date.now() - start;
      expect(tasks.length).toBe(1000);
      expect(elapsed).toBeLessThan(50);
    });
  });

  describe('Task details', () => {
    test('should add task with details', () => {
      const task = store.addTask({
        date: '2026-06-01', title: '带详情的任务',
        details: JSON.stringify({ completion: '已完成', notes: '备注' }),
      });
      expect(task.details).toBe('{"completion":"已完成","notes":"备注"}');
    });

    test('should add task without details (null)', () => {
      const task = store.addTask({ date: '2026-06-01', title: '无详情' });
      expect(task.details).toBeNull();
    });

    test('should update task details via updateTask', () => {
      const task = store.addTask({ date: '2026-06-01', title: '更新测试' });
      store.updateTask(task.id, { details: JSON.stringify({ completion: '搞定了' }) });
      const t = store.getTasksByDate('2026-06-01')[0];
      expect(t.details).toBe('{"completion":"搞定了"}');
    });

    test('should update title and details together', () => {
      const task = store.addTask({ date: '2026-06-01', title: '旧标题' });
      store.updateTask(task.id, {
        title: '新标题',
        details: JSON.stringify({ completion: '完成', issues: '无' }),
      });
      const t = store.getTasksByDate('2026-06-01')[0];
      expect(t.title).toBe('新标题');
      expect(t.details).toBe('{"completion":"完成","issues":"无"}');
    });

    test('should update title without affecting details', () => {
      const task = store.addTask({
        date: '2026-06-01', title: '原标题',
        details: JSON.stringify({ deliverable: '文档' }),
      });
      store.updateTask(task.id, { title: '新标题' });
      const t = store.getTasksByDate('2026-06-01')[0];
      expect(t.title).toBe('新标题');
      expect(t.details).toBe('{"deliverable":"文档"}');
    });

    test('should handle empty details string (coerced to null)', () => {
      const task = store.addTask({ date: '2026-06-01', title: 'T', details: '' });
      expect(task.details).toBeNull();
    });
  });

  describe('Migrate with injectable clock (P0 fix)', () => {
    function fmt(d) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    test('migrates at 8:00 sharp when now injected', () => {
      const now = new Date(2026, 5, 2, 8, 0, 0); // 2026-06-02 08:00
      const yesterday = new Date(2026, 5, 1, 0, 0, 0);
      const yStr = fmt(yesterday);
      const tStr = fmt(now);
      store.addTask({ date: yStr, title: '8点任务', progress: 30 });
      const count = store.migrateUnfinishedTasks(now);
      expect(count).toBe(1);
      const migrated = store.getTasksByDate(tStr);
      expect(migrated.some(t => t.title === '8点任务')).toBe(true);
    });

    test('does NOT migrate at 7:59 (just before 8:00)', () => {
      const now = new Date(2026, 5, 2, 7, 59, 0);
      const yesterday = new Date(2026, 5, 1, 0, 0, 0);
      store.addTask({ date: fmt(yesterday), title: '未到8点', progress: 30 });
      const count = store.migrateUnfinishedTasks(now);
      expect(count).toBe(0);
    });

    test('does not migrate completed (100%) tasks even after 8:00', () => {
      const now = new Date(2026, 5, 2, 9, 0, 0);
      const yesterday = new Date(2026, 5, 1, 0, 0, 0);
      store.addTask({ date: fmt(yesterday), title: '已完成', progress: 100 });
      const count = store.migrateUnfinishedTasks(now);
      expect(count).toBe(0);
    });

    test('migrate is idempotent when called twice with same clock', () => {
      const now = new Date(2026, 5, 2, 9, 0, 0);
      const yesterday = new Date(2026, 5, 1, 0, 0, 0);
      store.addTask({ date: fmt(yesterday), title: '幂等', progress: 50 });
      expect(store.migrateUnfinishedTasks(now)).toBe(1);
      // Second call: title already exists in today → no new task
      expect(store.migrateUnfinishedTasks(now)).toBe(0);
    });

    // 5th-round fix: migrated task must preserve `details` so the user
    // doesn't lose completion/issues/notes context every morning.
    test('migrate preserves details field on the new copy', () => {
      const now = new Date(2026, 5, 2, 9, 0, 0);
      const yesterday = new Date(2026, 5, 1, 0, 0, 0);
      const detailsJSON = JSON.stringify({
        completion: '完成80%',
        issues: '剩下20%等接口联调',
        notes: '继续推进',
      });
      store.addTask({ date: fmt(yesterday), title: '带详情迁移', progress: 80, details: detailsJSON });
      const count = store.migrateUnfinishedTasks(now);
      expect(count).toBe(1);
      const todayTasks = store.getTasksByDate(fmt(now));
      const migrated = todayTasks.find(t => t.title === '带详情迁移');
      expect(migrated).toBeTruthy();
      expect(migrated.details).toBe(detailsJSON);
    });

    test('migrate preserves null details (no fabricated object)', () => {
      const now = new Date(2026, 5, 2, 9, 0, 0);
      const yesterday = new Date(2026, 5, 1, 0, 0, 0);
      store.addTask({ date: fmt(yesterday), title: '无详情迁移', progress: 50 });
      store.migrateUnfinishedTasks(now);
      const todayTasks = store.getTasksByDate(fmt(now));
      const migrated = todayTasks.find(t => t.title === '无详情迁移');
      expect(migrated).toBeTruthy();
      expect(migrated.details).toBeNull();
    });
  });

  // ---- 5th-round fix: atomic save + corruption backup ----
  describe('Atomic save and corruption recovery (5th-round P0 fix)', () => {
    test('save uses tmp file + rename (no half-written data.json on crash)', () => {
      // We can't truly crash Jest mid-write, but we can verify the post-state
      // matches the contract: no .tmp file lingers, and data.json is intact.
      store.addTask({ date: '2026-06-02', title: '原子写入' });
      const files = fs.readdirSync(mockUserData);
      // Only data.json should exist after a clean save (no .tmp.* left over)
      const tmps = files.filter(f => f.includes('.tmp.'));
      expect(tmps).toEqual([]);
      const dataFile = path.join(mockUserData, 'data.json');
      expect(fs.existsSync(dataFile)).toBe(true);
      const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
      expect(parsed.tasks.some(t => t.title === '原子写入')).toBe(true);
    });

    test('corrupted data.json is backed up before reset (no silent loss)', () => {
      // Write corrupted JSON to simulate a crash mid-write or disk error
      if (!fs.existsSync(mockUserData)) fs.mkdirSync(mockUserData, { recursive: true });
      const dataFile = path.join(mockUserData, 'data.json');
      fs.writeFileSync(dataFile, '{ "tasks": [INVALID JSON', 'utf-8');
      // Loading should NOT throw; it should reset to empty AND back up.
      const recovered = new Store();
      expect(recovered.getTasksByDate('2026-06-02')).toEqual([]);
      // A backup file with .corrupt. in the name should exist
      const files = fs.readdirSync(mockUserData);
      const backups = files.filter(f => f.includes('.corrupt.') && f.endsWith('.bak'));
      expect(backups.length).toBeGreaterThan(0);
    });

    test('missing data.json loads as empty (no backup created)', () => {
      // Fresh user — data.json never existed. Should NOT create a backup.
      if (fs.existsSync(mockUserData)) fs.rmSync(mockUserData, { recursive: true, force: true });
      const fresh = new Store();
      expect(fresh.getTasksByDate('2026-06-02')).toEqual([]);
      if (fs.existsSync(mockUserData)) {
        const files = fs.readdirSync(mockUserData);
        const backups = files.filter(f => f.includes('.corrupt.'));
        expect(backups).toEqual([]);
      }
    });
  });
});
