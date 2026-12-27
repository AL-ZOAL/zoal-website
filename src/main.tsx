import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './i18n';
import { initializeAnalytics } from './analytics';
import { watchGoogleTagManagerConsent } from './analytics/GoogleTagManager';
import { watchMetricoolConsent } from './analytics/Metricool';
import RouteErrorBoundary from './components/common/RouteErrorBoundary';

// Remove a browser's empty hash fragment without changing the current pathname/query.
// This is intentionally limited to an empty hash so real hash state is never touched.
if (typeof window !== 'undefined' && window.location.hash === '') {
  const url = window.location.href;
  if (url.endsWith('#')) {
    window.history.replaceState(window.history.state, document.title, url.slice(0, -1));
  }
}

// Defer non-critical startup analytics to run in browser idle time to optimize initial FCP/LCP.
// GTM configuration is resolved from the public server endpoint and remains blocked until consent.
// Metricool also stays blocked until analytics consent is stored.
if (typeof window !== 'undefined') {
  watchGoogleTagManagerConsent();
  watchMetricoolConsent();
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(() => initializeAnalytics());
  } else {
    setTimeout(() => initializeAnalytics(), 1000);
  }
}

// Attach the signed-in token to every same-origin API call. Several admin
// panels call admin endpoints directly, and without this they received 401.
if (typeof window !== 'undefined' && !(window as any).__zoalFetchPatched) {
  (window as any).__zoalFetchPatched = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const isApiCall = url.startsWith('/api/') || url.startsWith(`${window.location.origin}/api/`);
      if (isApiCall) {
        const requestHeaders = init?.headers ?? (typeof input === 'object' && 'headers' in (input as Request) ? (input as Request).headers : undefined);
        const headers = new Headers(requestHeaders as HeadersInit | undefined);
        if (!headers.has('Authorization')) {
          const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token');
          if (token) headers.set('Authorization', `Bearer ${token}`);
        }
        return nativeFetch(input, { ...(init || {}), headers });
      }
    } catch {
      // Fall through to the untouched request.
    }
    return nativeFetch(input, init);
  }) as typeof window.fetch;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouteErrorBoundary fallbackTitle="ZOAL">
      <App />
    </RouteErrorBoundary>
  </StrictMode>,
);
