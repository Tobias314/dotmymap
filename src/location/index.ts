import { gps } from './gps';
import { simulatedGps } from './simulated';
import type { LocationSource } from './types';

export const devMode = new URLSearchParams(location.search).get('dev') === '1';

export const locationSource: LocationSource = devMode ? simulatedGps : gps;

export * from './types';
