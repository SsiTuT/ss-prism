const WEATHER_CACHE_KEY = 'prism_weather_cache_v1';

function createBarNode(pct) {
  const track = document.createElement('span');
  track.className = 'sb-bar-track';
  const fill = document.createElement('span');
  fill.className = 'sb-bar-fill';
  fill.style.width = `${pct}%`;
  track.appendChild(fill);
  return track;
}

function createDotNode() {
  const dot = document.createElement('span');
  dot.className = 'sb-dot';
  return dot;
}

function createBookmarkIconNode() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '12.5');
  svg.setAttribute('height', '12.5');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z');
  svg.appendChild(path);
  return svg;
}

function createSegment({ colorClass, icon, text, extraNode = null, title = '', onClick }) {
  const btn = document.createElement('span');
  btn.className = `sb-seg ${colorClass}`;
  if (title) btn.title = title;

  if (icon) {
    const ic = document.createElement('span');
    ic.className = 'sb-icon';
    ic.textContent = icon;
    btn.appendChild(ic);
  }
  if (extraNode) {
    const wrap = document.createElement('span');
    wrap.style.display = 'inline-flex';
    wrap.style.alignItems = 'center';
    wrap.appendChild(extraNode);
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
    this.weatherTimer = setInterval(() => this.fetchWeatherIfNeeded(), 30 * 60 * 1000);
    this.wallpaperEngine.onChange(() => this.render());
  }

  async fetchOpenMeteoFallback(cityRaw) {
    try {
      let lat = null;
      let lon = null;
      if (cityRaw && cityRaw !== 'auto') {
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityRaw)}&count=1&language=zh`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (!geoRes.ok) return '';
        const geo = await geoRes.json();
        const hit = geo?.results?.[0];
        if (!hit) return '';
        lat = hit.latitude;
        lon = hit.longitude;
      } else {
        const ipRes = await fetch('https://ipwho.is/?fields=latitude,longitude,success', {
          signal: AbortSignal.timeout(6000),
        });
        if (!ipRes.ok) return '';
        const ip = await ipRes.json();
        if (ip?.success === false || typeof ip?.latitude !== 'number') return '';
        lat = ip.latitude;
        lon = ip.longitude;
      }
      const wRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!wRes.ok) return '';
      const w = await wRes.json();
      const t = w?.current?.temperature_2m;
      if (typeof t === 'number' && Number.isFinite(t)) {
        return `${Math.round(t)}°C`;
      }
    } catch {
      // Ignore fallback error
    }
    return '';
  }

  async fetchWeatherIfNeeded() {
    const settings = this.getSettings();
    if (!settings.statusbar.showWeather) return;

    try {
      const cached = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
      if (cached && cached.text && Date.now() - cached.ts < 30 * 60 * 1000) {
        this.weatherText = cached.text;
        this.render();
        return;
      }
    } catch {
      // Ignore
    }

    const cityRaw = (settings.statusbar.weatherCity || 'auto').trim();
    let result = '';
    try {
      const city = cityRaw && cityRaw !== 'auto' ? encodeURIComponent(cityRaw) : '';
      const res = await fetch(`https://wttr.in/${city}?format=%t`, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const temp = (await res.text()).trim();
        if (temp && temp.length <= 12 && !temp.includes('<')) {
          result = temp.replace(/^\+/, '');
        }
      }
    } catch {
      // Try Open-Meteo fallback below
    }

    if (!result) {
      result = await this.fetchOpenMeteoFallback(cityRaw);
    }

    if (result) {
      this.weatherText = result;
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ ts: Date.now(), text: this.weatherText }));
      this.render();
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
          extraNode: createDotNode(),
          text: `${modeText} · ${titleShort}`,
          title: '点击打开壁纸库与本地服务设置',
          onClick: () => this.onOpenTab('wallpapers'),
        })
      );
      r1.push(
        createSegment({
          colorClass: 'sb-teal sb-bm-seg',
          extraNode: createBookmarkIconNode(),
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
          extraNode: createBarNode(dayPct),
          text: `${dayPct}% · ${hh}:${mm}`,
          title: `今日已过 ${dayPct}%`,
          onClick: () => this.onOpenTab('shortcuts'),
        })
      );

      r2.push(
        createSegment({
          colorClass: 'sb-peach',
          icon: '📆',
          extraNode: createBarNode(weekPct),
          text: `${weekPct}% · ${weekday} ${monthDay}`,
          title: `本周进度 ${weekPct}%`,
          onClick: () => this.onOpenTab('shortcuts'),
        })
      );

      r2.push(
        createSegment({
          colorClass: 'sb-green',
          text: `↓${remainPct}%`,
          title: '今日剩余比例 · 点击进入纯净模式',
          onClick: () => this.onTogglePure(),
        })
      );
    }

    if (sb.showWeather && this.weatherText) {
      r2.push(
        createSegment({
          colorClass: 'sb-sky',
          icon: '🌤',
          text: this.weatherText,
          title: `实时温度（${sb.weatherCity || 'auto'}）· 点击刷新天气`,
          onClick: () => {
            localStorage.removeItem(WEATHER_CACHE_KEY);
            this.fetchWeatherIfNeeded();
          },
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
