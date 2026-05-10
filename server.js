import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
require('dotenv').config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── CONFIG ENDPOINT ──────────────────────────────────────────────────────────
app.get('/api/config', (_req, res) => {
  res.json({ connected: true, version: '2.0.0' });
});

// ─── UNIFIED AI PROXY ─────────────────────────────────────────────────────────
// Body: { provider, apiKey, model, messages, system?, maxTokens?, temperature? }
// Streams back SSE: data: {"text":"..."}\n\n  …  data: [DONE]\n\n
app.post('/api/ai', async (req, res) => {
  const {
    provider,
    apiKey,
    model,
    messages,
    system,
    maxTokens = 4096,
    temperature = 0.4,
  } = req.body;

  if (!provider || !apiKey || !model || !messages?.length) {
    return res.status(400).json({ error: 'Missing required fields: provider, apiKey, model, messages' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  try {
    if (provider === 'claude') {
      await streamClaude(res, { apiKey, model, messages, system, maxTokens, temperature });
    } else if (provider === 'openai') {
      await streamOpenAI(res, { apiKey, model, messages, system, maxTokens, temperature });
    } else {
      res.write(`data: ${JSON.stringify({ error: 'Unknown provider. Use "claude" or "openai".' })}\n\n`);
      res.end();
    }
  } catch (err) {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: err.message || 'AI proxy error' })}\n\n`);
      res.end();
    }
  }
});

// ─── PROVIDER TEST ENDPOINT ───────────────────────────────────────────────────
app.post('/api/ai/test', async (req, res) => {
  const { provider, apiKey, model } = req.body;
  if (!provider || !apiKey || !model) {
    return res.status(400).json({ ok: false, error: 'Missing provider, apiKey, or model' });
  }
  try {
    let upstream;
    if (provider === 'claude') {
      upstream = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Hi' }],
        }),
      });
    } else {
      upstream = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Hi' }],
        }),
      });
    }
    if (!upstream.ok) {
      const body = await upstream.text();
      return res.json({ ok: false, status: upstream.status, error: body.slice(0, 300) });
    }
    res.json({ ok: true });
  } catch (err) {
    res.json({ ok: false, error: err.message });
  }
});

// ─── CLAUDE STREAMING ─────────────────────────────────────────────────────────
async function streamClaude(res, { apiKey, model, messages, system, maxTokens, temperature }) {
  const body = { model, max_tokens: maxTokens, temperature, stream: true, messages };
  if (system) body.system = system;

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });

  if (!upstream.ok) {
    const err = await upstream.text();
    res.write(`data: ${JSON.stringify({ error: `Claude ${upstream.status}: ${err.slice(0, 300)}` })}\n\n`);
    return res.end();
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const evt = JSON.parse(data);
        if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
          res.write(`data: ${JSON.stringify({ text: evt.delta.text })}\n\n`);
        }
        if (evt.type === 'message_stop') {
          res.write('data: [DONE]\n\n');
        }
      } catch { /* skip malformed SSE line */ }
    }
  }
  res.end();
}

// ─── OPENAI STREAMING ─────────────────────────────────────────────────────────
async function streamOpenAI(res, { apiKey, model, messages, system, maxTokens, temperature }) {
  const allMessages = system
    ? [{ role: 'system', content: system }, ...messages]
    : messages;

  const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, temperature, stream: true, messages: allMessages }),
  });

  if (!upstream.ok) {
    const err = await upstream.text();
    res.write(`data: ${JSON.stringify({ error: `OpenAI ${upstream.status}: ${err.slice(0, 300)}` })}\n\n`);
    return res.end();
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') { res.write('data: [DONE]\n\n'); continue; }
      if (!data) continue;
      try {
        const evt = JSON.parse(data);
        const text = evt.choices?.[0]?.delta?.content;
        if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
        if (evt.choices?.[0]?.finish_reason === 'stop') res.write('data: [DONE]\n\n');
      } catch { /* skip malformed SSE line */ }
    }
  }
  res.end();
}

// ─── START ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n  UiPath AI CoPilot v2.0`);
  console.log(`  Running → http://localhost:${PORT}\n`);
});
