/** Compatibilité navigateurs (cible : les cinq dernières années, Safari 15.2 compris) : petites aides pour des API récentes. */

/** `Object.hasOwn` (Safari 15.4, Chrome 93) avec repli pour les navigateurs plus anciens. */
export function hasOwn(obj: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** `AbortSignal.timeout` (Safari 16, Chrome 103) avec repli sur un AbortController et un minuteur. */
export function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
  // Le minuteur ne doit pas retenir un processus Node (tests) ; sans effet dans un navigateur.
  (id as { unref?: () => void }).unref?.();
  return ctrl.signal;
}

/** Constructeur AudioContext, y compris le préfixe `webkitAudioContext` des Safari anciens. Générique : ce module est aussi compilé côté serveur, sans les types DOM. */
export function audioContextCtor<T = new () => unknown>(g: object = globalThis): T | undefined {
  const w = g as { AudioContext?: T; webkitAudioContext?: T };
  return w.AudioContext ?? w.webkitAudioContext;
}

/** Vrai si le navigateur sait évaluer ce sélecteur CSS (ex. `:has(*)`). */
export function supportsSelector(selector: string, g: { CSS?: { supports?: (q: string) => boolean } } = globalThis as object): boolean {
  try {
    return g.CSS?.supports?.(`selector(${selector})`) ?? false;
  } catch {
    return false;
  }
}

/** Demande la permission de notification : promesse (moderne) ou rappel (Safari avant 15.4), jamais d'exception. */
export function requestNotificationPermission<P extends string>(
  api: { requestPermission: (cb?: (p: P) => void) => Promise<P> | undefined },
): Promise<P> {
  return new Promise((resolve, reject) => {
    try {
      const out = api.requestPermission((p) => resolve(p));
      if (out && typeof out.then === 'function') out.then(resolve, reject);
    } catch (e) {
      reject(e);
    }
  });
}
