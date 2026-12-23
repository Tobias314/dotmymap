import type { Vec } from '../geo/local';
import type { Fix } from '../location';
import type { Size } from './viewport';

/** What the navigation screen needs from a view, whether it shows only the photo or OpenStreetMap too. */
export interface NavView {
  readonly el: HTMLElement;
  /** True if the view ends at the photo's edges, so positions beyond it can't be shown. */
  readonly photoOnly: boolean;
  setFix(fix: Fix, stale: boolean): void;
  /** Centers on a position, optionally zooming in if the view is far out. */
  center(fix: Fix, zoomIn: boolean): void;
  showAll(): void;
  setPhotoVisible(visible: boolean): void;
  destroy(): void;
}

export interface NavViewEvents {
  /** The user moved the view by hand. */
  onMove(): void;
  /** Where the position currently is on screen, which may be outside of `size`. */
  onDot(at: Vec, size: Size): void;
}
