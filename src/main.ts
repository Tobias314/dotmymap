import { registerSW } from 'virtual:pwa-register';
import { devMode } from './location';
import { calibrateScreen } from './screens/calibrate';
import { legalScreen } from './screens/legal';
import { libraryScreen } from './screens/library';
import { navigateScreen } from './screens/navigate';
import { newMapScreen } from './screens/newMap';
import { ScreenScope, type Screen } from './screens/screen';
import './style.css';
import { h, toast } from './ui/dom';
import { mountDevPanel } from './ui/devPanel';
import { replace, startRouter } from './ui/router';

const routes: [RegExp, Screen][] = [
  [/^\/$/, libraryScreen],
  [/^\/new$/, newMapScreen],
  [/^\/legal$/, legalScreen],
  [/^\/map\/([\w-]+)$/, navigateScreen],
  [/^\/map\/([\w-]+)\/calibrate$/, calibrateScreen],
];

const app = document.getElementById('app')!;
let scope: ScreenScope | null = null;

startRouter(async (path) => {
  scope?.leave();
  const current = (scope = new ScreenScope());
  const el = h('main', {});
  app.replaceChildren(el);
  for (const [pattern, screen] of routes) {
    const match = pattern.exec(path);
    if (!match) continue;
    try {
      await screen(el, current, match[1] ?? '');
    } catch (e) {
      console.error(e);
      if (current.active) toast('Something went wrong. Your browser may be blocking storage for this site.');
    }
    return;
  }
  replace('/');
});

if (devMode) mountDevPanel();

const updateApp = registerSW({
  onNeedRefresh: () => toast('A new version is ready.', { label: 'Update', run: () => void updateApp(true) }, Infinity),
  onOfflineReady: () => {
    // On a first visit this would cover the tutorial, which already says so.
    if (!document.querySelector('.tutorial')) toast('Ready to use offline.');
  },
});
