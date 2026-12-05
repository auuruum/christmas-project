import { t, type StringKey } from '../i18n';
import type { Simulation } from '../sim/simulation';

/** Seconds a toast stays on screen. */
const TOAST_TIME = 3.2;

/**
 * Shard counter, goal list, interact prompt and short messages (PLAN §3.18). Reads the
 * simulation every frame; never changes it.
 */
export class GoalHud {
  private readonly root = el('div', 'goal-hud');
  private readonly shards = el('div', 'hud-shards');
  private readonly list = el('ol', 'hud-goals');
  private readonly prompt = el('div', 'hud-prompt');
  private readonly toasts = el('div', 'hud-toasts');
  private readonly meter = el('div', 'hud-grinch');
  private readonly meterFill = el('span');
  private readonly card = el('section', 'curse-card');
  private readonly rows = new Map<string, { li: HTMLElement; count: HTMLElement }>();
  private sim: Simulation | null = null;
  private lastKey = '';
  private unsubscribe: (() => void)[] = [];

  constructor(parent: HTMLElement) {
    this.shards.setAttribute('role', 'status');
    this.toasts.setAttribute('aria-live', 'polite');
    const goals = el('section', 'hud-goal-box');
    const title = el('h2');
    title.textContent = t('hud.goals');
    const meterLabel = el('strong');
    meterLabel.textContent = t('hud.grinch');
    const bar = el('div', 'hud-grinch-bar');
    bar.append(this.meterFill);
    this.meter.append(meterLabel, bar);
    this.meter.title = t('hud.grinchHint');
    this.meter.setAttribute('role', 'meter');
    this.meter.setAttribute('aria-label', t('hud.grinch'));
    this.meter.setAttribute('aria-valuemin', '0');
    this.meter.setAttribute('aria-valuemax', '100');
    goals.append(this.shards, this.meter, title, this.list);
    this.card.hidden = true;
    this.card.setAttribute('aria-live', 'assertive');
    this.root.append(goals, this.prompt, this.toasts, this.card);
    this.prompt.hidden = true;
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  attach(sim: Simulation): void {
    for (const off of this.unsubscribe) off();
    this.unsubscribe = messages(sim, (text) => {
      this.toast(text);
    });
    this.unsubscribe.push(
      sim.events.on('shake:peak', (e) => {
        const def = e.curse ? sim.rules.all().find((d) => d.id === e.curse) : undefined;
        if (def)
          this.showCard(def.day ? `#${def.day} ${t(def.name)}` : t(def.name), t(def.description));
      }),
    );
    this.card.hidden = true;
    this.sim = sim;
    this.list.replaceChildren();
    this.rows.clear();
    this.toasts.replaceChildren();
    this.lastKey = '';
    for (const e of sim.goals?.entries ?? []) {
      const li = el('li');
      li.dataset['goal'] = e.def.id;
      const name = el('strong');
      name.textContent = t(e.def.title);
      const count = el('span', 'hud-goal-count');
      const hint = el('p');
      hint.textContent = t(e.def.hint);
      li.append(name, count, hint);
      this.list.append(li);
      this.rows.set(e.def.id, { li, count });
    }
  }

  toast(text: string): void {
    const node = el('div', 'hud-toast');
    node.textContent = text;
    node.style.animationDuration = `${TOAST_TIME}s`;
    this.toasts.append(node);
    // Keep at most three; the oldest goes first.
    while (this.toasts.childElementCount > 3) this.toasts.firstElementChild?.remove();
    node.addEventListener('animationend', () => {
      node.remove();
    });
  }

  private showCard(name: string, description: string): void {
    const kicker = el('p', 'curse-card-kicker');
    kicker.textContent = t('hud.curseCard');
    const h = el('h2');
    h.textContent = name;
    const p = el('p');
    p.textContent = description;
    this.card.replaceChildren(kicker, h, p);
    this.card.hidden = false;
    // Restart the animation for a new card.
    this.card.classList.remove('show');
    this.card.getBoundingClientRect();
    this.card.classList.add('show');
  }

  update(): void {
    const sim = this.sim;
    const goals = sim?.goals;
    if (!sim || !goals) return;
    const m = Math.round(sim.shake.meter() * 100);
    const shaking = sim.shake.phase !== 'idle';
    const fill = shaking ? '100%' : `${m}%`;
    if (this.meterFill.style.width !== fill) {
      this.meterFill.style.width = fill;
      this.meter.setAttribute('aria-valuenow', String(shaking ? 100 : m));
    }
    this.meter.classList.toggle('shaking', shaking);
    const focus = sim.focus;
    const key = [
      goals.collected(),
      ...goals.entries.map((e) => `${e.status}:${e.runtime.progress().n}`),
      focus?.id ?? '',
    ].join('|');
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.shards.textContent = `✦ ${t('hud.shards', { n: goals.collected(), total: goals.total() })}`;
    for (const e of goals.entries) {
      const row = this.rows.get(e.def.id);
      if (!row) continue;
      row.li.hidden = e.status === 'locked';
      row.li.dataset['status'] = e.status;
      const p = e.runtime.progress();
      row.count.textContent =
        e.status === 'done' ? t('goal.done') : t('goal.progress', { n: p.n, total: p.total });
    }
    this.prompt.hidden = focus === null;
    if (focus) {
      const keyHint = el('kbd');
      keyHint.textContent = t('act.keyHint');
      this.prompt.replaceChildren(keyHint, document.createTextNode(` ${t(focus.verb)}`));
    }
  }
}

const SIZE_KEYS = ['bell.size0', 'bell.size1', 'bell.size2'] as const;
const SHAKE_MESSAGES: Record<string, StringKey> = {
  'presents-tumble': 'hud.presentsMoved',
  'bells-swap': 'hud.bellsSwapped',
  'elf-tumble': 'hud.elfTumble',
};

/** Short messages for what just happened; returns the unsubscribe functions. */
function messages(sim: Simulation, say: (text: string) => void): (() => void)[] {
  const ev = sim.events;
  return [
    ev.on('lamp:lit', (e) => {
      say(e.lit === e.total ? t('hud.starLit') : t('hud.lampLit', { n: e.lit, total: e.total }));
    }),
    ev.on('shard:spawned', () => {
      say(t('hud.shardAppeared'));
    }),
    ev.on('shard:collected', (e) => {
      say(t('hud.shardCollected', { n: e.count, total: e.total }));
    }),
    ev.on('present:pickup', (e) => {
      say(t('hud.presentPicked', { color: t(`present.${e.color}`) }));
    }),
    ev.on('present:delivered', () => {
      say(t('hud.presentDelivered'));
    }),
    ev.on('present:rejected', () => {
      say(t('hud.presentWrong'));
    }),
    ev.on('present:dropped', () => {
      say(t('hud.presentDropped'));
    }),
    ev.on('bell:rung', (e) => {
      const total = sim.goals?.sequence()?.state.order.length ?? 3;
      if (!e.correct) say(t('hud.bellWrong'));
      else if (e.step === total) say(t('hud.reindeerAwake'));
      else say(t('hud.bellRight', { n: e.step, total }));
    }),
    ev.on('shake:start', () => {
      say(t('hud.shake'));
    }),
    ev.on('shake:peak', (e) => {
      const key = SHAKE_MESSAGES[e.event ?? ''];
      if (key) say(t(key));
    }),
    ev.on('stone:read', (e) => {
      const order = e.order.map((s) => t(SIZE_KEYS[s] ?? 'bell.size0')).join(' → ');
      say(t('hud.stone', { order }));
    }),
  ];
}

function el(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}
