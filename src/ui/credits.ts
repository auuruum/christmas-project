import './credits.css';
import { DISRUPTIONS } from '../disruptions';
import { t } from '../i18n';
import { el } from './dom';

const SPEED = 0.085; // screen heights per second
const HOLD = 5;
const FADE = 1.2;

export class Credits {
  readonly root = el('div', 'credits');
  private readonly roll = el('div', 'credits-roll');
  private readonly authors = this.block(t('credits.createdBy'), [], 'credits-names');
  private readonly last = el('section', 'credits-last');
  private time = 0;

  constructor(private readonly reducedMotion: boolean) {
    this.root.hidden = true;
    if (reducedMotion) {
      this.root.classList.add('credits-static');
      this.root.tabIndex = 0;
    }
    const head = el('section', 'credits-head');
    head.append(this.line('h2', t('game.title')), this.line('p', t('credits.tagline')));
    for (const [login, name] of [
      ['auuruum', t('credits.auuruum')],
      ['crastinator', t('credits.crastinator')],
    ] as const) {
      const link = el('a');
      link.textContent = name;
      link.href = `https://github.com/${login}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = t('credits.profile', { name });
      link.setAttribute('aria-label', link.title);
      this.authors.append(link);
    }
    const curses = this.block(t('credits.disruptions'), []);
    const list = el('ul');
    for (const d of DISRUPTIONS) {
      if (d.kind === 'disruption') list.append(this.line('li', t(d.name)));
    }
    curses.append(list);
    this.last.append(this.line('h2', t('credits.thanks')), this.line('p', t('credits.wishes')));
    this.roll.append(
      head,
      this.authors,
      curses,
      this.block(t('credits.sounds'), [t('credits.soundAuthors')]),
      this.block(t('credits.tools'), [t('credits.software')]),
      this.line('p', t('credits.challenge')),
      this.last,
    );
    this.root.append(this.roll);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(): void {
    this.time = 0;
    this.root.hidden = false;
    this.root.scrollTop = 0;
    if (this.reducedMotion) this.root.focus();
    else this.update(0);
  }

  hide(): void {
    this.root.hidden = true;
  }

  seek(time: number): void {
    this.time = Math.max(this.time, time);
  }

  /** True once the last card has been held. */
  update(dt: number): boolean {
    const h = this.root.clientHeight;
    if (!h) return false;
    if (this.reducedMotion) {
      // Manual scrolling: going back to read a name cancels the countdown.
      const remaining = this.root.scrollHeight - h - this.root.scrollTop;
      this.time = remaining <= 1 ? this.time + dt : 0;
      return this.time >= HOLD;
    }
    this.time += dt;
    // Hold the profile links still in the middle so a tap cannot land on the wrong author.
    const speed = SPEED * h;
    const centerAt = (section: HTMLElement) =>
      (section.offsetTop + section.offsetHeight / 2 + h / 2) / speed;
    const pause = Math.min(HOLD, Math.max(0, this.time - centerAt(this.authors)));
    const end = centerAt(this.last);
    const y = h - Math.min(end, this.time - pause) * speed;
    this.roll.style.transform = `translateY(${y.toFixed(2)}px)`;
    const left = end + pause + HOLD + FADE - this.time;
    this.root.style.opacity = Math.max(0, Math.min(1, this.time / FADE, left / FADE)).toFixed(3);
    return left <= 0;
  }

  private line(tag: 'h2' | 'h3' | 'p' | 'li', text: string): HTMLElement {
    const node = el(tag);
    node.textContent = text;
    return node;
  }

  private block(title: string, lines: string[], className = ''): HTMLElement {
    const node = el('section', className);
    node.append(this.line('h3', title), ...lines.map((l) => this.line('p', l)));
    return node;
  }
}
