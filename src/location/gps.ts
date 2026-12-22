import type { LocationSource } from './types';

export const gps: LocationSource = {
  watch(onFix, onProblem) {
    if (!('geolocation' in navigator) || !window.isSecureContext) {
      onProblem('unsupported');
      return () => {};
    }
    let id: number | null = null;
    const start = () => {
      id ??= navigator.geolocation.watchPosition(
        ({ coords, timestamp }) =>
          onFix({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, time: timestamp }),
        (e) => onProblem(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
      );
    };
    const stop = () => {
      if (id !== null) navigator.geolocation.clearWatch(id);
      id = null;
    };
    // No background tracking: GPS is only on while the app is visible.
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  },
};
