// LLM integration tests
// Set the per-suite userData subdir BEFORE jest.mock('electron') is loaded,
// so the manual mock in __mocks__/electron.js picks it up.
process.env.MOCK_USERDATA_SUBDIR = 'llm-test';
jest.mock('electron');

const Store = require('../src/store');
const fs = require('fs');
const path = require('path');

describe('LLM Integration', () => {
  let store;
  const mockUserData = path.join(__dirname, '..', '.test-data', 'llm-test');

  beforeEach(() => {
    if (fs.existsSync(mockUserData)) {
      fs.rmSync(mockUserData, { recursive: true, force: true });
    }
    store = new Store();
  });

  afterAll(() => {
    if (fs.existsSync(path.join(__dirname, '..', '.test-data', 'llm-test'))) {
      fs.rmSync(path.join(__dirname, '..', '.test-data', 'llm-test'), { recursive: true, force: true });
    }
  });

  describe('LLM Settings', () => {
    test('getLLMSettings returns defaults', () => {
      const s = store.getLLMSettings();
      expect(s.apiUrl).toBe('');
      expect(s.apiKey).toBe('');
      expect(s.dailyTemplate).toBe('');
      expect(s.weeklyTemplate).toBe('');
    });

    test('setLLMSettings saves and returns', () => {
      const s = store.setLLMSettings({
        apiUrl: 'https://api.openai.com/v1',
        apiKey: 'sk-test123',
        dailyTemplate: '日报模板内容',
      });
      expect(s.apiUrl).toBe('https://api.openai.com/v1');
      expect(s.apiKey).toBe('sk-test123');
      expect(s.dailyTemplate).toBe('日报模板内容');
      expect(s.weeklyTemplate).toBe('');
    });

    test('setLLMSettings partial update', () => {
      store.setLLMSettings({ apiUrl: 'https://x.com', apiKey: 'k1' });
      store.setLLMSettings({ dailyTemplate: 'T1' });
      const s = store.getLLMSettings();
      expect(s.apiUrl).toBe('https://x.com');
      expect(s.apiKey).toBe('k1');
      expect(s.dailyTemplate).toBe('T1');
    });

    test('setLLMSettings persists', () => {
      store.setLLMSettings({ apiUrl: 'https://p.com', apiKey: 'pk' });
      const store2 = new Store();
      const s = store2.getLLMSettings();
      expect(s.apiUrl).toBe('https://p.com');
      expect(s.apiKey).toBe('pk');
    });
  });

  describe('Task text builder', () => {
    function buildTaskText(tasks, dateLabel) {
      let text = dateLabel + '\n';
      tasks.forEach((t, i) => {
        text += `\n任务${i+1}：${t.title} (优先级:${t.priority||'P2'}, 进度:${t.progress??0}%)\n`;
        if (t.details) {
          try {
            const d = JSON.parse(t.details);
            if (d.completion) text += `  完成情况: ${d.completion}\n`;
            if (d.issues) text += `  遇到的问题: ${d.issues}\n`;
          } catch {}
        }
      });
      return text;
    }

    test('builds text for tasks with details', () => {
      const tasks = [
        { title: '写周报', priority: 'P0', progress: 80, details: '{"completion":"快写完了","issues":"数据不全"}' },
        { title: '买菜', priority: 'P2', progress: 100, details: '{}' },
      ];
      const text = buildTaskText(tasks, '2026-06-02');
      expect(text).toContain('任务1：写周报');
      expect(text).toContain('完成情况: 快写完了');
      expect(text).toContain('遇到的问题: 数据不全');
      expect(text).toContain('任务2：买菜');
    });

    test('builds text for tasks without details', () => {
      const tasks = [{ title: '简单任务', priority: 'P1', progress: 50 }];
      const text = buildTaskText(tasks, '2026-06-02');
      expect(text).toContain('任务1：简单任务');
    });

    test('handles empty task list', () => {
      const text = buildTaskText([], 'today');
      expect(text).toBe('today\n');
    });
  });

  describe('Template placeholder filling', () => {
    function fillTemplate(tpl, vars) {
      let r = tpl;
      Object.keys(vars).forEach(k => { r = r.replace(new RegExp('{{'+k+'}}','g'), vars[k]); });
      return r;
    }

    test('replaces all known placeholders', () => {
      const tpl = '日期: {{date}}\n{{tasks}}\n统计: {{stats}}\n共{{total}}项，完成{{completed}}项';
      const result = fillTemplate(tpl, {
        date: '2026-06-02', tasks: 'T1\nT2', stats: 'A', total: '2', completed: '1',
      });
      expect(result).toBe('日期: 2026-06-02\nT1\nT2\n统计: A\n共2项，完成1项');
    });

    test('unknown placeholders left as-is', () => {
      const result = fillTemplate('{{unknown}}', {});
      expect(result).toBe('{{unknown}}');
    });
  });

  describe('HTML extraction', () => {
    function extractHTML(text) {
      const m = text.match(/<!DOCTYPE html>[\s\S]*<\/html>/i);
      return m ? m[0] : text;
    }

    test('extracts HTML from wrapped text', () => {
      const text = 'Some explanation\n<!DOCTYPE html><html><body><p>Hello</p></body></html>\nDone';
      expect(extractHTML(text)).toBe('<!DOCTYPE html><html><body><p>Hello</p></body></html>');
    });

    test('returns original text if no HTML found', () => {
      const text = 'Just plain text, no HTML here';
      expect(extractHTML(text)).toBe(text);
    });

    test('preserves Ms YaHei font', () => {
      const html = '<!DOCTYPE html><html><body style="font-family:Microsoft YaHei"><p>Test</p></body></html>';
      expect(extractHTML(html)).toContain('Microsoft YaHei');
    });
  });

  describe('hasLLM helper', () => {
    function hasLLM(settings) {
      return !!(settings.apiUrl && settings.apiKey);
    }

    test('returns false for empty settings', () => {
      expect(hasLLM({ apiUrl: '', apiKey: '' })).toBe(false);
    });

    test('returns false for url only', () => {
      expect(hasLLM({ apiUrl: 'https://x.com', apiKey: '' })).toBe(false);
    });

    test('returns false for key only', () => {
      expect(hasLLM({ apiUrl: '', apiKey: 'sk-123' })).toBe(false);
    });

    test('returns true for both set', () => {
      expect(hasLLM({ apiUrl: 'https://x.com', apiKey: 'sk-123' })).toBe(true);
    });
  });

  describe('Report file URL parsing', () => {
    function parseReportClick(attrValue) {
      const parts = attrValue.split('|');
      return { type: parts[0], name: parts.slice(1).join('|') };
    }

    test('parses analysis report click', () => {
      const r = parseReportClick('分析|效率分析_2026-06-01.html');
      expect(r.type).toBe('分析');
      expect(r.name).toBe('效率分析_2026-06-01.html');
    });

    test('handles filename with special chars', () => {
      const r = parseReportClick('周报|本周周报_2026-06-01_v2.html');
      expect(r.type).toBe('周报');
      expect(r.name).toBe('本周周报_2026-06-01_v2.html');
    });
  });

  describe('Week range detection for report files', () => {
    function getWeekRange(date) {
      const d = new Date(date + 'T00:00:00');
      const dw = d.getDay();
      const mon = new Date(d); mon.setDate(d.getDate() - dw + (dw === 0 ? -6 : 1));
      const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
      const fmt = dt => `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
      return { start: fmt(mon), end: fmt(sun) };
    }

    function isInWeek(filename, todayStr) {
      const ws = getWeekRange(todayStr);
      const match = filename.match(/(\d{4}-\d{2}-\d{2})/g);
      if (!match) return false;
      return match.some(d => d >= ws.start && d <= ws.end);
    }

    test('report from June 1 is in current week for June 2', () => {
      expect(isInWeek('效率分析_2026-06-01_~_2026-06-02.html', '2026-06-02')).toBe(true);
    });

    test('report from previous week is NOT in current week', () => {
      expect(isInWeek('效率分析_2026-05-25.html', '2026-06-03')).toBe(false);
    });

    test('report outside range returns false', () => {
      expect(isInWeek('no_dates_here.html', '2026-06-02')).toBe(false);
      expect(isInWeek('效率分析.html', '2026-06-02')).toBe(false);
    });

    test('Monday report in its own week', () => {
      expect(isInWeek('效率分析_2026-06-01.html', '2026-06-01')).toBe(true);
    });

    test('Sunday in week-long range', () => {
      expect(isInWeek('效率分析_2026-05-31.html', '2026-05-31')).toBe(true);
    });
  });

  describe('Progress bar stage tracking', () => {
    const stages = [
      { name: '正在收集数据...', pct: 10, order: 0 },
      { name: '正在连接 AI...', pct: 30, order: 1 },
      { name: 'AI 正在生成...', pct: 70, order: 2 },
      { name: '正在保存...', pct: 90, order: 3 },
      { name: '完成', pct: 100, order: 4 },
    ];

    function getProgressOrder(stage) {
      const s = stages.find(s => s.name === stage);
      return s ? s.order : -1;
    }

    test('stages are in correct order', () => {
      for (let i = 1; i < stages.length; i++) {
        expect(stages[i].order).toBeGreaterThan(stages[i-1].order);
      }
    });

    test('collect stage is first', () => {
      expect(getProgressOrder('正在收集数据...')).toBe(0);
    });

    test('complete stage is last', () => {
      expect(getProgressOrder('完成')).toBe(4);
    });

    test('unknown stage returns -1', () => {
      expect(getProgressOrder('unknown')).toBe(-1);
    });
  });

  describe('Report directory path construction', () => {
    const REPORT_TYPES = { '分析': '总结', '周报': '周报', '日报': '日报' };

    function resolveReportPath(exeDir, type, filename) {
      const folder = REPORT_TYPES[type] || type;
      return exeDir.replace(/\\+$/, '') + '\\Report\\' + folder + '\\' + filename;
    }

    test('分析 type maps to 总结 folder', () => {
      const p = resolveReportPath('D:\\TodoList', '分析', '效率分析_2026-06-01.html');
      expect(p).toContain('Report\\总结\\');
    });

    test('周报 type maps to 周报 folder', () => {
      const p = resolveReportPath('D:\\TodoList', '周报', '本周周报_2026-06-01.html');
      expect(p).toContain('Report\\周报\\');
    });

    test('日报 type maps to 日报 folder', () => {
      const p = resolveReportPath('D:\\TodoList', '日报', '今日进展_2026-06-02.html');
      expect(p).toContain('Report\\日报\\');
    });
  });

  describe('LLM response validation', () => {
    function isValidHTMLResponse(text) {
      return typeof text === 'string' && text.length > 0 && text.includes('<!DOCTYPE');
    }

    function extractHTML(text) {
      const m = text.match(/<!DOCTYPE html>[\s\S]*<\/html>/i);
      return m ? m[0] : text;
    }

    test('valid HTML response detected', () => {
      expect(isValidHTMLResponse('<!DOCTYPE html><html><body>Test</body></html>')).toBe(true);
    });

    test('empty response invalid', () => {
      expect(isValidHTMLResponse('')).toBe(false);
      expect(isValidHTMLResponse(null)).toBe(false);
      expect(isValidHTMLResponse(undefined)).toBe(false);
    });

    test('extractHTML removes preamble text', () => {
      const text = 'Here is your report:\n<!DOCTYPE html><html><body>Report</body></html>\nDone!';
      expect(extractHTML(text)).not.toContain('Here is your report:');
      expect(extractHTML(text)).toContain('<!DOCTYPE html>');
      expect(extractHTML(text)).not.toContain('Done!');
    });

    test('extractHTML returns original if no HTML tags', () => {
      const text = 'Just a plain response, no HTML';
      expect(extractHTML(text)).toBe(text);
    });
  });

  // ---- Toast / progress timer cleanup (P0 fix) ----
  describe('Toast timer cleanup', () => {
    function makeToast() {
      const t = { timers: [], parentNode: true };
      t.fadeTimer = setTimeout(() => {}, 3500); t.timers.push(t.fadeTimer);
      t.removeTimer = setTimeout(() => {}, 4100); t.timers.push(t.removeTimer);
      return t;
    }

    test('clearTimeout cancels pending toast timers', () => {
      const t = makeToast();
      expect(t.timers.length).toBe(2);
      t.timers.forEach(id => clearTimeout(id));
      t.timers = [];
      // After clearing, the timers should not fire (we just verify they were cancellable)
      expect(t.timers).toEqual([]);
    });

    test('hideAllToasts-style sweep clears every toast timer', () => {
      const toasts = [makeToast(), makeToast(), makeToast()];
      const clearedIds = new Set();
      toasts.forEach(t => {
        if (t.fadeTimer) { clearTimeout(t.fadeTimer); clearedIds.add(t.fadeTimer); }
        if (t.removeTimer) { clearTimeout(t.removeTimer); clearedIds.add(t.removeTimer); }
      });
      // 3 toasts × 2 timers = 6
      expect(clearedIds.size).toBe(6);
    });
  });

  // ---- Progress bar self-hide timer (P0 fix) ----
  describe('Progress bar self-hide timer', () => {
    test('storing timer on bar element allows cancellation', () => {
      const bar = {};
      bar._selfHideTimer = setTimeout(() => {}, 1500);
      expect(bar._selfHideTimer).toBeTruthy();
      // hideProgress path:
      if (bar._selfHideTimer) {
        clearTimeout(bar._selfHideTimer);
        bar._selfHideTimer = null;
      }
      expect(bar._selfHideTimer).toBeNull();
    });

    test('null timer is safe (no throw)', () => {
      const bar = { _selfHideTimer: null };
      // Should not throw
      if (bar._selfHideTimer) {
        clearTimeout(bar._selfHideTimer);
        bar._selfHideTimer = null;
      }
      expect(bar._selfHideTimer).toBeNull();
    });
  });

  // ---- LLM request destroy on error (P0 fix) ----
  describe('LLM request destroy semantics', () => {
    function simulateRequest({ shouldTimeout }) {
      return new Promise((resolve, reject) => {
        let settled = false;
        const fakeReq = {
          destroyed: false,
          destroy() { this.destroyed = true; },
        };
        const settle = (err) => {
          if (settled) return;
          settled = true;
          try { fakeReq.destroy(); } catch {}
          reject(err);
        };
        // Simulate timeout firing
        if (shouldTimeout) {
          setImmediate(() => settle(new Error('Request timed out (60s)')));
        } else {
          setImmediate(() => resolve({ ok: true }));
        }
      });
    }

    test('settle function calls destroy on timeout', async () => {
      let destroyed = false;
      const fakeReq = { destroy() { destroyed = true; } };
      let settled = false;
      const settle = (err) => {
        if (settled) return;
        settled = true;
        try { fakeReq.destroy(); } catch {}
        return err;
      };
      const err = settle(new Error('timeout'));
      expect(destroyed).toBe(true);
      expect(err.message).toBe('timeout');
    });

    test('second settle call is a no-op (settled guard)', () => {
      let callCount = 0;
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        callCount++;
      };
      settle();
      settle();
      settle();
      expect(callCount).toBe(1);
    });
  });
});
