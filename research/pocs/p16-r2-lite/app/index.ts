// The crypto polyfill must load before any module that may touch globalThis.crypto.
import './src/polyfills';
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
