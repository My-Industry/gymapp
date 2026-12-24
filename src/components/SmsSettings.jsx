import { useEffect, useState } from 'react';
import { getSmsTemplates, saveSmsTemplates } from '../lib/storage.js';
import {
  AFTER_DAYS_MAX, SMS_DEFAULT, SMS_FIELDS, SMS_KINDS, SMS_MAX, fillSms, unknownField,
} from '../lib/smsTemplate.js';

const EXAMPLE = { name: 'Ravi Kumar', id: 'GYM-007', expiryDate: '2026-12-22' };

// Settings card: what the "Send SMS" button on a member's page sends.
export default function SmsSettings({ gymName, onUnauthorized }) {
  const [templates, setTemplates] = useState(null); // null until loaded
  const [autoBlocker, setAutoBlocker] = useState(''); // why the server wouldn't send automatically
  const [status, setStatus] = useState({ state: 'loading', error: '' }); // 'loading' | 'idle' | 'saving' | 'saved' | 'error'

  const fail = (err) => {
    if (err.unauthorized) onUnauthorized();
    else setStatus({ state: 'error', error: err.message });
  };

  const load = () => {
    setStatus({ state: 'loading', error: '' });
    getSmsTemplates().then((data) => {
      setTemplates(data.templates);
      setAutoBlocker(data.autoBlocker || '');
      setStatus({ state: 'idle', error: '' });
    }, fail);
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (key, value) => {
    setTemplates((t) => ({ ...t, [key]: value }));
    setStatus({ state: 'idle', error: '' });
  };

  const save = async (e) => {
    e.preventDefault();
    setStatus({ state: 'saving', error: '' });
    try {
      setTemplates((await saveSmsTemplates(templates)).templates);
      setStatus({ state: 'saved', error: '' });
    } catch (err) {
      fail(err);
    }
  };

  return (
    <div className="card narrow">
      <h2>Text message (SMS)</h2>
      <p className="muted small-text">
        What <b>Send SMS</b> on a member's page sends. You can use {SMS_FIELDS.map((f) => <span key={f}><code>{`{${f}}`}</code> </span>)}
        (<code>{'{date}'}</code> is the plan's expiry date). An empty box sends “{SMS_DEFAULT}”.
      </p>

      {!templates && status.state === 'loading' && <p className="muted small-text">Loading…</p>}
      {status.state === 'error' && <div className="alert error" role="alert">{status.error}</div>}
      {!templates && status.state === 'error' && <button type="button" className="secondary" onClick={load}>Try again</button>}

      {templates && (
        <form className="form sms-form" onSubmit={save}>
          {SMS_KINDS.map(({ key, label, sample }) => {
            const bad = unknownField(templates[key]);
            return (
              <div key={key} className="sms-template">
                <label>
                  {label}
                  <textarea
                    rows={3}
                    maxLength={SMS_MAX}
                    placeholder={SMS_DEFAULT}
                    value={templates[key]}
                    onChange={(e) => change(key, e.target.value)}
                  />
                </label>
                <div className="sms-meta">
                  <span className="muted">{templates[key].length}/{SMS_MAX}</span>
                  <button type="button" className="link" onClick={() => change(key, sample)}>Use sample text</button>
                </div>
                {bad
                  ? <p className="hint bad">{bad} isn't a field you can use.</p>
                  : <p className="sms-preview"><span className="muted">Preview:</span> {fillSms(templates[key], { member: EXAMPLE, gym: gymName })}</p>}
              </div>
            );
          })}
          <p className="muted small-text">A long message is billed by your mobile plan as more than one SMS (over 160 characters, or 70 with emoji or Hindi).</p>
          <fieldset className="sms-auto">
            <legend>Send automatically</legend>
            <label className="check">
              <input type="checkbox" checked={templates.autoBefore} onChange={(e) => change('autoBefore', e.target.checked)} />
              The day before a plan expires
            </label>
            <label className="check">
              <input type="checkbox" checked={templates.autoAfter} onChange={(e) => change('autoAfter', e.target.checked)} />
              Every day after a plan has expired
            </label>
            {templates.autoAfter && (
              <label>
                Stop after this many days
                <input type="number" min="1" max={AFTER_DAYS_MAX} required value={templates.afterDays} onChange={(e) => change('afterDays', e.target.value === '' ? '' : Number(e.target.value))} />
              </label>
            )}
            <p className="muted small-text">Sent once a day at about 10 am (India). Renewed and inactive members are left out. Each SMS is charged by your mobile plan.</p>
            {autoBlocker && (templates.autoBefore || templates.autoAfter) && <p className="hint bad">{autoBlocker}</p>}
          </fieldset>
          {status.state === 'saved' && <div className="alert success" role="status">Settings saved.</div>}
          <div className="form-actions">
            <button type="submit" className="primary" disabled={status.state === 'saving' || SMS_KINDS.some((k) => unknownField(templates[k.key]))}>
              {status.state === 'saving' ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
