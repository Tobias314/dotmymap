import { button, h } from '../ui/dom';
import { openOverlay } from '../ui/overlay';

const SEEN = 'dotmymap.tutorial-seen';

export const tutorialSeen = (): boolean => localStorage.getItem(SEEN) === '1';

const sheet = '<path class="sheet" d="M50 45l50-16 60 16 50-16v126l-50 16-60-16-50 16z"/><path class="trail" d="M66 140c30-8 22-50 52-52s34 34 74-30"/>';
const cross = (x: number, y: number, n: number) =>
  `<g transform="translate(${x} ${y})"><path class="cross" d="M-13 0h8M5 0h8M0-13v8M0 5v8"/><circle class="badge" cx="15" cy="-15" r="10"/><text x="15" y="-11">${n}</text></g>`;

const STEPS = [
  {
    title: 'Photograph a map',
    text: ['Take a photo of a trailhead board or paper map, or choose one from your gallery.', 'Hold the phone straight in front of it. Your photos stay on this device.'],
    art: `${sheet}<path class="frame" d="M30 40V16h26M204 16h26v24M230 160v24h-26M56 184H30v-24"/>`,
  },
  {
    title: 'Match a few points',
    text: ['Tap a spot on the photo, then say where it is: “I’m standing here” uses GPS, “Pick on map” uses OpenStreetMap.', 'You need at least 2 points, far apart. With 4 or more, the app can show you how accurate they are.'],
    art: `${sheet}${cross(80, 128, 1)}${cross(118, 88, 2)}${cross(180, 74, 3)}`,
  },
  {
    title: 'Follow your dot',
    text: ['Your live position appears on the photo, even without a connection. If you’re off the map, an arrow points towards you.', 'Your photo lies on top of OpenStreetMap. Tap “Photo” to hide or show it, and turn the map with two fingers.', 'When Chrome asks for your location, choose to allow it.'],
    art: `${sheet}<circle class="halo" cx="146" cy="99" r="30"/><circle class="dot" cx="146" cy="99" r="10"/>`,
  },
];

/** Shows the introduction. Resolves true if the user finished it, false if they skipped it. */
export async function showTutorial(finishLabel: string): Promise<boolean> {
  const finished = await openOverlay<boolean>((el, close) => {
    let step = 0;
    el.classList.add('tutorial');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'How DotMyMap works');

    const art = h('div', { className: 'art' });
    art.setAttribute('aria-hidden', 'true');
    const title = h('h2', { tabIndex: -1 });
    const text = h('div', { className: 'tutorial-text' });
    const progress = h('p', { className: 'progress' });
    const back = button('Back', () => show(step - 1));
    const next = button('', () => (step === STEPS.length - 1 ? close(true) : show(step + 1)), 'primary');

    const show = (to: number) => {
      step = to;
      const s = STEPS[step];
      art.innerHTML = `<svg viewBox="0 0 260 200">${s.art}</svg>`;
      title.textContent = s.title;
      text.replaceChildren(...s.text.map((t) => h('p', {}, t)));
      progress.textContent = `Step ${step + 1} of ${STEPS.length}`;
      back.hidden = step === 0;
      next.textContent = step === STEPS.length - 1 ? finishLabel : 'Next';
      // Moves screen readers to the new step.
      title.focus();
    };

    el.append(
      h('header', {}, progress, button('Skip', () => close(false))),
      h('div', { className: 'tutorial-body' }, art, title, text),
      h('div', { className: 'bottom row' }, back, next),
    );
    show(0);
  });
  // Leaving with the phone's back button counts as skipping.
  localStorage.setItem(SEEN, '1');
  return finished === true;
}
