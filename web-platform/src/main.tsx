import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

declare global {
  interface Window {
    __aladaSetSplashProgress?: (pct: number, label?: string) => void;
  }
}

const setSplashProgress = (pct: number, label?: string) => {
  window.__aladaSetSplashProgress?.(pct, label);
};

// Stage 2: React app mounted
setSplashProgress(76, 'Resurslar birikdirilýär');

// Dismiss progressive Splash smoothly once 100% ready
const markSplashDone = () => {
  document.documentElement.dataset.splashDone = '1';
  window.dispatchEvent(new Event('alada:splash-done'));
};

const dismissBootSplash = () => {
  const splash = document.getElementById('alada-boot-splash');
  if (!splash) {
    markSplashDone();
    return;
  }
  setSplashProgress(100, 'Taýýar');
  window.setTimeout(() => {
    splash.classList.add('is-hidden');
    window.setTimeout(() => {
      splash.remove();
      markSplashDone();
    }, 420);
  }, 240);
};

if (!document.getElementById('alada-boot-splash')) {
  markSplashDone();
} else if (document.readyState === 'complete') {
  window.setTimeout(dismissBootSplash, 550);
} else {
  window.addEventListener('load', () => window.setTimeout(dismissBootSplash, 450), { once: true });
  // Safety fallback in case a third-party font stalls on very slow connections
  window.setTimeout(dismissBootSplash, 3000);
}
