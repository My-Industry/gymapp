import { useEffect, useRef } from 'react';
import { ANDROID_APK_SIZE, ANDROID_APK_URL } from '../lib/mobileApp.js';

// "Get mobile app", opened from the account menu: the Android download and how to install it.
export default function GetAppDialog({ onClose, reason = '' }) {
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal get-app" role="dialog" aria-modal="true" aria-labelledby="get-app-title">
        <div className="modal-head">
          <h2 id="get-app-title">Get mobile app</h2>
          <button ref={closeRef} className="secondary small" onClick={onClose}>Close</button>
        </div>
        {reason && <div className="alert success" role="status">{reason}</div>}
        {ANDROID_APK_URL ? (
          <>
            <p className="muted small-text">For Android phones. Sign in with the same username and password.</p>
            <a className="primary get-app-link" href={ANDROID_APK_URL} rel="noopener noreferrer">
              Download for Android (about {ANDROID_APK_SIZE})
            </a>
            <ol className="muted small-text">
              <li>Open this page on your Android phone and tap Download.</li>
              <li>Open the downloaded file.</li>
              <li>If your phone asks, allow installing apps from your browser, then tap Install.</li>
            </ol>
          </>
        ) : (
          <p className="muted small-text">The Android app isn’t ready to download yet. Please check back soon.</p>
        )}
        <p className="muted small-text">The iPhone app isn’t available yet.</p>
      </div>
    </div>
  );
}
