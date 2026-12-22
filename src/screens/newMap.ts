import { decode, preparePhoto, render } from '../image/photo';
import { addMap } from '../storage/db';
import { button, h, header, toast } from '../ui/dom';
import { replace, up } from '../ui/router';
import type { Screen } from './screen';

export const newMapScreen: Screen = (el, scope) => {
  let bitmap: ImageBitmap | null = null;
  let turns = 0;
  const release = () => {
    bitmap?.close();
    bitmap = null;
  };
  scope.onLeave(release);

  const body = h('div', { className: 'import' });
  el.append(header('Add map', () => up('/')), body);

  const filePicker = (label: string, camera: boolean) => {
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
    if (camera) input.setAttribute('capture', 'environment');
    input.onchange = () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) void load(file);
    };
    return h('div', {}, input, button(label, () => input.click(), `big ${camera ? 'primary' : ''}`));
  };

  const choose = () =>
    body.replaceChildren(
      h('p', {}, 'Hold the phone parallel to the map and fill the frame. The straighter the photo, the more accurate your position.'),
      filePicker('Take photo', true),
      filePicker('Choose from gallery', false),
    );

  const load = async (file: File) => {
    body.replaceChildren(h('p', { className: 'busy' }, 'Loading photo…'));
    try {
      const decoded = await decode(file);
      release();
      bitmap = decoded;
      if (!scope.active) return release();
      turns = 0;
      preview();
    } catch {
      choose();
      toast('This photo could not be opened. Try a JPEG or PNG.');
    }
  };

  const preview = () => {
    const canvas = h('canvas', { className: 'preview' });
    const draw = () => bitmap && render(bitmap, turns, 1200, canvas);
    const rotate = (by: number) => {
      turns = (turns + by + 4) % 4;
      draw();
    };
    const name = h('input', {
      type: 'text',
      value: `Map ${new Date().toLocaleDateString()}`,
      maxLength: 80,
      onfocus: () => name.select(),
    });
    const save = button('Save and calibrate', () => void store(name.value.trim() || 'Map', save), 'primary big');
    draw();
    body.replaceChildren(
      h('div', { className: 'preview-box' }, canvas),
      h('div', { className: 'row' }, button('↺ Rotate left', () => rotate(3)), button('↻ Rotate right', () => rotate(1))),
      h('label', {}, 'Name', name),
      save,
    );
  };

  const store = async (name: string, save: HTMLButtonElement) => {
    if (!bitmap) return;
    save.disabled = true;
    save.textContent = 'Saving…';
    try {
      const { photo, thumbnail, width, height } = await preparePhoto(bitmap, turns);
      const id = crypto.randomUUID();
      await addMap({ id, name, created: Date.now(), width, height, points: [], thumbnail }, photo);
      // Asks the browser not to evict our data when the phone runs low on space.
      void navigator.storage?.persist?.();
      if (scope.active) replace(`/map/${id}/calibrate`);
    } catch (e) {
      console.error(e);
      save.disabled = false;
      save.textContent = 'Save and calibrate';
      toast('The map could not be saved. The phone may be out of storage.');
    }
  };

  choose();
};
