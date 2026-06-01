// LLM integration tests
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
});
