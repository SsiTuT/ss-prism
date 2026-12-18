const MAX_PAGE_CHARS = 4200;
const MAX_SEARCH_RESULTS = 5;

function resolveDeepSeekSearchAuth(aiConfig = {}) {
  const base = (aiConfig.deepseekSearchBaseUrl || 'https://api.deepseek.com').trim().replace(/\/+$/, '');
  let key = (aiConfig.deepseekSearchApiKey || '').trim();
  if (!key && String(aiConfig.baseUrl || '').toLowerCase().includes('deepseek.com')) {
    key = (aiConfig.apiKey || '').trim();
  }
  return { base, key };
}

export async function searchDeepSeek(query, oriQuestion, aiConfig = {}) {
  const { base, key } = resolveDeepSeekSearchAuth(aiConfig);
  if (!key) throw new Error('未填写 DeepSeek Search API Key');

  const count = Math.max(1, Math.min(20, Number(aiConfig.deepseekSearchCount || 5)));
  const res = await fetch(`${base}/v1/tools/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      query,
      ori_question: oriQuestion || query,
      count,
      need_content: false,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`DeepSeek Search HTTP ${res.status}: ${errText.slice(0, 140)}`);
  }

  const data = await res.json();
  const list = Array.isArray(data.results) ? data.results : [];
  return list
    .sort((a, b) => Number(b.rerank_score || 0) - Number(a.rerank_score || 0))
    .map((r) => ({
      title: r.title || r.url || '无标题',
      url: r.url || '',
      snippet: r.summary || r.snippet || '',
      date: r.date ? String(r.date).slice(0, 10) : '',
      siteName: r.site_name || '',
    }))
    .filter((r) => r.url);
}

export async function fetchDeepSeekUrl(url, aiConfig = {}) {
  const { base, key } = resolveDeepSeekSearchAuth(aiConfig);
  if (!key) return null;

  try {
    const res = await fetch(`${base}/v1/tools/fetch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ url }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = cleanText(data.content || '', MAX_PAGE_CHARS);
    if (!content) return null;
    const title = (data.title || url).trim();
    return {
      title,
      url,
      content: `网页标题: ${title}\n网址: ${url}\n--- Markdown 正文节选 ---\n${content}`,
    };
  } catch {
    return null;
  }
}

export function extractUrls(text) {
  const matches = String(text || '').match(/https?:\/\/[^\s<>"'`)\]]+/gi) || [];
  return Array.from(new Set(matches)).slice(0, 2);
}

function cleanText(raw, limit = MAX_PAGE_CHARS) {
  return String(raw || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, limit);
}

async function fetchGitHubRepo(owner, repo) {
  try {
    const cleanRepo = repo.replace(/\.git$/i, '');
    const [metaRes, readmeRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${owner}/${cleanRepo}`, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(10000),
      }).catch(() => null),
      fetch(`https://api.github.com/repos/${owner}/${cleanRepo}/readme`, {
        headers: { Accept: 'application/vnd.github.raw+json' },
        signal: AbortSignal.timeout(10000),
      }).catch(() => null),
    ]);

    if (!metaRes || !metaRes.ok) return null;
    const meta = await metaRes.json();
    const readmeText = readmeRes && readmeRes.ok ? await readmeRes.text() : '';
    const summary = [
      `GitHub 仓库: ${meta.full_name}`,
      meta.description ? `简介: ${meta.description}` : '',
      `主要语言: ${meta.language || '未知'} | Stars: ${meta.stargazers_count ?? 0} | Forks: ${meta.forks_count ?? 0}`,
      meta.homepage ? `主页: ${meta.homepage}` : '',
      readmeText ? `\n--- README 内容节选 ---\n${cleanText(readmeText, MAX_PAGE_CHARS)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    return {
      title: meta.full_name || `${owner}/${cleanRepo}`,
      url: meta.html_url || `https://github.com/${owner}/${cleanRepo}`,
      content: summary,
    };
  } catch {
    return null;
  }
}

async function fetchGeneralPage(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const contentType = res.headers.get('content-type') || '';
  const raw = await res.text();

  if (!contentType.includes('html')) {
    return { title: url, url, content: cleanText(raw, MAX_PAGE_CHARS) };
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const title = (doc.title || url).trim();
  doc
    .querySelectorAll('script, style, noscript, svg, iframe, nav, footer, header, aside, form')
    .forEach((n) => n.remove());

  const mainNode =
    doc.querySelector('article.markdown-body, main, article, [role="main"]') || doc.body;
  const text = cleanText(mainNode?.textContent || '', MAX_PAGE_CHARS);
  if (!text) return null;

  return { title, url, content: `网页标题: ${title}\n网址: ${url}\n--- 正文节选 ---\n${text}` };
}

async function fetchUrlContext(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'github.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length === 2) {
        const gh = await fetchGitHubRepo(parts[0], parts[1]);
        if (gh) return gh;
      }
    }
    return await fetchGeneralPage(url);
  } catch {
    return null;
  }
}

