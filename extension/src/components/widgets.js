import { computeAndRenderAlignment, clearAlignmentGuides } from '../utils/align.js';

export class WidgetsController {
  constructor({ getSettings, updateSettings }) {
    this.getSettings = getSettings;
    this.updateSettings = updateSettings;
    this.layerEl = document.getElementById('widgets-layer');
  }

  init() {
    this.render();
  }

  async addWidget(type, atPos = null) {
    const existing = this.getSettings().widgets || [];
    const offset = existing.length * 22;
    const x = atPos ? Math.round(atPos.x - window.innerWidth / 2) : 280 + offset;
    const y = atPos ? Math.round(atPos.y - window.innerHeight / 2) : -40 + offset;

    const defaults = {
      todo: {
        title: '✓ 今日待办',
        data: { items: [{ id: `t-${Date.now()}`, text: '整理新标签页布局', done: false }] },
      },
      note: {
        title: '✎ 随手便签',
        data: { text: '' },
      },
      countdown: {
        title: '⏳ 倒数日',
        data: { targetDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) },
      },
    };

    const meta = defaults[type] || defaults.note;
    const widget = {
      id: `wg-${Date.now()}`,
      type,
      title: meta.title,
      x,
      y,
      data: meta.data,
    };

    await this.updateSettings((draft) => {
      if (!Array.isArray(draft.widgets)) draft.widgets = [];
      draft.widgets.push(widget);
    });
    this.render();
    return widget;
  }

  async deleteWidget(id) {
    await this.updateSettings((draft) => {
      draft.widgets = (draft.widgets || []).filter((w) => w.id !== id);
    });
    this.render();
  }

  attachWidgetDrag(handleEl, cardEl, widget) {
    handleEl.addEventListener('dragstart', (e) => e.preventDefault());
    handleEl.addEventListener('pointerdown', (downEvent) => {
      if (downEvent.button !== 0 || downEvent.target.closest('button, input')) return;
      downEvent.preventDefault();
      downEvent.stopPropagation();

      const startX = downEvent.clientX;
      const startY = downEvent.clientY;
      const origRect = cardEl.getBoundingClientRect();
      const origX = Number(widget.x || 0);
      const origY = Number(widget.y || 0);
      let lastX = origX;
      let lastY = origY;
      let finished = false;
      cardEl.classList.add('dragging-widget');

      const onMove = (e) => {
        if (finished) return;
        if ((e.buttons & 1) === 0) {
          onUp();
          return;
        }
        const rawDx = e.clientX - startX;
        const rawDy = e.clientY - startY;
        const candidateRect = {
          left: origRect.left + rawDx,
          right: origRect.right + rawDx,
          top: origRect.top + rawDy,
          bottom: origRect.bottom + rawDy,
          width: origRect.width,
          height: origRect.height,
        };
        const snap = computeAndRenderAlignment(candidateRect, 'panel', [cardEl]);
        lastX = Math.round(origX + rawDx + snap.dx);
        lastY = Math.round(origY + rawDy + snap.dy);
        cardEl.style.setProperty('--w-x', `${lastX}px`);
        cardEl.style.setProperty('--w-y', `${lastY}px`);
      };

      const cleanup = () => {
        cardEl.classList.remove('dragging-widget');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('blur', onCancel);
        clearAlignmentGuides();
      };

      const onUp = () => {
        if (finished) return;
        finished = true;
        cleanup();
        this.updateSettings((draft) => {
          const target = (draft.widgets || []).find((w) => w.id === widget.id);
          if (target) {
            target.x = lastX;
            target.y = lastY;
          }
        });
      };

      const onCancel = () => {
        if (finished) return;
        finished = true;
        cleanup();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('blur', onCancel);
    });
  }

  render() {
    const widgets = this.getSettings().widgets || [];
    this.layerEl.innerHTML = '';

    for (const w of widgets) {
      const card = document.createElement('section');
      card.className = 'glass-widget glass-surface';
      card.dataset.widgetId = w.id;
      card.style.setProperty('--w-x', `${w.x || 0}px`);
      card.style.setProperty('--w-y', `${w.y || 0}px`);

      const header = document.createElement('div');
      header.className = 'widget-header';
      header.title = '按住拖动小标签 · 双击标题可重命名';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'widget-title-text';
      titleSpan.textContent = w.title || '小标签';

      const beginRename = () => {
        const titleInput = document.createElement('input');
        titleInput.type = 'text';
        titleInput.className = 'widget-title-input';
        titleInput.value = w.title || '';
        const commit = () => {
          const nextTitle = titleInput.value.trim() || '小标签';
          w.title = nextTitle;
          titleSpan.textContent = nextTitle;
          titleInput.replaceWith(titleSpan);
          this.updateSettings((draft) => {
            const target = (draft.widgets || []).find((x) => x.id === w.id);
            if (target) target.title = nextTitle;
          });
        };
        titleInput.addEventListener('blur', commit);
        titleInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            titleInput.blur();
          } else if (e.key === 'Escape') {
            titleInput.value = w.title || '小标签';
            titleInput.blur();
          }
        });
        titleSpan.replaceWith(titleInput);
        titleInput.focus();
        titleInput.select();
      };

      titleSpan.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        beginRename();
      });

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'widget-close-btn';
      renameBtn.textContent = '✎';
      renameBtn.title = '重命名标题';
      renameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        beginRename();
      });

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'widget-close-btn';
      closeBtn.textContent = '✕';
      closeBtn.title = '移除小标签';
      closeBtn.addEventListener('click', () => this.deleteWidget(w.id));

      header.append(titleSpan, renameBtn, closeBtn);
      this.attachWidgetDrag(header, card, w);
      card.appendChild(header);

      if (w.type === 'note') {
        const area = document.createElement('textarea');
        area.className = 'widget-note-area';
        area.placeholder = '记点什么...';
        area.value = w.data?.text || '';
        area.addEventListener('input', () => {
          this.updateSettings((draft) => {
            const target = (draft.widgets || []).find((x) => x.id === w.id);
            if (target) {
              target.data = { ...(target.data || {}), text: area.value };
            }
          });
        });
        card.appendChild(area);
      } else if (w.type === 'todo') {
        const listEl = document.createElement('div');
        listEl.className = 'widget-todo-list';
        const items = w.data?.items || [];

        for (const it of items) {
          const row = document.createElement('div');
          row.className = `widget-todo-item${it.done ? ' done' : ''}`;

          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = Boolean(it.done);
          cb.addEventListener('change', async () => {
            await this.updateSettings((draft) => {
              const target = (draft.widgets || []).find((x) => x.id === w.id);
              const found = target?.data?.items?.find((x) => x.id === it.id);
              if (found) found.done = cb.checked;
            });
            this.render();
          });

          const text = document.createElement('span');
          text.textContent = it.text;

          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'widget-todo-del';
          del.textContent = '✕';
          del.addEventListener('click', async () => {
            await this.updateSettings((draft) => {
              const target = (draft.widgets || []).find((x) => x.id === w.id);
              if (target?.data?.items) {
                target.data.items = target.data.items.filter((x) => x.id !== it.id);
              }
            });
            this.render();
          });

          row.append(cb, text, del);
          listEl.appendChild(row);
        }

        const form = document.createElement('form');
        form.className = 'widget-todo-form';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = '回车添加待办...';
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const val = inp.value.trim();
          if (!val) return;
          await this.updateSettings((draft) => {
            const target = (draft.widgets || []).find((x) => x.id === w.id);
            if (target) {
              if (!target.data) target.data = { items: [] };
              if (!Array.isArray(target.data.items)) target.data.items = [];
              target.data.items.push({ id: `t-${Date.now()}`, text: val, done: false });
            }
          });
          this.render();
        });
        form.appendChild(inp);
        card.append(listEl, form);
      } else if (w.type === 'countdown') {
        const main = document.createElement('div');
        main.className = 'widget-countdown-main';

        const targetDateStr = w.data?.targetDate || new Date().toISOString().slice(0, 10);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const targetDate = new Date(`${targetDateStr}T00:00:00`);
        const diffDays = Math.round((targetDate.getTime() - today.getTime()) / 86400000);

        const daysEl = document.createElement('div');
        daysEl.className = 'widget-countdown-days';
        daysEl.textContent =
          diffDays > 0 ? `D-${diffDays}` : diffDays === 0 ? 'TODAY' : `D+${Math.abs(diffDays)}`;

        const dateInput = document.createElement('input');
        dateInput.type = 'date';
        dateInput.className = 'widget-countdown-date';
        dateInput.value = targetDateStr;
        dateInput.addEventListener('change', async () => {
          await this.updateSettings((draft) => {
            const target = (draft.widgets || []).find((x) => x.id === w.id);
            if (target) {
              target.data = { ...(target.data || {}), targetDate: dateInput.value };
            }
          });
          this.render();
        });

        main.append(daysEl, dateInput);
        card.appendChild(main);
      }

      this.layerEl.appendChild(card);
    }
  }
}
