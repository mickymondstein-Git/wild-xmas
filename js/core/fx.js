/* =====================================================================
   Wild Xmas – Show-Effekte für die TV-Ansichten der Spiele
   ---------------------------------------------------------------------
   freshIn(el, key): Wechselt der Inhalt (key), fliegt el mit Lichtkante
   neu ein (css/tv.css .fx-in) und ein Whoosh ertönt. Beim ersten Aufruf
   (TV lädt mitten im Spiel) bleibt es still.
   ===================================================================== */
import { play } from './sound.js';

export function freshIn(el, key, sound = 'whoosh') {
  if (!el) return false;
  const first = !('_fxKey' in el);
  if (el._fxKey === key) return false;
  el._fxKey = key;
  if (first || key == null || key === '') return false;
  el.classList.remove('fx-in');
  void el.offsetWidth;
  el.classList.add('fx-in');
  if (sound) play(sound);
  return true;
}
