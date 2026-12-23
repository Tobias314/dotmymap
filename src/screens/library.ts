import { deleteMap, listMaps, saveMap, type SavedMap } from '../storage/db';
import { button, confirmDialog, h, header, promptDialog, toast } from '../ui/dom';
import { go } from '../ui/router';
import type { Screen } from './screen';
import { showTutorial, tutorialSeen } from './tutorial';

export const libraryScreen: Screen = async (el, scope) => {
  const list = h('div', { className: 'list' });
  el.append(
    header('DotMyMap', null),
    list,
    h(
      'div',
      { className: 'bottom' },
      button('Add map', () => go('/new'), 'primary big'),
      h(
        'nav',
        { className: 'links' },
        h('button', { type: 'button', onclick: () => void showTutorial('Done') }, 'How it works'),
        h('a', { href: '#/legal' }, 'Legal notice and privacy'),
      ),
    ),
  );

  const urls: string[] = [];
  const release = () => urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  scope.onLeave(release);

  const refresh = async () => {
    const maps = await listMaps();
    if (!scope.active) return maps;
    release();
    list.replaceChildren(
      ...(maps.length
        ? maps.map(card)
        : [
            h(
              'div',
              { className: 'empty' },
              h('h2', {}, 'See yourself on any map'),
              h('p', {}, 'Photograph a trailhead board or paper map, match a few points, and your position appears on it as a dot.'),
              h('p', {}, 'Photos and positions stay on this phone.'),
            ),
          ]),
    );
    return maps;
  };

  const card = (map: SavedMap) => {
    const src = URL.createObjectURL(map.thumbnail);
    urls.push(src);
    const ready = map.points.length >= 2;
    const open = () => go(ready ? `/map/${map.id}` : `/map/${map.id}/calibrate`);
    return h(
      'article',
      { className: 'card' },
      h(
        'button',
        { type: 'button', className: 'open', onclick: open },
        h('img', { src, alt: '' }),
        h(
          'span',
          {},
          h('strong', {}, map.name),
          h('small', {}, `${ready ? `${map.points.length} points` : 'Not calibrated yet'} · ${new Date(map.created).toLocaleDateString()}`),
        ),
      ),
      h(
        'div',
        { className: 'row' },
        button('Rename', async () => {
          const name = await promptDialog('Rename map', map.name);
          if (!name) return;
          await saveMap({ ...map, name });
          await refresh();
        }),
        button('Calibrate', () => go(`/map/${map.id}/calibrate`)),
        button(
          'Delete',
          async () => {
            if (!(await confirmDialog('Delete map?', `“${map.name}” and its photo will be removed from this phone.`, 'Delete'))) return;
            await deleteMap(map.id);
            toast('Map deleted');
            await refresh();
          },
          'danger-text',
        ),
      ),
    );
  };

  const maps = await refresh();
  // Anyone who already has maps knows how it works.
  if (scope.active && !maps.length && !tutorialSeen() && (await showTutorial('Add your first map'))) go('/new');
};
