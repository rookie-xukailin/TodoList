// Unit tests for task logic (pure functions, no DOM/Electron needed)

// Test the data transformation logic that tasks.js would use
describe('Task Logic', () => {
  describe('Task filtering by date', () => {
    function getTasksByDate(tasks, date) {
      return tasks.filter((t) => t.date === date);
    }

    const sampleTasks = [
      { id: '1', date: '2026-05-31', title: '任务A', completed: false },
      { id: '2', date: '2026-05-31', title: '任务B', completed: true },
      { id: '3', date: '2026-06-01', title: '任务C', completed: false },
    ];

    test('filters tasks by exact date', () => {
      const result = getTasksByDate(sampleTasks, '2026-05-31');
      expect(result).toHaveLength(2);
    });

    test('returns empty array for no-match date', () => {
      const result = getTasksByDate(sampleTasks, '2026-12-25');
      expect(result).toHaveLength(0);
    });
  });

  describe('Completion statistics', () => {
    function getStats(tasks) {
      const completed = tasks.filter((t) => t.completed).length;
      const total = tasks.length;
      const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
      return { completed, total, rate };
    }

    test('calculates correct stats', () => {
      const tasks = [
        { id: '1', completed: true },
        { id: '2', completed: false },
        { id: '3', completed: true },
        { id: '4', completed: false },
      ];
      const stats = getStats(tasks);
      expect(stats.completed).toBe(2);
      expect(stats.total).toBe(4);
      expect(stats.rate).toBe(50);
    });

    test('rate is 0 for empty task list', () => {
      const stats = getStats([]);
      expect(stats.completed).toBe(0);
      expect(stats.total).toBe(0);
      expect(stats.rate).toBe(0);
    });

    test('rate is 100 when all completed', () => {
      const tasks = [
        { id: '1', completed: true },
        { id: '2', completed: true },
      ];
      const stats = getStats(tasks);
      expect(stats.rate).toBe(100);
    });
  });

  describe('Task status classification', () => {
    function classifyDateStatus(tasks) {
      if (tasks.length === 0) return 'none';
      const allDone = tasks.every((t) => t.completed);
      return allDone ? 'all-done' : 'partial';
    }

    test('classifies all completed as all-done', () => {
      const tasks = [
        { id: '1', completed: true },
        { id: '2', completed: true },
      ];
      expect(classifyDateStatus(tasks)).toBe('all-done');
    });

    test('classifies partial as partial', () => {
      const tasks = [
        { id: '1', completed: true },
        { id: '2', completed: false },
      ];
      expect(classifyDateStatus(tasks)).toBe('partial');
    });

    test('classifies no tasks as none', () => {
      expect(classifyDateStatus([])).toBe('none');
    });
  });
});
