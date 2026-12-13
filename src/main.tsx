import { render } from 'preact';
import { Capacitor } from '@capacitor/core';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './styles/app.css';
import { App } from './app';
import { getState } from './lib/store';
import { parseHash } from './router';

document.documentElement.dataset.theme = getState().settings.theme;

if (Capacitor.isNativePlatform()) {
  // Android back button: go back in the app, exit from a root tab.
  import('@capacitor/app').then(({ App: CapApp }) => {
    CapApp.addListener('backButton', () => {
      if (document.querySelector('.scrim')) {
        (document.querySelector('.scrim [aria-label="Fermer"]') as HTMLElement | null)?.click();
        return;
      }
      const { parts } = parseHash();
      if (parts.length <= 1 && (parts[0] || 'pick') === 'pick') CapApp.exitApp();
      else if (parts.length <= 1) location.hash = '#/pick';
      else history.back();
    });
  });
}

render(<App />, document.getElementById('app')!);
