import { t } from '../i18n';

export function showStartScreen(parent: HTMLElement, onPlay: () => void): void {
  const overlay = document.createElement('div');
  overlay.className = 'start-screen';
  const card = document.createElement('div');
  card.className = 'card';
  const title = document.createElement('h1');
  title.textContent = t('game.title');
  const tagline = document.createElement('p');
  tagline.textContent = t('game.tagline');
  const play = document.createElement('button');
  play.type = 'button';
  play.textContent = t('menu.play');
  const controls = document.createElement('p');
  controls.className = 'controls';
  controls.textContent = t('menu.controls');
  card.append(title, tagline, play, controls);
  overlay.append(card);
  parent.append(overlay);
  play.addEventListener('click', () => {
    overlay.remove();
    onPlay();
  });
  play.focus();
}

export function showFatal(parent: HTMLElement, message: string): void {
  const box = document.createElement('div');
  box.className = 'start-screen';
  const card = document.createElement('div');
  card.className = 'card';
  card.textContent = message;
  box.append(card);
  parent.append(box);
}
