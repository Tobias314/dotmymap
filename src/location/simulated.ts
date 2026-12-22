import { fromLocal, type LatLon } from '../geo/local';
import type { Fix, LocationProblem, LocationSource } from './types';

export type SimMode = 'ok' | LocationProblem;

export interface SimState extends LatLon {
  accuracy: number;
  mode: SimMode;
}

const KEY = 'dotmymap.sim';
const DEFAULT: SimState = { lat: 47.874, lon: 8.004, accuracy: 8, mode: 'ok' };

/** A fake GPS for developer mode. Its state survives reloads. */
class SimulatedGps implements LocationSource {
  state: SimState = load();
  private readonly listeners = new Set<() => void>();

  set(change: Partial<SimState>): void {
    this.state = { ...this.state, ...change };
    localStorage.setItem(KEY, JSON.stringify(this.state));
    this.listeners.forEach((l) => l());
  }

  /** Moves by metres east and north. */
  move(east: number, north: number): void {
    this.set(fromLocal(this.state, { x: east, y: north }));
  }

  watch(onFix: (fix: Fix) => void, onProblem: (problem: LocationProblem) => void): () => void {
    const emit = () => {
      const { mode, lat, lon, accuracy } = this.state;
      if (mode === 'ok') onFix({ lat, lon, accuracy, time: Date.now() });
      else onProblem(mode);
    };
    this.listeners.add(emit);
    const first = setTimeout(emit, 0);
    const timer = setInterval(emit, 1000);
    return () => {
      this.listeners.delete(emit);
      clearTimeout(first);
      clearInterval(timer);
    };
  }
}

function load(): SimState {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULT;
  }
}

export const simulatedGps = new SimulatedGps();
