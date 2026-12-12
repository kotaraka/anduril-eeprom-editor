import { render } from 'preact';
import { App } from './app';
import './style.css';

declare const __SINGLE__: boolean;

render(<App />, document.getElementById('app')!);

if (!__SINGLE__ && 'serviceWorker' in navigator && location.protocol === 'https:') {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}
