// LLM client module
const https = require('https');
const http = require('http');
const { URL } = require('url');

function request(method, urlStr, headers, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(urlStr); }
    catch (e) { return reject(new Error('Invalid URL: ' + urlStr)); }

    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request({
      hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search, method, headers, timeout: timeoutMs,
    }, (res) => {
      let data = '';
      res.on('data', c => { data += c.toString(); });
      res.on('end', () => {
        // Always release the socket so the agent can reuse it
        res.resume();
        if (res.statusCode >= 400) {
          return reject(new Error('HTTP ' + res.statusCode + ' ' + (res.statusMessage || '')));
        }
        try { resolve(JSON.parse(data)); }
        catch { reject(new Error('Non-JSON response from server (status ' + res.statusCode + ')')); }
      });
      res.on('error', (err) => { try { res.destroy(); } catch {} ; reject(err); });
    });
    let settled = false;
    const settle = (err) => { if (settled) return; settled = true; try { req.destroy(); } catch {} ; reject(err); };
    req.on('error', (err) => settle(err));
    req.on('timeout', () => settle(new Error('Request timed out (' + (timeoutMs/1000) + 's)')));
    if (body) req.end(body); else req.end();
  });
}

async function chat(apiUrl, apiKey, systemPrompt, userContent, opts) {
  const base = apiUrl.replace(/\/+$/, '');
  const isAnthropic = base.includes('/anthropic');
  if (isAnthropic) return chatAnthropic(base, apiKey, systemPrompt, userContent, opts);
  return chatOpenAI(base, apiKey, systemPrompt, userContent, opts);
}

async function chatOpenAI(base, apiKey, systemPrompt, userContent, opts) {
  const r = await request('POST', base + '/chat/completions', {
    'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey,
  }, JSON.stringify({
    model: opts.model || 'gpt-4o-mini',
    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
    temperature: opts.temperature ?? 0.3, max_tokens: opts.maxTokens || 4096,
  }), 60000);
  if (r.error) throw new Error(r.error.message || 'API error');
  return (r.choices?.[0]?.message?.content || '').trim();
}

async function chatAnthropic(base, apiKey, systemPrompt, userContent, opts) {
  const r = await request('POST', base + '/messages', {
    'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey,
  }, JSON.stringify({
    model: opts.model || 'deepseek-chat', max_tokens: opts.maxTokens || 4096,
    system: systemPrompt, messages: [{ role: 'user', content: userContent }],
    temperature: opts.temperature ?? 0.3,
  }), 60000);
  if (r.error) throw new Error(r.error.message || 'API error');
  const text = r.content?.[0]?.text || '';
  if (!text) throw new Error('Empty response from LLM');
  return text.trim();
}

async function testConnection(apiUrl, apiKey, isAnthropic) {
  const base = apiUrl.replace(/\/+$/, '');
  try {
    if (isAnthropic) {
      // Send minimal ping
      const r = await request('POST', base + '/messages', {
        'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey,
      }, JSON.stringify({
        model: 'deepseek-chat', max_tokens: 5, system: 'Reply OK', messages: [{ role: 'user', content: 'hi' }],
        temperature: 0,
      }), 15000);
      if (r.error) return { ok: false, error: r.error.message };
      return { ok: true };
    }
    // OpenAI path
    const r = await request('GET', base + '/models', { 'Authorization': 'Bearer ' + apiKey }, null, 15000);
    if (r.error) return { ok: false, error: r.error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = { chat, testConnection };
