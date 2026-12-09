/** Les tests tournent en français quelle que soit la langue du système (jsdom annonce « en-US »). */
import { setLang } from './index';

setLang('fr', false);
