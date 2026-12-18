const WEATHER_CACHE_KEY = 'prism_weather_cache_v1';

function createSegment({ colorClass, icon, text, extraHtml = '', title = '', onClick }) {
  const btn = document.createElement('span');
  btn.className = `sb-seg ${colorClass}`;
  if (title) btn.title = title;

  if (icon) {
    const ic = document.createElement('span');
    ic.className = 'sb-icon';
    ic.textContent = icon;
    btn.appendChild(ic);
  }
  if (extraHtml) {
    const wrap = document.createElement('span');
    wrap.style.display = 'inline-flex';
    wrap.style.alignItems = 'center';
    wrap.innerHTML = extraHtml;
    btn.appendChild(wrap);
  }
  if (text) {
    const tx = document.createElement('span');
    tx.textContent = text;
    btn.appendChild(tx);
  }
  if (onClick) {
    btn.addEventListener('click', onClick);
  }
  return btn;
}

function createSep() {
  const sep = document.createElement('span');
  sep.className = 'sb-sep';
  sep.textContent = '|';
  return sep;
}

export class StatusBar {
  constructor({ getSettings, wallpaperEngine, onOpenTab, onTogglePure }) {
    this.getSettings = getSettings;
    this.wallpaperEngine = wallpaperEngine;
    this.onOpenTab = onOpenTab;
    this.onTogglePure = onTogglePure;
    this.updateInfo = null;
    this.el = document.getElementById('status-bar');
    this.row1 = document.getElementById('status-row-primary');
    this.row2 = document.getElementById('status-row-secondary');
    this.heroClock = document.getElementById('hero-clock');
    this.heroTime = document.getElementById('hero-time');
    this.heroDate = document.getElementById('hero-date');
    this.weatherText = '';
    this.timer = null;
  }

  init() {
    this.render();
    this.fetchWeatherIfNeeded();
    this.timer = setInterval(() => this.render(), 1000 * 15);
    this.wallpaperEngine.onChange(() => this.render());
  }

  async fetchWeatherIfNeeded() {
    const settings = this.getSettings();
    if (!settings.statusbar.showWeather) return;

    try {
      const cached = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.ts < 30 * 60 * 1000) {
        this.weatherText = cached.text;
        this.render();
        return;
      }
    } catch {
      // Ignore
    }

