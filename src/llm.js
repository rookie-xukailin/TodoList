// LLM client module (runs in main process, uses Node.js http/https)
const https = require('https');
const http = require('http');
const { URL } = require('url');

function request(method, urlStr, headers, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search,
      method, headers, timeout: timeoutMs,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c.toString(); });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    if (body) req.end(body);
    else req.end();
  });
}

async function chat(apiUrl, apiKey, systemPrompt, userContent, opts = {}) {
  const base = apiUrl.replace(/\/+$/, '');
  const isAnthropic = base.includes('/anthropic') || base.includes('/v1/messages');

  if (isAnthropic) {
    return chatAnthropic(base, apiKey, systemPrompt, userContent, opts);
  }
  return chatOpenAI(base, apiKey, systemPrompt, userContent, opts);
}

async function chatOpenAI(base, apiKey, systemPrompt, userContent, opts) {
  const r = await request('POST', base + '/chat/completions', {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
  }, JSON.stringify({
    model: opts.model || 'gpt-4o-mini',
    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.maxTokens || 4096,
  }), 30000);

  if (r.body.error) throw new Error(r.body.error.message || 'API error');
  return (r.body.choices?.[0]?.message?.content || '').trim();
}

async function chatAnthropic(base, apiKey, systemPrompt, userContent, opts) {
  const r = await request('POST', base + '/messages', {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
  }, JSON.stringify({
    model: opts.model || 'deepseek-chat',
    max_tokens: opts.maxTokens || 4096,
    system: systemPrompt,
    messages: [{ role: 'user', content: userContent }],
    temperature: opts.temperature ?? 0.3,
  }), 60000);

  if (r.body.error) throw new Error(r.body.error.message || 'API error');
  return (r.body.content?.[0]?.text || '').trim();
}

async function testConnection(apiUrl, apiKey, isAnthropic = false) {
  const base = apiUrl.replace(/\/+$/, '');

  if (isAnthropic) {
    try {
      const text = await chatAnthropic(base, apiKey, 'Reply exactly: OK', 'ping', { maxTokens: 10, temperature: 0 });
      return { ok: true, text };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  // OpenAI: try /models
  try {
    const r = await request('GET', base + '/models', {
      'Authorization': `Bearer ${apiKey}`,
    }, null, 15000);
    if (r.body.error) return { ok: false, error: r.body.error.message };
    return { ok: true, modelCount: r.body.data?.length || 0 };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = { chat, testConnection };
