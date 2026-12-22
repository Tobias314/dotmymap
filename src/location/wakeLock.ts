/**
 * Keeps the screen on until the returned function is called. The browser drops the
 * lock whenever the app is hidden, so it is requested again on return.
 */
export function keepAwake(onRefused: () => void): () => void {
  let lock: WakeLockSentinel | null = null;
  let released = false;
  let told = false;

  const refuse = () => {
    if (!told) onRefused();
    told = true;
  };
  const request = async () => {
    if (document.hidden || released) return;
    if (!('wakeLock' in navigator)) return refuse();
    try {
      const next = await navigator.wakeLock.request('screen');
      if (released) return void next.release();
      lock = next;
    } catch {
      // Typically battery saver. Being hidden in the meantime is not a refusal.
      if (!document.hidden && !released) refuse();
    }
  };
  document.addEventListener('visibilitychange', request);
  void request();

  return () => {
    released = true;
    document.removeEventListener('visibilitychange', request);
    void lock?.release();
  };
}
