import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { isSuperAdminPath } from './lib/superadmin.js';
import './styles.css';

// The owner's console (/superadmin/...) is a separate app: gyms never load its code.
const SuperAdminApp = lazy(() => import('./superadmin/SuperAdminApp.jsx'));
const owner = isSuperAdminPath(window.location.pathname);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {owner ? (
      <Suspense fallback={<div className="login-wrap"><p className="muted">Loading…</p></div>}>
        <SuperAdminApp />
      </Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
