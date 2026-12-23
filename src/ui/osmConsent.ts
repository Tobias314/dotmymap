import { confirmDialog } from './dom';

const KEY = 'dotmymap.osm-allowed';

/** '1' if allowed, '0' if declined, missing if not asked yet. */
export const osmAllowed = (): boolean => localStorage.getItem(KEY) === '1';

/** Declining stops the app from asking by itself; using an OpenStreetMap feature asks again. */
export const osmDeclined = (): boolean => localStorage.getItem(KEY) === '0';

export const forgetOsmConsent = (): void => localStorage.removeItem(KEY);

/** Asks before anything is loaded from OpenStreetMap. */
export async function askForOsm(): Promise<boolean> {
  if (osmAllowed()) return true;
  const ok = await confirmDialog(
    'Load OpenStreetMap?',
    'The map comes from the OpenStreetMap Foundation’s servers. They receive your IP address and the map area you view, which can reveal roughly where you are. Your photo is not sent. You can undo this under “Legal notice and privacy”.',
    'Load map',
    'primary',
  );
  localStorage.setItem(KEY, ok ? '1' : '0');
  return ok;
}