    try {
      const city = settings.statusbar.weatherCity && settings.statusbar.weatherCity !== 'auto'
        ? encodeURIComponent(settings.statusbar.weatherCity)
        : '';
      const res = await fetch(`https://wttr.in/${city}?format=%t`, { signal: AbortSignal.timeout(3500) });
      if (!res.ok) return;
      const temp = (await res.text()).trim();
      if (temp && temp.length <= 12 && !temp.includes('<')) {
        this.weatherText = temp.replace(/^\+/, '');
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ ts: Date.now(), text: this.weatherText }));
        this.render();
      }
    } catch {
      // Offline or blocked — omit quietly
    }
  }

  render() {
    const settings = this.getSettings();
    const sb = settings.statusbar;
    const snap = this.wallpaperEngine.getSnapshot();

    // Update optional center hero clock
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekday = days[now.getDay()];
    const monthDay = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;

    if (settings.appearance.showHeroClock) {
      this.heroClock.classList.remove('hidden');
      this.heroTime.textContent = `${hh}:${mm}`;
      this.heroDate.textContent = `${now.getFullYear()}-${monthDay} · ${weekday}`;
    } else {
      this.heroClock.classList.add('hidden');
    }

    if (!sb.enabled) {
      this.el.classList.add('hidden');
      return;
    }
    this.el.classList.remove('hidden');

    this.row1.innerHTML = '';
    this.row2.innerHTML = '';

    const r1 = [];
    const r2 = [];

    if (sb.showAi) {
      const m = settings.aiMetrics || {};
      const modelLabel = settings.ai.model || 'AI';
      const hasKey = Boolean(settings.ai.apiKey);
      const todayKey = now.toISOString().slice(0, 10);
      const todayCost = m.todayDate === todayKey ? Number(m.todayCost || 0) : 0;
      const tokPct = Math.min(100, Math.max(4, Math.round(((m.lastTokens || 0) / 8000) * 100)));

      r1.push(
        createSegment({
          colorClass: 'sb-lavender',
          icon: '✦',
          text: `${modelLabel} · ${hasKey ? 'Online' : 'No Key'}`,
          title: '点击配置 AI 联网模型',
          onClick: () => this.onOpenTab('ai'),
        })
      );
      r1.push(
        createSegment({
          colorClass: 'sb-mauve',
          extraHtml: `<span class="sb-ring" style="--pct:${tokPct}%"></span>`,
          text: `${tokPct}% · ${m.lastTokens ? `${(m.lastTokens / 1000).toFixed(1)}k` : '0.0k'}`,
          title: '最近一次对话 Token',
          onClick: () => this.onOpenTab('ai'),
        })
      );
      r1.push(
        createSegment({
          colorClass: 'sb-pink',
          icon: '💬',
          text: `$${Number(m.lastCost || 0).toFixed(3)}`,
          title: '最近一次估算费用',
          onClick: () => this.onOpenTab('ai'),
        })
      );
      r1.push(
        createSegment({
          colorClass: 'sb-pink',
          icon: '📅',
          text: `$${todayCost.toFixed(3)} today`,
          title: '今日累计估算费用',
          onClick: () => this.onOpenTab('ai'),
        })
      );

      r2.push(
        createSegment({
          colorClass: 'sb-peach',
          icon: '⏳',
          text: `${Number(m.lastLatencySec || 0).toFixed(1)}s`,
          title: '最近一次 AI 响应耗时',
          onClick: () => this.onOpenTab('ai'),
        })
      );
      r2.push(
        createSegment({
          colorClass: 'sb-peach',
          icon: '⚡',
          text: `${Math.round(m.lastTokPerSec || 0)} tok/s`,
          title: '最近一次流式输出速度',
          onClick: () => this.onOpenTab('ai'),
        })
      );
    }

    if (sb.showService) {
      const count = snap.allPlayable.filter((x) => x.source !== 'builtin').length;
      const modeText = snap.helperOnline
        ? `WE Helper · ${count}`
        : snap.folderLinked
        ? `Folder · ${count}`
        : `Local · ${count}`;
      const titleShort = snap.currentItem?.title
        ? snap.currentItem.title.slice(0, 18) + (snap.currentItem.title.length > 18 ? '…' : '')
        : 'Aurora';

      r1.push(
        createSegment({
          colorClass: snap.helperOnline ? 'sb-sky' : 'sb-yellow',
          extraHtml: `<span class="sb-dot"></span>`,
          text: `${modeText} · ${titleShort}`,
          title: '点击打开壁纸库与本地服务设置',
          onClick: () => this.onOpenTab('wallpapers'),
        })
      );
      r1.push(
        createSegment({
          colorClass: 'sb-teal sb-bm-seg',
          extraHtml: `<svg viewBox="0 0 24 24" width="12.5" height="12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>`,
          text: '书签',
          title: '打开书签管理 (Ctrl+B)',
          onClick: () => this.onOpenTab('bookmarks'),
        })
      );
      if (this.updateInfo?.hasUpdate) {
        r1.push(
          createSegment({
            colorClass: 'sb-green',
            icon: '↑',
            text: `v${this.updateInfo.latestVersion}`,
            title: `发现新版本 v${this.updateInfo.latestVersion}，点击前往下载更新`,
            onClick: () => window.open(this.updateInfo.releaseUrl, '_blank', 'noopener,noreferrer'),
          })
        );
      }
    }

    if (sb.showProgress) {
      const secToday = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      const dayPct = Math.round((secToday / 86400) * 100);
      const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
      const weekPct = Math.round(((dayOfWeek * 86400 + secToday) / (7 * 86400)) * 100);
      const remainPct = Math.max(0, 100 - dayPct);

      r2.push(
        createSegment({
          colorClass: 'sb-peach',
          icon: '🕒',
          extraHtml: `<span class="sb-bar-track"><span class="sb-bar-fill" style="width:${dayPct}%"></span></span>`,
          text: `${dayPct}% · ${hh}:${mm}`,
          title: `今日已过 ${dayPct}%`,
          onClick: () => this.onOpenTab('shortcuts'),
        })
      );

      r2.push(
        createSegment({
          colorClass: 'sb-peach',
          icon: '📆',
          extraHtml: `<span class="sb-bar-track"><span class="sb-bar-fill" style="width:${weekPct}%"></span></span>`,
          text: `${weekPct}% · ${weekday} ${monthDay}`,
          title: `本周进度 ${weekPct}%`,
          onClick: () => this.onOpenTab('shortcuts'),
        })
      );

      r2.push(
        createSegment({
          colorClass: 'sb-green',
          text: sb.showWeather && this.weatherText ? `↓${remainPct}% · ${this.weatherText}` : `↓${remainPct}%`,
          title: '今日剩余比例 · 点击进入纯净模式',
          onClick: () => this.onTogglePure(),
        })
      );
    }

    r1.forEach((seg, idx) => {
      if (idx > 0) this.row1.appendChild(createSep());
      this.row1.appendChild(seg);
    });
    r2.forEach((seg, idx) => {
      if (idx > 0) this.row2.appendChild(createSep());
      this.row2.appendChild(seg);
    });
  }
}
