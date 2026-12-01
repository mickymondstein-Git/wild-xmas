/* Luftbrücke – Moderation: 2:00-Countdown, danach Anzahl pro Team eintippen */
import { mountLiveHost } from '../../js/core/live-game.js';

export default (el, ctx) => mountLiveHost(el, ctx, {
  intro: 'Alle Teams gleichzeitig, 2 Minuten. Countdown starten – nach „ZEIT!“ zählen und die Anzahl pro Team eintippen. Wer am meisten hat, gewinnt.',
  count: 'Smarties',
});
