import { useEffect, useState } from 'react';
import { saveSmsSettings } from '../lib/storage.js';
import {
  AFTER_DAYS_MAX, APP_NAME_MAX, BEFORE_DAYS_MAX, GYM_NAME_MAX, SMS_KINDS, fillSms, smsParts, smsSentRows, templateText,
} from '../lib/smsTemplate.js';
import { useSmsSettings } from './SmsSettings.jsx';

const EXAMPLE = { name: 'Ravi Kumar', expiryDate: '2026-12-22' };

/** A template with its {{placeholders}} highlighted. Read-only. */
const Template = ({ text }) => (
  <p className="sms-text">
    {text.split(/(\{\{[^}]+\}\})/).map((part, i) => (part.startsWith('{{') ? <mark key={i}>{part}</mark> : part))}
  </p>
);

// Opened from Settings: when to send, and the values that go into the fixed messages.
export default function SmsConfigPage({ gymName, onBack, onUnauthorized }) {
  const { data, error: loadError, reload } = useSmsSettings(onUnauthorized);
  const [form, setForm] = useState(null);
  const [blocker, setBlocker] = useState(''); // why the server wouldn't send automatically
  const [status, setStatus] = useState({ state: 'idle', error: '' }); // 'idle' | 'saving' | 'saved' | 'error'

  useEffect(() => {
    if (!data) return;
    setForm(data.settings);
    setBlocker(data.autoBlocker || '');
  }, [data]);

  // "Settings saved" goes away by itself; an error stays until something is changed.
  useEffect(() => {
    if (status.state !== 'saved') return undefined;
    const timer = setTimeout(() => setStatus({ state: 'idle', error: '' }), 4000);
    return () => clearTimeout(timer);
  }, [status.state]);

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setStatus({ state: 'idle', error: '' });
  };
  const setNumber = (key) => (e) => set(key, e.target.value === '' ? '' : Number(e.target.value));

  const save = async (e) => {
    e.preventDefault();
    setStatus({ state: 'saving', error: '' });
    try {
      const saved = await saveSmsSettings(form);
      setForm(saved.settings);
      setBlocker(saved.autoBlocker || '');
      setStatus({ state: 'saved', error: '' });
    } catch (err) {
      if (err.unauthorized) onUnauthorized();
      else setStatus({ state: 'error', error: err.message });
    }
  };

  return (
    <div>
      <button type="button" className="link back" onClick={onBack}>← Settings</button>
      <h2>Text Message Configuration</h2>

      {!form && !loadError && <p className="muted small-text">Loading…</p>}
      {loadError && (
        <div className="card">
          <div className="alert error" role="alert">{loadError}</div>
          <button type="button" className="secondary" onClick={reload}>Try again</button>
        </div>
      )}

      {form && data && (
        <form className="sms-page" onSubmit={save}>
          <div className="card form">
            <fieldset className="sms-group">
              <legend>Plan expiring soon: renew message</legend>
              <label className="check">
                <input type="checkbox" checked={form.autoBefore} onChange={(e) => set('autoBefore', e.target.checked)} />
                Send automatically
              </label>
              <label>
                Days before expiry
                <input type="number" min="1" max={BEFORE_DAYS_MAX} required value={form.beforeDays} onChange={setNumber('beforeDays')} />
              </label>
            </fieldset>

            <fieldset className="sms-group">
              <legend>Plan expired</legend>
              <label className="check">
                <input type="checkbox" checked={form.autoAfter} onChange={(e) => set('autoAfter', e.target.checked)} />
                Send automatically
              </label>
              <div className="row">
                <label>
                  How often
                  <select value={form.every} onChange={setNumber('every')}>
                    <option value={1}>Daily</option>
                    <option value={2}>Every other day</option>
                  </select>
                </label>
                <label>
                  Stop after (days)
                  <input type="number" min="1" max={AFTER_DAYS_MAX} required value={form.afterDays} onChange={setNumber('afterDays')} />
                </label>
              </div>
            </fieldset>

            <fieldset className="sms-group">
              <legend>Your values</legend>
              <label>
                <span><code>{'{{gym name}}'}</code></span>
                <input maxLength={GYM_NAME_MAX} placeholder={gymName} value={form.gymName} onChange={(e) => set('gymName', e.target.value)} />
              </label>
              <label>
                <span><code>{'{{gym app}}'}</code> (optional)</span>
                <input maxLength={APP_NAME_MAX} placeholder="Your gym app's name or link" value={form.appName} onChange={(e) => set('appName', e.target.value)} />
              </label>
              <p className="muted small-text"><code>{'{{name}}'}</code> and <code>{'{{date}}'}</code> (expiry date) and <code>{'{{when}}'}</code> (such as “expires in 2 days”) are filled in for each member.</p>
            </fieldset>

            <p className="muted small-text">Automatic messages go out once a day at about 10 am (India). Renewed and inactive members are left out.</p>
            {blocker && (form.autoBefore || form.autoAfter) && <p className="hint bad">{blocker}</p>}
          </div>

          <div className="card form">
            <p className="muted small-text">Same wording as the WhatsApp reminder. You change only the highlighted values.</p>
            {SMS_KINDS.map(({ key, label }) => {
              const example = fillSms(key, form, { member: EXAMPLE, gym: gymName, daysLeft: key === 'expired' ? -1 : Number(form.beforeDays) });
              const parts = smsParts(example);
              return (
                <section key={key} className="sms-template">
                  <h3>{label}</h3>
                  <Template text={templateText(key, form)} />
                  <p className="muted small-text">Counts as about {parts} SMS per member.</p>
                  <details>
                    <summary>Preview</summary>
                    <p className="sms-text">{example}</p>
                  </details>
                </section>
              );
            })}
          </div>

          <div className="card">
            <h3>Messages sent</h3>
            <dl className="facts">
              {smsSentRows(data.sent).map(([label, value]) => <div key={label} className="sms-fact"><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            <p className="muted small-text">One for each message to a member. A long message can use about 2 SMS.</p>
          </div>

          {/* Stays at the bottom of the screen, so Save never needs scrolling to. */}
          <div className="sms-savebar">
            {status.state === 'saved' && <div className="alert success" role="status">Settings saved.</div>}
            {status.state === 'error' && <div className="alert error" role="alert">{status.error}</div>}
            <button type="submit" className="primary" disabled={status.state === 'saving'}>{status.state === 'saving' ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
