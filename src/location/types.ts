import type { LatLon } from '../geo/local';

export interface Fix extends LatLon {
  /** Radius in metres. */
  accuracy: number;
  /** Milliseconds since the epoch. */
  time: number;
}

export type LocationProblem = 'denied' | 'unavailable' | 'unsupported';

export interface LocationSource {
  /** Starts watching and returns a function that stops it. */
  watch(onFix: (fix: Fix) => void, onProblem: (problem: LocationProblem) => void): () => void;
}

/** Above this many metres a fix is too rough to rely on. */
export const POOR_ACCURACY = 50;

export const PROBLEM_TEXT: Record<LocationProblem, string> = {
  denied: 'Location access is blocked. Allow it in the site settings (icon next to the address) and check that location is on in Android, then retry.',
  unavailable: 'No GPS signal yet. Make sure location is turned on and you have a clear view of the sky.',
  unsupported: 'This browser cannot provide your location. It needs a secure (HTTPS) page.',
};
