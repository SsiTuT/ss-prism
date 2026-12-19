import { streamAiCompletion, renderSimpleMarkdownInto } from '../services/ai.js';
import { buildWebContextForPrompt } from '../services/websearch.js';

export const SEARCH_ENGINES = [
  { id: 'google', name: 'Google', icon: 'G', tag: 'WEB', url: 'https://www.google.com/search?q=' },
  { id: 'bing', name: 'Bing', icon: 'B', tag: 'WEB', url: 'https://www.bing.com/search?q=' },
  { id: 'baidu', name: '百度', icon: '度', tag: 'WEB', url: 'https://www.baidu.com/s?wd=' },
  { id: 'github', name: 'GitHub', icon: '⌘', tag: 'CODE', url: 'https://github.com/search?q=' },
  { id: 'bilibili', name: 'Bilibili', icon: '📺', tag: 'VIDEO', url: 'https://search.bilibili.com/all?keyword=' },
];

export class SearchController {
  constructor({ getSettings, updateSettings, onOpenAiSettings, onMetricsUpdated }) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.onOpenAiSettings = onOpenAiSettings;
    this.onMetricsUpdated = onMetricsUpdated;

    this.pill = document.getElementById('search-pill');
    this.input = document.getElementById('search-input');
    this.engineBtn = document.getElementById('engine-btn');
    this.engineIcon = document.getElementById('engine-icon');
    this.engineMenu = document.getElementById('engine-menu');
    this.modeBadge = document.getElementById('mode-badge');
    this.submitBtn = document.getElementById('search-submit');

    this.aiCard = document.getElementById('ai-card');
    this.aiModelLabel = document.getElementById('ai-model-label');
    this.aiMetricsPill = document.getElementById('ai-metrics-pill');
    this.aiBody = document.getElementById('ai-card-body');
    this.aiWebBtn = document.getElementById('ai-web-btn');
    this.aiClearBtn = document.getElementById('ai-clear-btn');
    this.aiCopyBtn = document.getElementById('ai-copy-btn');
    this.aiStopBtn = document.getElementById('ai-stop-btn');
    this.aiCloseBtn = document.getElementById('ai-close-btn');
    this.followupForm = document.getElementById('ai-followup-form');
    this.followupInput = document.getElementById('ai-followup-input');