async function searchBingHtml(query) {
  const res = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(query)}&count=8`, {
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const items = [];

  for (const li of doc.querySelectorAll('li.b_algo')) {
    const a = li.querySelector('h2 a');
    const href = a?.getAttribute('href') || '';
    const title = (a?.textContent || '').trim();
    const snippet = (
      li.querySelector('.b_caption p')?.textContent ||
      li.querySelector('.b_lineclamp2, .b_lineclamp3, .b_lineclamp4')?.textContent ||
      ''
    ).trim();
    if (title && /^https?:\/\//i.test(href)) {
      items.push({ title, url: href, snippet });
    }
    if (items.length >= MAX_SEARCH_RESULTS) break;
  }
  return items;
}

async function searchDdgHtml(query) {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const items = [];

  for (const el of doc.querySelectorAll('.result')) {
    const a = el.querySelector('.result__a');
    let href = a?.getAttribute('href') || '';
    if (href.includes('uddg=')) {
      try {
        const u = new URL(href, 'https://html.duckduckgo.com');
        href = decodeURIComponent(u.searchParams.get('uddg') || href);
      } catch {
        // keep original
      }
    }
    const title = (a?.textContent || '').trim();
    const snippet = (el.querySelector('.result__snippet')?.textContent || '').trim();
    if (title && /^https?:\/\//i.test(href)) {
      items.push({ title, url: href, snippet });
    }
    if (items.length >= MAX_SEARCH_RESULTS) break;
  }
  return items;
}

export async function buildWebContextForPrompt(prompt, { enableWebSearch = true, aiConfig = {} } = {}) {
  if (!enableWebSearch) {
    return { sources: [], statusLabel: '', contextBlock: '' };
  }

  const useDeepSeek = aiConfig.webSearchProvider === 'deepseek' && Boolean(resolveDeepSeekSearchAuth(aiConfig).key);
  const urls = extractUrls(prompt);
  const sources = [];
  const blocks = [];

  // 1. Explicit URLs pasted by the user
  if (urls.length > 0) {
    const pages = await Promise.all(
      urls.map(async (u) => {
        if (useDeepSeek) {
          const ds = await fetchDeepSeekUrl(u, aiConfig);
          if (ds) return ds;
        }
        return fetchUrlContext(u);
      })
    );
    for (const p of pages.filter(Boolean)) {
      sources.push({ title: p.title, url: p.url });
      blocks.push(p.content);
    }
    if (blocks.length > 0) {
      return {
        sources,
        statusLabel: useDeepSeek ? `DeepSeek 读取 ${blocks.length} 页` : `已读取 ${blocks.length} 个网页`,
        contextBlock:
          `[以下是实时抓取到的网页/仓库内容，请结合这些真实内容回答用户，并附上准确链接]\n\n` +
          blocks.join('\n\n====================\n\n'),
      };
    }
  }

  // 2. Live web search snippets (never search raw "https://" strings!)
  const searchQuery = prompt
    .replace(/https?:\/\//gi, ' ')
    .replace(/[/?#=&]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!searchQuery) return { sources: [], statusLabel: '', contextBlock: '' };

  let results = [];
  let usedDeepSeekSearch = false;

  if (useDeepSeek) {
    try {
      results = await searchDeepSeek(searchQuery, prompt, aiConfig);
      if (results.length > 0) usedDeepSeekSearch = true;
    } catch {
      results = [];
    }
  }

  if (!results.length) {
    try {
      results = await searchBingHtml(searchQuery);
    } catch {
      results = [];
    }
  }
  if (!results.length) {
    try {
      results = await searchDdgHtml(searchQuery);
    } catch {
      results = [];
    }
  }

  if (results.length > 0) {
    const formatted = results
      .map((r, i) => {
        const metaLine = [r.siteName, r.date].filter(Boolean).join(' · ');
        return `${i + 1}. ${r.title}${metaLine ? ` (${metaLine})` : ''}\n   链接: ${r.url}\n   摘要: ${r.snippet || '无摘要'}`;
      })
      .join('\n\n');
    return {
      sources: results.map((r) => ({ title: r.title, url: r.url })),
      statusLabel: usedDeepSeekSearch ? `DeepSeek 检索 ${results.length} 条` : `已检索 ${results.length} 条网页`,
      contextBlock:
        `[以下是刚刚通过联网搜索获取的实时网页摘要，请优先基于这些最新信息总结回答，并在「🐾 推荐直达」中优先使用这些真实链接]\n\n` +
        formatted,
    };
  }

  return { sources: [], statusLabel: '', contextBlock: '' };
}
