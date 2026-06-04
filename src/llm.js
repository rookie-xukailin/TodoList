// LLM client module
const https = require('https');
const http = require('http');
const { URL } = require('url');

// Cap the response body we buffer in memory. LLMs can return several MB of
// generated HTML/text, and a misbehaving server (or man-in-the-middle) could
// stream a far larger response. 25 MB is well above any realistic LLM HTML
// report and well below what would exhaust renderer memory.
const MAX_RESPONSE_BYTES = 25 * 1024 * 1024;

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
      const chunks = [];
      let received = 0;
      res.on('data', (c) => {
        if (settled) return; // response cancelled, drop late data
        received += c.length;
        if (received > MAX_RESPONSE_BYTES) {
          // Reject early; settle guard prevents double-settle.
          if (typeof req.destroy === 'function') try { req.destroy(); } catch {}
          try { res.destroy(); } catch {}
          settledReject(new Error('Response too large (>25MB)'));
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => {
        // Always release the socket so the agent can reuse it
        try { res.resume(); } catch {}
        if (settled) return;
        if (res.statusCode >= 400) {
          return settledReject(new Error('HTTP ' + res.statusCode + ' ' + (res.statusMessage || '')));
        }
        try { settledResolve(Buffer.concat(chunks).toString('utf-8')); }
        catch (e) { settledReject(new Error('Decode failed: ' + e.message)); }
      });
      res.on('error', (err) => { try { res.destroy(); } catch {} ; try { req.destroy(); } catch {} ; settledReject(err); });
    });
    let settled = false;
    const settledResolve = (v) => { if (settled) return; settled = true; try { resolve(v); } catch {} };
    const settledReject = (e) => { if (settled) return; settled = true; try { req.destroy(); } catch {} ; try { reject(e); } catch {} };
    req.on('error', (err) => settledReject(err));
    req.on('timeout', () => settledReject(new Error('Request timed out (' + (timeoutMs/1000) + 's)')));
    if (body) req.end(body); else req.end();
  });
}

async function chat(apiUrl, apiKey, systemPrompt, userContent, opts = {}) {
  const base = apiUrl.replace(/\/+$/, '');
  const isAnthropic = base.includes('/anthropic');
  if (isAnthropic) return chatAnthropic(base, apiKey, systemPrompt, userContent, opts);
  return chatOpenAI(base, apiKey, systemPrompt, userContent, opts);
}

async function _safeJSON(text) {
  try { return JSON.parse(text); }
  catch (e) {
    const preview = (text || '').length > 200 ? (text || '').slice(0, 200) + '...' : (text || '');
    throw new Error('Non-JSON response: ' + e.message + '. Preview: ' + preview);
  }
}

async function chatOpenAI(base, apiKey, systemPrompt, userContent, opts) {
  const raw = await request('POST', base + '/chat/completions', {
    'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey,
  }, JSON.stringify({
    model: opts.model || 'gpt-4o-mini',
    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
    temperature: opts.temperature ?? 0.3, max_tokens: opts.maxTokens || 4096,
  }), 60000);
  const r = await _safeJSON(raw);
  if (r.error) throw new Error(r.error.message || 'API error');
  return (r.choices?.[0]?.message?.content || '').trim();
}

async function chatAnthropic(base, apiKey, systemPrompt, userContent, opts) {
  const raw = await request('POST', base + '/messages', {
    'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey,
  }, JSON.stringify({
    model: opts.model || 'claude-sonnet-4-20250514', max_tokens: opts.maxTokens || 4096,
    system: systemPrompt, messages: [{ role: 'user', content: userContent }],
    temperature: opts.temperature ?? 0.3,
    // Disable thinking mode to avoid content[0] being a thinking block
    // (DeepSeek v4 defaults to thinking=enabled, which breaks content[0].text)
    thinking: { type: 'disabled' },
  }), 60000);
  const r = await _safeJSON(raw);
  if (r.error) throw new Error(r.error.message || 'API error');
  // Find the first text-type content block (DeepSeek v4 may interleave
  // thinking blocks; the text we need is in a block with type:'text').
  const text = (r.content || []).find(c => c && c.type === 'text')?.text || '';
  if (!text) throw new Error('Empty response from LLM');
  return text.trim();
}

async function testConnection(apiUrl, apiKey, isAnthropic) {
  const base = apiUrl.replace(/\/+$/, '');
  try {
    if (isAnthropic) {
      // Send minimal ping
      const raw = await request('POST', base + '/messages', {
        'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey,
      }, JSON.stringify({
        model: 'deepseek-chat', max_tokens: 5, system: 'Reply OK', messages: [{ role: 'user', content: 'hi' }],
        temperature: 0,
      }), 15000);
      const r = await _safeJSON(raw);
      if (r.error) return { ok: false, error: r.error.message };
      return { ok: true };
    }
    // OpenAI path
    const raw = await request('GET', base + '/models', { 'Authorization': 'Bearer ' + apiKey }, null, 15000);
    const r = await _safeJSON(raw);
    if (r.error) return { ok: false, error: r.error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = { chat, testConnection };
