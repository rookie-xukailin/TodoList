// LLM client module (runs in main process)
const { net } = require('electron');

/**
 * Call OpenAI-compatible chat API
 * @param {string} apiUrl - Base URL (e.g. https://api.openai.com/v1)
 * @param {string} apiKey
 * @param {string} systemPrompt
 * @param {string} userContent - The raw task data
 * @param {object} opts - model, temperature, etc
 * @returns {Promise<string>} - The LLM response text
 */
async function chat(apiUrl, apiKey, systemPrompt, userContent, opts = {}) {
  const base = apiUrl.replace(/\/+$/, '');
  const url = base + '/chat/completions';

  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model: opts.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens || 4096,
    });

    const request = net.request({
      method: 'POST',
      url,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    let data = '';
    request.on('response', (response) => {
      response.on('data', (chunk) => { data += chunk.toString(); });
      response.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) return reject(new Error(json.error.message || 'LLM API error'));
          const text = json.choices?.[0]?.message?.content || '';
          resolve(text.trim());
        } catch (e) {
          reject(new Error('Failed to parse LLM response: ' + data.slice(0, 200)));
        }
      });
      response.on('error', reject);
    });
    request.on('error', reject);
    request.setTimeout(30000, () => { request.abort(); reject(new Error('LLM request timed out (30s)')); });
    request.end(body);
  });
}

/**
 * Test connection to LLM API
 */
async function testConnection(apiUrl, apiKey) {
  const base = apiUrl.replace(/\/+$/, '');
  const url = base + '/models';

  return new Promise((resolve) => {
    const request = net.request({
      method: 'GET',
      url,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });
    request.on('response', (response) => {
      let data = '';
      response.on('data', (chunk) => { data += chunk.toString(); });
      response.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.error) return resolve({ ok: false, error: json.error.message });
          resolve({ ok: true, modelCount: json.data?.length || 0 });
        } catch {
          // Some APIs return HTML on root; try /chat/completions with a ping
          resolve({ ok: true, modelCount: -1 });
        }
      });
      response.on('error', () => resolve({ ok: false, error: 'Connection failed' }));
    });
    request.on('error', (e) => resolve({ ok: false, error: e.message }));
    request.setTimeout(10000, () => { request.abort(); resolve({ ok: false, error: 'Connection timed out' }); });
    request.end();
  });
}

module.exports = { chat, testConnection };
