import { simulatedGps, type SimMode } from '../location/simulated';
import { pickOnOsm } from '../screens/osmPicker';
import { button, h } from './dom';

const MODES: Record<SimMode, string> = {
  ok: 'Working',
  denied: 'Permission denied',
  unavailable: 'No signal',
  unsupported: 'Unsupported',
};

/** Developer mode controls: drives the simulated GPS. Enabled with ?dev=1. */
export function mountDevPanel(): void {
  const number = (label: string, key: 'lat' | 'lon' | 'accuracy', step: string) => {
    const input = h('input', { type: 'number', step });
    input.onchange = () => {
      if (Number.isFinite(input.valueAsNumber)) simulatedGps.set({ [key]: input.valueAsNumber });
    };
    return { key, input, el: h('label', {}, label, input) };
  };
  const fields = [number('Latitude', 'lat', 'any'), number('Longitude', 'lon', 'any'), number('Accuracy (m)', 'accuracy', '1')];
  const step = h('input', { type: 'number', value: '20', min: '1' });
  const mode = h(
    'select',
    { onchange: () => simulatedGps.set({ mode: mode.value as SimMode }) },
    ...Object.entries(MODES).map(([value, label]) => h('option', { value }, label)),
  );

  const sync = () => {
    for (const f of fields) f.input.value = String(+simulatedGps.state[f.key].toFixed(7));
    mode.value = simulatedGps.state.mode;
  };
  const move = (east: number, north: number) => {
    const metres = step.valueAsNumber || 20;
    simulatedGps.move(east * metres, north * metres);
    sync();
  };

  const body = h(
    'div',
    { className: 'dev-body', hidden: true },
    ...fields.map((f) => f.el),
    h('label', {}, 'GPS state', mode),
    h('label', {}, 'Step (m)', step),
    h('div', { className: 'row' }, button('W', () => move(-1, 0)), button('N', () => move(0, 1)), button('S', () => move(0, -1)), button('E', () => move(1, 0))),
    button('Set on map', async () => {
      const p = await pickOnOsm('Simulated position', simulatedGps.state);
      if (p) simulatedGps.set(p);
      sync();
    }),
  );
  sync();
  document.body.append(h('aside', { className: 'dev' }, button('Simulated GPS', () => (body.hidden = !body.hidden)), body));
}