    this.aiMode = false;
    this.abortController = null;
    this.lastRawResponse = '';
    this.conversationHistory = [];
  }

  init() {
    this.aiMode = Boolean(this.getSettings().search.defaultAiMode);
    this.syncVisualState();
    this.renderEngineMenu();

    this.engineBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.engineMenu.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!this.engineMenu.contains(e.target) && e.target !== this.engineBtn) {
        this.engineMenu.classList.add('hidden');
      }
    });

    this.modeBadge.addEventListener('click', () => {
      this.aiMode = !this.aiMode;
      this.syncVisualState();
      this.input.focus();
    });

    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        this.aiMode = !this.aiMode;
        this.syncVisualState();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.execute();
      } else if (e.key === 'Escape') {
        this.closeAiCard();
      }
    });

    this.submitBtn.addEventListener('click', () => this.execute());
    this.aiCloseBtn.addEventListener('click', () => this.closeAiCard());
    this.aiClearBtn.addEventListener('click', () => this.clearConversation());
    this.aiWebBtn.addEventListener('click', async () => {
      await this.updateSettings((d) => {
        d.ai.webSearchEnabled = !(d.ai.webSearchEnabled !== false);
      });
      this.syncWebButton();
    });
    this.syncWebButton();
    this.aiStopBtn.addEventListener('click', () => {
      if (this.abortController) this.abortController.abort();
    });
    this.aiCopyBtn.addEventListener('click', async () => {
      if (!this.lastRawResponse) return;
      await navigator.clipboard.writeText(this.lastRawResponse);
      this.aiCopyBtn.textContent = '已复制';
      setTimeout(() => {
        this.aiCopyBtn.textContent = '复制';
      }, 1400);
    });

    this.followupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = this.followupInput.value.trim();
      if (!q) return;
      this.followupInput.value = '';
      this.runAiQuery(q);
    });
    this.followupInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeAiCard();
    });
  }

  syncWebButton() {
    const enabled = this.getSettings().ai?.webSearchEnabled !== false;
    this.aiWebBtn.classList.toggle('active', enabled);
    this.aiWebBtn.textContent = `${enabled ? '🌐 联网:开' : '🌐 联网:关'} `;
    const tag = document.createElement('span');
    tag.className = 'beta-tag';
    tag.textContent = 'BETA';
    this.aiWebBtn.appendChild(tag);
  }

  syncVisualState() {
    const engineId = this.getSettings().search.engine || 'google';
    const engine = SEARCH_ENGINES.find((e) => e.id === engineId) || SEARCH_ENGINES[0];

    this.engineIcon.textContent = this.aiMode ? '✦' : engine.icon;
    this.pill.classList.toggle('ai-active', this.aiMode);
    this.modeBadge.textContent = this.aiMode ? 'AI' : engine.tag;
    this.input.placeholder = this.aiMode
      ? `向 ${this.getSettings().ai.model || 'AI'} 提问（Tab 切回网页搜索）...`
      : `${engine.name} 搜索，或输入 ? / 按 Tab 切到 AI 联网提问...`;
  }

  renderEngineMenu() {
    this.engineMenu.innerHTML = '';
    const currentId = this.getSettings().search.engine || 'google';

    for (const eng of SEARCH_ENGINES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `engine-option${!this.aiMode && eng.id === currentId ? ' active' : ''}`;
      const left = document.createElement('span');
      left.className = 'engine-option-left';
      const icSpan = document.createElement('span');
      icSpan.textContent = eng.icon;
      const nameSpan = document.createElement('span');
      nameSpan.textContent = eng.name;
      left.append(icSpan, nameSpan);
      const tagSpan = document.createElement('span');
      tagSpan.className = 'engine-tag';
      tagSpan.textContent = eng.tag;
      btn.append(left, tagSpan);
      btn.addEventListener('click', async () => {
        this.aiMode = false;
        await this.updateSettings((draft) => {
          draft.search.engine = eng.id;
        });
        this.syncVisualState();
        this.renderEngineMenu();
        this.engineMenu.classList.add('hidden');
        this.input.focus();
      });
      this.engineMenu.appendChild(btn);
    }

    const aiBtn = document.createElement('button');
    aiBtn.type = 'button';
    aiBtn.className = `engine-option${this.aiMode ? ' active' : ''}`;
    aiBtn.innerHTML = `
      <span class="engine-option-left"><span>✦</span><span>AI 联网问答</span></span>
      <span class="engine-tag">API</span>
    `;
    aiBtn.addEventListener('click', () => {
      this.aiMode = true;
      this.syncVisualState();
      this.renderEngineMenu();
      this.engineMenu.classList.add('hidden');
      this.input.focus();
    });
    this.engineMenu.appendChild(aiBtn);

    // Quick-switch saved AI Profiles right from search dropdown
    const s = this.getSettings();
    const profiles = s.aiProfiles || [];
    if (profiles.length > 0) {
      const sep = document.createElement('div');
      sep.className = 'ctx-sep';
      this.engineMenu.appendChild(sep);

      for (const prof of profiles) {
        const isCurrent = this.aiMode && s.activeAiProfileId === prof.id;
        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = `engine-option${isCurrent ? ' active' : ''}`;
        const left = document.createElement('span');
        left.className = 'engine-option-left';
        left.innerHTML = `<span>⚡</span>`;
        const nameSpan = document.createElement('span');
        nameSpan.textContent = prof.name;
        left.appendChild(nameSpan);
        const tag = document.createElement('span');
        tag.className = 'engine-tag';
        tag.textContent = (prof.model || 'AI').slice(0, 12);
        pBtn.append(left, tag);

        pBtn.addEventListener('click', async () => {
          this.aiMode = true;
          await this.updateSettings((draft) => {
            draft.activeAiProfileId = prof.id;
            draft.ai = {
              ...draft.ai,
              baseUrl: prof.baseUrl || '',
              apiKey: prof.apiKey || '',
              model: prof.model || '',
              searchEngine: prof.searchEngine || 'google',
              systemPrompt: prof.systemPrompt || '',
              pricePerMillion: Number(prof.pricePerMillion || 0),
              extraHeaders: prof.extraHeaders || '',
              extraBody: prof.extraBody || '',
            };
          });
          this.syncVisualState();
          this.renderEngineMenu();
          this.onMetricsUpdated();
          this.engineMenu.classList.add('hidden');
          this.input.focus();
        });
        this.engineMenu.appendChild(pBtn);
      }
    }
  }

  execute() {
    const raw = this.input.value.trim();
    if (!raw) return;

    const hasAiPrefix = raw.startsWith('? ') || raw.startsWith('？') || raw.toLowerCase().startsWith('@ai ');
    const useAi = this.aiMode || hasAiPrefix;

    if (useAi) {
      const prompt = raw.replace(/^(\?\s*|？\s*|@ai\s+)/i, '').trim();
      if (prompt) {
        this.input.value = '';
        this.runAiQuery(prompt);
      }
      return;
    }

    const engineId = this.getSettings().search.engine || 'google';
    const engine = SEARCH_ENGINES.find((e) => e.id === engineId) || SEARCH_ENGINES[0];

    if (/^https?:\/\//i.test(raw)) {
      window.location.href = raw;
      return;
    }
    window.location.href = engine.url + encodeURIComponent(raw);
  }

  closeAiCard() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.aiCard.classList.add('hidden');
  }

  clearConversation() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.conversationHistory = [];
    this.lastRawResponse = '';
    this.aiMetricsPill.textContent = '新对话';
    this.aiBody.innerHTML = '';
    const hint = document.createElement('p');
    hint.style.opacity = '0.7';
    hint.textContent = '上下文已清空，可以开始新的提问喵~';
    this.aiBody.appendChild(hint);
    this.followupInput.focus();
  }

  renderConversation(streamingText = null) {
    this.aiBody.innerHTML = '';
    for (const msg of this.conversationHistory) {
      const turn = document.createElement('div');
      turn.className = 'ai-turn';
      const bubble = document.createElement('div');
      if (msg.role === 'user') {
        bubble.className = 'ai-turn-user';
        bubble.textContent = msg.content;
      } else {
        bubble.className = 'ai-turn-assistant';
        renderSimpleMarkdownInto(bubble, msg.content);
      }
      turn.appendChild(bubble);
      this.aiBody.appendChild(turn);
    }

    if (streamingText !== null) {
      const turn = document.createElement('div');
      turn.className = 'ai-turn';
      const bubble = document.createElement('div');
      bubble.className = 'ai-turn-assistant';
      if (streamingText) renderSimpleMarkdownInto(bubble, streamingText);
      else bubble.textContent = '正在思考并检索...';
      turn.appendChild(bubble);
      this.aiBody.appendChild(turn);
    }

    this.aiBody.scrollTop = this.aiBody.scrollHeight;
  }

  async runAiQuery(prompt) {
    const settings = this.getSettings();
    const aiCfg = settings.ai;

    this.aiCard.classList.remove('hidden');
    this.aiModelLabel.textContent = aiCfg.model || 'AI Assistant';
    this.aiMetricsPill.textContent = '连接中...';
    this.lastRawResponse = '';

    if (!aiCfg.apiKey && !aiCfg.baseUrl.includes('127.0.0.1') && !aiCfg.baseUrl.includes('localhost')) {
      this.aiMetricsPill.textContent = '未配置 Key';
      this.aiBody.innerHTML = '';
      const msg = document.createElement('p');
      msg.textContent = '尚未填写 API Key。请在设置面板中填入兼容 OpenAI 格式的接口地址与密钥（如 DeepSeek / OpenRouter / Gemini 兼容端点）。';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-primary';
      btn.textContent = '前往配置 AI 接口';
      btn.addEventListener('click', () => this.onOpenAiSettings());
      this.aiBody.append(msg, btn);
      return;
    }

    if (this.abortController) this.abortController.abort();
    this.abortController = new AbortController();
    this.aiStopBtn.classList.remove('hidden');

    this.conversationHistory.push({ role: 'user', content: prompt });
    this.renderConversation('');

    // Optional client-side web search / URL & GitHub reader
    let messagesToSend = this.conversationHistory;
    let webLabel = '';
    if (aiCfg.webSearchEnabled !== false) {
      this.aiMetricsPill.textContent =
        aiCfg.webSearchProvider === 'deepseek'
          ? '🌐 DeepSeek 正在检索/抓取...'
          : '🌐 正在联网检索/读取网页...';
      try {
        const webCtx = await buildWebContextForPrompt(prompt, {
          enableWebSearch: true,
          aiConfig: aiCfg,
        });
        if (webCtx.contextBlock) {
          webLabel = webCtx.statusLabel;
          messagesToSend = [
            ...this.conversationHistory.slice(0, -1),
            {
              role: 'user',
              content: `${prompt}\n\n${webCtx.contextBlock}`,
            },
          ];
        }
      } catch {
        // Proceed without web context if network lookup fails
      }
    }

    let liveAnswer = '';
    try {
      await streamAiCompletion({
        messages: messagesToSend,
        aiConfig: aiCfg,
        signal: this.abortController.signal,
        onChunk: (text, live) => {
          liveAnswer = text;
          this.lastRawResponse = text;
          const webTag = webLabel ? `🌐 ${webLabel} · ` : '';
          this.aiMetricsPill.textContent = `${webTag}${live.elapsedSec.toFixed(1)}s · ${live.tokPerSec} tok/s`;
          this.renderConversation(text);
        },
        onComplete: async (text, metrics) => {
          liveAnswer = text;
          this.lastRawResponse = text;
          this.conversationHistory.push({ role: 'assistant', content: text });
          this.renderConversation(null);
          const webTag = webLabel ? `🌐 ${webLabel} · ` : '';
          this.aiMetricsPill.textContent = `${webTag}${metrics.elapsedSec}s · ${metrics.tokPerSec} tok/s · ${metrics.tokens} tok`;
          const todayKey = new Date().toISOString().slice(0, 10);
          await this.updateSettings((draft) => {
            const prevToday = draft.aiMetrics.todayDate === todayKey ? Number(draft.aiMetrics.todayCost || 0) : 0;
            draft.aiMetrics = {
              lastModel: metrics.model,
              lastLatencySec: metrics.elapsedSec,
              lastTokPerSec: metrics.tokPerSec,
              lastCost: metrics.cost,
              todayCost: prevToday + metrics.cost,
              todayDate: todayKey,
              lastTokens: metrics.tokens,
            };
          });
          this.onMetricsUpdated();
          this.followupInput.focus();
        },
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        this.aiMetricsPill.textContent = '已停止';
        if (liveAnswer) {
          this.conversationHistory.push({ role: 'assistant', content: liveAnswer });
          this.renderConversation(null);
        }
      } else {
        this.conversationHistory.pop();
        this.aiMetricsPill.textContent = '请求失败';
        this.renderConversation(`调用失败：${err.message}`);
      }
    } finally {
      this.aiStopBtn.classList.add('hidden');
      this.abortController = null;
    }
  }
}
