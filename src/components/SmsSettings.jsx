import { useCallback, useEffect, useState } from 'react';
import { getSmsSettings } from '../lib/storage.js';
import { smsSentLabel, smsSummary } from '../lib/smsTemplate.js';

/** The gym's SMS settings from the server: { data, error, reload }. `data` is null until loaded. */
export function useSmsSettings(onUnauthorized) {
  const [state, setState] = useState({ data: null, error: '' });
  const reload = useCallback(() => {
    setState({ data: null, error: '' });
    getSmsSettings().then(
      (data) => setState({ data, error: '' }),
      (err) => (err.unauthorized ? onUnauthorized() : setState({ data: null, error: err.message })),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(reload, [reload]);
  return { ...state, reload };
}

// The card on the Settings page: what is sent and when, with a button to the form.
export default function SmsSettings({ onConfigure, onUnauthorized }) {
  const { data, error, reload } = useSmsSettings(onUnauthorized);

  return (
    <div className="card narrow">
      <h2>Text Message Configuration</h2>
      {!data && !error && <p className="muted small-text">Loading…</p>}
      {error && (
        <>
          <div className="alert error" role="alert">{error}</div>
          <button type="button" className="secondary" onClick={reload}>Try again</button>
        </>
      )}
      {data && (
        <>
          <dl className="facts">
            {smsSummary(data.settings).map(([label, value]) => <div key={label} className="sms-fact"><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <p><b>{smsSentLabel(data.sent.total)}</b></p>
          <button type="button" className="primary" onClick={onConfigure}>Configure</button>
        </>
      )}
    </div>
  );
}
