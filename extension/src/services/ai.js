function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSimpleMarkdown(md) {
  const codeBlocks = [];
  let text = md.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
    return `@@CODE_BLOCK_${idx}@@`;
  });

  text = escapeHtml(text);
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  text = text.replace(/^###\s+(.+)$/gm, '<h4>$1</h4>');
  text = text.replace(/^##\s+(.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/^[-*]\s+(.+)$/gm, '• $1');
  text = text.replace(/\n/g, '<br/>');

  for (let i = 0; i < codeBlocks.length; i++) {
    text = text.replace(`@@CODE_BLOCK_${i}@@`, codeBlocks[i]);
  }
  return text;
}

function parseOptionalJson(raw) {
  if (!raw || !String(raw).trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function resolveAiEndpoint(baseUrl) {
  const base = (baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(base) || /\/responses$/i.test(base)) {
    return base;
  }
  return `${base}/chat/completions`;
}

export async function testAiConnection(aiConfig) {
  const endpoint = resolveAiEndpoint(aiConfig.baseUrl);
  const startedAt = performance.now();
  const headers = {
    'Content-Type': 'application/json',
    ...parseOptionalJson(aiConfig.extraHeaders),
  };
  if (aiConfig.apiKey) {
    headers.Authorization = `Bearer ${aiConfig.apiKey}`;
  }
  const extraBody = parseOptionalJson(aiConfig.extraBody);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      ...extraBody,
      model: aiConfig.model || 'gpt-4o-mini',
      stream: false,
      max_tokens: 16,
      messages: [{ role: 'user', content: 'ping' }],
    }),
  });
  const ms = Math.round(performance.now() - startedAt);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 140) || res.statusText}`);
  }
  return { ok: true, ms };
}

export async function streamAiCompletion({
  prompt,
  messages,
  aiConfig,
  signal,
  onChunk,
  onComplete,
}) {
  const endpoint = resolveAiEndpoint(aiConfig.baseUrl);
  const startedAt = performance.now();

  const headers = {
    'Content-Type': 'application/json',
    ...parseOptionalJson(aiConfig.extraHeaders),
  };
  if (aiConfig.apiKey) {
    headers.Authorization = `Bearer ${aiConfig.apiKey}`;
  }
  const extraBody = parseOptionalJson(aiConfig.extraBody);
  const historyMessages = Array.isArray(messages) && messages.length > 0
    ? messages.slice(-20)
    : [{ role: 'user', content: prompt }];

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      ...extraBody,
      model: aiConfig.model || 'gpt-4o-mini',
      stream: true,
      stream_options: { include_usage: true },
      messages: [
        ...(aiConfig.systemPrompt ? [{ role: 'system', content: aiConfig.systemPrompt }] : []),
        ...historyMessages,
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${errText.slice(0, 200) || res.statusText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let approxTokens = 0;
  let usageTotal = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload);
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) {
          fullText += delta;
          approxTokens += Math.max(1, Math.ceil(delta.length / 2.2));
          const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
          onChunk(fullText, {
            elapsedSec,
            tokPerSec: Math.round(approxTokens / elapsedSec),
            tokens: approxTokens,
          });
        }
        if (json.usage?.total_tokens) {
          usageTotal = json.usage.total_tokens;
        }
      } catch {
        // Ignore partial JSON lines
      }
    }
  }

  const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
  const finalTokens = usageTotal || approxTokens;
  const tokPerSec = Math.round(finalTokens / elapsedSec);
  const cost = (finalTokens / 1_000_000) * Number(aiConfig.pricePerMillion || 0.6);

  const metrics = {
    model: aiConfig.model || 'gpt-4o-mini',
    elapsedSec: Number(elapsedSec.toFixed(1)),
    tokPerSec,
    tokens: finalTokens,
    cost,
  };
  onComplete(fullText, metrics);
  return { text: fullText, metrics };
}
