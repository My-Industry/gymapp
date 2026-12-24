import { useState } from 'react';
import { sendTestSms } from '../lib/storage.js';
import { formatPhone } from '../lib/members.js';

// The "Text message" choice under Reminder: an SMS from the owner's own phone (httpSMS). The server builds the text.
export default function SendSmsButton({ member }) {
  const [sms, setSms] = useState({ status: 'idle', error: '' }); // 'idle' | 'sending' | 'sent' | 'error'

  const send = async () => {
    if (!window.confirm(`Send SMS to ${member.name} (${formatPhone(member.phone)})?`)) return;
    setSms({ status: 'sending', error: '' });
    try {
      await sendTestSms(member.id);
      setSms({ status: 'sent', error: '' });
    } catch (err) {
      setSms({ status: 'error', error: err.message });
    }
  };

  return (
    <>
      <button type="button" className="secondary" onClick={send} disabled={sms.status === 'sending'}>
        {sms.status === 'sending' ? 'Sending…' : '📱 Text message'}
      </button>
      {sms.status === 'sent' && <div className="alert success" role="status">Sent to phone</div>}
      {sms.status === 'error' && <div className="alert error" role="alert">{sms.error}</div>}
    </>
  );
}
