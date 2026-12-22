import { confirmDialog } from './dom';

const KEY = 'dotmymap.osm-allowed';

export const osmAllowed = (): boolean => localStorage.getItem(KEY) === '1';

export const forgetOsmConsent = (): void => localStorage.removeItem(KEY);

/** Asks once before anything is loaded from OpenStreetMap. */
export async function askForOsm(): Promise<boolean> {
  if (osmAllowed()) return true;
  const ok = await confirmDialog(
    'Load OpenStreetMap?',
    'The map comes from the OpenStreetMap Foundation’s servers. They receive your IP address and the map area you view, which can reveal roughly where you are. Your photo is not sent. You can undo this under “Legal notice and privacy”.',
    'Load map',
    'primary',
  );
  if (ok) localStorage.setItem(KEY, '1');
  return ok;
}
