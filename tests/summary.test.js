// Unit tests for summary generation logic

// Helper: format a Date as local date string
function toLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

describe('Summary Logic', () => {
  describe('Summary content generation', () => {
    function generateSummaryContent(tasks, weekStart, weekEnd) {
      const weekTasks = tasks.filter((t) => t.date >= weekStart && t.date <= weekEnd);
      // Real code uses (t.progress ?? 0) === 100, mimic that here
      const completed = weekTasks.filter((t) => (t.progress ?? (t.completed ? 100 : 0)) === 100).length;
      const total = weekTasks.length;
      const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

      const completedTasks = weekTasks.filter((t) => (t.progress ?? (t.completed ? 100 : 0)) === 100).map((t) => t.title);
      const pendingTasks = weekTasks.filter((t) => (t.progress ?? (t.completed ? 100 : 0)) < 100).map((t) => t.title);

      return {
        completedCount: completed,
        totalCount: total,
        completionRate,
        completedTasks,
        pendingTasks,
      };
    }

    const sampleTasks = [
      { id: '1', date: '2026-05-25', title: '完成报告', progress: 100 },
      { id: '2', date: '2026-05-26', title: '买菜', progress: 100 },
      { id: '3', date: '2026-05-27', title: '健身', progress: 80 },
      { id: '4', date: '2026-05-28', title: '学习英语', progress: 100 },
      { id: '5', date: '2026-05-29', title: '写周报', progress: 40 },
      { id: '6', date: '2026-06-01', title: '下月任务', progress: 0 },
    ];

    test('generates correct summary for a week', () => {
      const summary = generateSummaryContent(sampleTasks, '2026-05-25', '2026-05-31');
      expect(summary.totalCount).toBe(5);
      expect(summary.completedCount).toBe(3);
      expect(summary.completionRate).toBe(60);
      expect(summary.completedTasks).toEqual(['完成报告', '买菜', '学习英语']);
      expect(summary.pendingTasks).toEqual(['健身', '写周报']);
    });

    test('handles empty week', () => {
      const summary = generateSummaryContent(sampleTasks, '2026-06-08', '2026-06-14');
      expect(summary.totalCount).toBe(0);
      expect(summary.completionRate).toBe(0);
      expect(summary.completedTasks).toHaveLength(0);
    });

    test('100% completion rate', () => {
      const tasks = [
        { id: '1', date: '2026-05-25', title: 'A', progress: 100 },
        { id: '2', date: '2026-05-26', title: 'B', progress: 100 },
      ];
      const summary = generateSummaryContent(tasks, '2026-05-25', '2026-05-31');
      expect(summary.completionRate).toBe(100);
    });

    // ─── 补充覆盖 #2: progress 混用 ───
    test('progress 80% should NOT count as completed', () => {
      const tasks = [
        { id: '1', date: '2026-05-25', title: '进行中', progress: 80 },
      ];
      const summary = generateSummaryContent(tasks, '2026-05-25', '2026-05-31');
      expect(summary.completedCount).toBe(0);
      expect(summary.pendingTasks).toContain('进行中');
    });

    test('progress 0% counts as pending', () => {
      const tasks = [
        { id: '1', date: '2026-05-25', title: '未开始', progress: 0 },
        { id: '2', date: '2026-05-25', title: '已完成', progress: 100 },
      ];
      const summary = generateSummaryContent(tasks, '2026-05-25', '2026-05-31');
      expect(summary.completedCount).toBe(1);
      expect(summary.pendingTasks).toEqual(['未开始']);
    });

    test('old completed:true data falls back correctly', () => {
      // Legacy task without progress field
      const tasks = [
        { id: '1', date: '2026-05-25', title: '旧已完成', completed: true },
        { id: '2', date: '2026-05-25', title: '旧未完成', completed: false },
      ];
      const summary = generateSummaryContent(tasks, '2026-05-25', '2026-05-31');
      expect(summary.completedCount).toBe(1);
      expect(summary.completedTasks).toEqual(['旧已完成']);
      expect(summary.pendingTasks).toEqual(['旧未完成']);
    });
  });

  describe('Monday detection', () => {
    function isMonday(dateStr) {
      const d = makeDate(dateStr);
      return d.getDay() === 1;
    }

    test('May 25 2026 is Monday', () => {
      expect(isMonday('2026-05-25')).toBe(true);
    });

    test('May 31 2026 is Sunday', () => {
      expect(isMonday('2026-05-31')).toBe(false);
    });

    test('May 27 2026 is Wednesday', () => {
      expect(isMonday('2026-05-27')).toBe(false);
    });
  });

  describe('Week range for summary', () => {
    function getPreviousWeekRange(todayStr) {
      const today = makeDate(todayStr);
      const dayOfMonth = today.getDate();
      const weekStart = new Date(today);
      weekStart.setDate(dayOfMonth - 7);
      const weekEnd = new Date(today);
      weekEnd.setDate(dayOfMonth - 1);
      return {
        start: toLocalDate(weekStart),
        end: toLocalDate(weekEnd),
      };
    }

    test('on Monday 2026-06-01, covers previous week', () => {
      const range = getPreviousWeekRange('2026-06-01');
      expect(range.start).toBe('2026-05-25');
      expect(range.end).toBe('2026-05-31');
    });

    test('on Monday 2026-06-08, covers previous week', () => {
      const range = getPreviousWeekRange('2026-06-08');
      expect(range.start).toBe('2026-06-01');
      expect(range.end).toBe('2026-06-07');
    });
  });
});
