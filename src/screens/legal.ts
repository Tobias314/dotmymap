import { button, h, header, toast } from '../ui/dom';
import { forgetOsmConsent, osmAllowed } from '../ui/osmConsent';
import { up } from '../ui/router';
import type { Screen } from './screen';

// Set at build time, see .env.example.
const name: string = import.meta.env.VITE_PROVIDER_NAME ?? '';
const address: string = import.meta.env.VITE_PROVIDER_ADDRESS ?? '';
const email: string = import.meta.env.VITE_PROVIDER_EMAIL ?? '';

const link = (text: string, href: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const p = (...children: (Node | string)[]) => h('p', {}, ...children);

export const legalScreen: Screen = (el) => {
  const withdraw = button('Withdraw OpenStreetMap permission', () => {
    forgetOsmConsent();
    withdraw.disabled = true;
    toast('Done. The app will ask again before loading the map.');
  });
  withdraw.disabled = !osmAllowed();

  el.append(
    header('Legal notice and privacy', () => up('/')),
    h(
      'div',
      { className: 'legal' },
      h('h2', {}, 'Legal notice (Impressum)'),
      ...(name
        ? [
            h('address', {}, [name, ...address.split(',').map((line) => line.trim())].filter(Boolean).join('\n')),
            ...(email ? [p('Email: ', h('a', { href: `mailto:${email}` }, email))] : []),
          ]
        : [p('No provider details were set for this copy of the app.')]),

      h('h2', {}, 'Privacy'),
      p('The provider named above is responsible for data processing in this app.'),
      h('h3', {}, 'What stays on your device'),
      p('Your photos, map names, calibration points and settings are stored only in this browser. Your live position is used to draw the dot and is not recorded; positions you save as calibration points are. None of this is sent to the provider. Delete a map in the app, or clear this site’s data in the browser, to remove it. The app uses no cookies, analytics or advertising.'),
      h('h3', {}, 'Hosting'),
      p(
        'The app is hosted on GitHub Pages (GitHub, Inc., USA). When it is loaded, GitHub receives your IP address and technical details of the request, and logs IP addresses for security. The provider has no access to these logs. The legal basis is the legitimate interest in offering the app securely (Art. 6(1)(f) GDPR). See ',
        link('GitHub’s privacy statement', 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement'),
        '.',
      ),
      h('h3', {}, 'OpenStreetMap'),
      p(
        'If you agree to use OpenStreetMap, for “Pick on map” or as the background of your photo, map images are loaded from servers of the OpenStreetMap Foundation (United Kingdom). It receives your IP address, browser details, this site’s address and the map area you view. The legal basis is your consent (Art. 6(1)(a) GDPR), which you can withdraw here at any time for the future. The app also works without it. See the ',
        link('foundation’s privacy policy', 'https://osmfoundation.org/wiki/Privacy_Policy'),
        '.',
      ),
      withdraw,
      h('h3', {}, 'Your rights'),
      p('Under the GDPR you can ask for access, correction, deletion, restriction and portability of your personal data, and object to processing based on legitimate interests. You can also complain to a data protection authority.'),

      h('h2', {}, 'Licences'),
      p('Map data © ', link('OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'), '. This app includes ', link('open-source software', './licenses.txt'), '.'),
    ),
  );
};
