// Unit tests for task logic (pure functions, no DOM/Electron needed)

// Test the data transformation logic that tasks.js would use
describe('Task Logic', () => {
  describe('Task filtering by date', () => {
    function getTasksByDate(tasks, date) {
      return tasks.filter((t) => t.date === date);
    }

    const sampleTasks = [
      { id: '1', date: '2026-05-31', title: '任务A', progress: 0 },
      { id: '2', date: '2026-05-31', title: '任务B', progress: 100 },
      { id: '3', date: '2026-06-01', title: '任务C', progress: 50 },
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

  describe('Progress-based statistics', () => {
    function getStats(tasks) {
      const completed = tasks.filter((t) => (t.progress ?? (t.completed ? 100 : 0)) === 100).length;
      const total = tasks.length;
      const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
      return { completed, total, rate };
    }

    test('calculates correct stats from progress', () => {
      const tasks = [
        { id: '1', progress: 100 },
        { id: '2', progress: 0 },
        { id: '3', progress: 100 },
        { id: '4', progress: 50 },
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

    test('rate is 100 when all have progress=100', () => {
      const tasks = [
        { id: '1', progress: 100 },
        { id: '2', progress: 100 },
      ];
      const stats = getStats(tasks);
      expect(stats.rate).toBe(100);
    });

    test('supports legacy completed field as fallback', () => {
      const tasks = [
        { id: '1', completed: true },
        { id: '2', completed: false },
      ];
      const stats = getStats(tasks);
      expect(stats.completed).toBe(1);
    });
  });

  describe('Task status classification', () => {
    function classifyDateStatus(tasks) {
      if (tasks.length === 0) return 'none';
      const allDone = tasks.every((t) => (t.progress ?? 0) === 100);
      return allDone ? 'all-done' : 'partial';
    }

    test('classifies all done as all-done', () => {
      const tasks = [
        { id: '1', progress: 100 },
        { id: '2', progress: 100 },
      ];
      expect(classifyDateStatus(tasks)).toBe('all-done');
    });

    test('classifies partial/in-progress as partial', () => {
      const tasks = [
        { id: '1', progress: 100 },
        { id: '2', progress: 60 },
      ];
      expect(classifyDateStatus(tasks)).toBe('partial');
    });

    test('classifies no tasks as none', () => {
      expect(classifyDateStatus([])).toBe('none');
    });
  });

  describe('Empty state message', () => {
    function getEmptyMessage(category) {
      if (category === 'past') return '那天还没有计划，从今天开始制定计划吧';
      if (category === 'future-far') return '暂时只支持制定一周内的计划';
      return '还没有计划，添加一个吧';
    }

    test('past date shows correct message', () => {
      expect(getEmptyMessage('past')).toContain('那天还没有计划');
      expect(getEmptyMessage('past')).toContain('从今天开始制定计划吧');
    });

    test('current week (B类) shows add hint', () => {
      expect(getEmptyMessage('current')).toContain('还没有计划');
      expect(getEmptyMessage('current')).toContain('添加一个吧');
    });

    test('future beyond week shows restriction', () => {
      expect(getEmptyMessage('future-far')).toContain('暂时只支持制定一周内的计划');
    });
  });

  describe('Date category classification', () => {
    function getDateCategory(dateStr, weekStart, weekEnd) {
      if (dateStr < weekStart) return 'past';
      if (dateStr > weekEnd) return 'future-far';
      return 'current';
    }

    const week = { start: '2026-05-25', end: '2026-05-31' };

    test('2026-05-24 is past', () => {
      expect(getDateCategory('2026-05-24', week.start, week.end)).toBe('past');
    });

    test('2026-05-27 is current', () => {
      expect(getDateCategory('2026-05-27', week.start, week.end)).toBe('current');
    });

    test('2026-06-01 is future-far', () => {
      expect(getDateCategory('2026-06-01', week.start, week.end)).toBe('future-far');
    });
  });

  describe('Week-based date check', () => {
    function getCurrentWeekRange(date) {
      const d = new Date(date);
      const day = d.getDay();
      const monday = new Date(d);
      monday.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      return { start: _fmt(monday), end: _fmt(sunday) };
    }

    function _fmt(d) {
      const y = String(d.getFullYear()).padStart(4, '0');
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    function isDateInCurrentWeek(dateStr, weekRef) {
      return dateStr >= weekRef.start && dateStr <= weekRef.end;
    }

    test('May 31 2026 (Sun) is within week of May 29 2026 (Fri)', () => {
      const week = getCurrentWeekRange('2026-05-29');
      expect(isDateInCurrentWeek('2026-05-31', week)).toBe(true);
    });

    test('May 24 2026 (Sun) is NOT in week of May 29 2026 (Fri)', () => {
      const week = getCurrentWeekRange('2026-05-29');
      expect(isDateInCurrentWeek('2026-05-24', week)).toBe(false);
    });

    test('May 25 2026 (Mon) IS in week of May 29 2026 (Fri)', () => {
      const week = getCurrentWeekRange('2026-05-29');
      expect(isDateInCurrentWeek('2026-05-25', week)).toBe(true);
    });

    test('week range for Friday is correct', () => {
      // '2026-05-29' is a Friday
      const week = getCurrentWeekRange('2026-05-29');
      expect(week.start).toBe('2026-05-25');
      expect(week.end).toBe('2026-05-31');
    });
  });

  describe('Task createdAt timestamp', () => {
    test('task should have createdAt property', () => {
      const task = {
        id: 'test1',
        date: '2026-05-31',
        title: '测试',
        completed: false,
        createdAt: '2026-05-31T10:00:00.000Z',
      };
      expect(task).toHaveProperty('createdAt');
      expect(new Date(task.createdAt).toISOString()).toBe(task.createdAt);
    });
  });

  describe('Task details (完成详情)', () => {
    function hasDetail(detailStr) {
      if (!detailStr) return false;
      try {
        const d = typeof detailStr === 'string' ? JSON.parse(detailStr) : detailStr;
        return !!(d.completion || d.deliverables || d.issues || d.followUp || d.notes);
      } catch { return false; }
    }

    function formatDetailForCopy(detailStr, title) {
      if (!detailStr) return title;
      const d = JSON.parse(detailStr);
      const fields = [
        { key: 'completion', label: '完成情况' },
        { key: 'deliverables', label: '产出交付' },
        { key: 'issues', label: '遇到的问题' },
        { key: 'followUp', label: '后续跟进' },
        { key: 'notes', label: '自由备注' },
      ];
      let text = title;
      fields.forEach(f => {
        if (d[f.key]) text += '\n\n[' + f.label + ']\n' + d[f.key];
      });
      return text;
    }

    test('empty details returns false', () => {
      expect(hasDetail(null)).toBe(false);
      expect(hasDetail('')).toBe(false);
      expect(hasDetail('{}')).toBe(false);
    });

    test('partial detail returns true', () => {
      expect(hasDetail(JSON.stringify({ completion: 'done' }))).toBe(true);
    });

    test('copy format includes title and filled fields, no emoji', () => {
      const detail = JSON.stringify({ completion: '完成了', deliverables: '文档.docx' });
      const text = formatDetailForCopy(detail, '写周报');
      expect(text).toContain('写周报');
      expect(text).toContain('[完成情况]');
      expect(text).toContain('完成了');
      expect(text).toContain('[产出交付]');
      expect(text).toContain('文档.docx');
      expect(text).not.toContain('📋');
      expect(text).not.toContain('📝');
    });

    test('copy format skips empty fields', () => {
      const detail = JSON.stringify({ completion: 'done' });
      const text = formatDetailForCopy(detail, '任务');
      expect(text).toContain('[完成情况]');
      expect(text).not.toContain('[产出交付]');
    });

    test('all five fields populated generates full report, no emoji', () => {
      const detail = JSON.stringify({
        completion: 'A', deliverables: 'B', issues: 'C', followUp: 'D', notes: 'E',
      });
      const text = formatDetailForCopy(detail, '任务X');
      expect(text).toContain('[完成情况]');
      expect(text).toContain('[自由备注]');
      expect(text).not.toMatch(/[\u{1F000}-\u{1FFFF}]/u);
      expect(text.split('\n').length).toBeGreaterThan(5);
    });
  });
});
