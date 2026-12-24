import { useState } from 'react';
import { sendReminder } from '../lib/storage.js';
import { formatDate, whatsappReminderLink } from '../lib/members.js';
import WhatsAppIcon from './WhatsAppIcon.jsx';
import SendSmsButton from './SendSmsButton.jsx';

// Shown on the card of a member whose plan has expired or runs out within 7 days: remind them on WhatsApp, by email or by text message.
// `compact` is just a "Send reminder" button with the choices in a pop-up (the member card).
export default function ExpiryReminder({ member, gymName, compact = false, label = 'Send reminder' }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState({ status: 'idle', error: '' }); // 'idle' | 'sending' | 'sent' | 'error'
  const link = whatsappReminderLink(member, gymName);
  const expired = member.status.key === 'expired';

  const sendEmail = async () => {
    setEmail({ status: 'sending', error: '' });
    try {
      await sendReminder(member.id);
      setEmail({ status: 'sent', error: '' });
    } catch (err) {
      setEmail({ status: 'error', error: err.message });
    }
  };

  return (
    <div className={compact ? 'mw-reminder' : `reminder${expired ? ' expired' : ''}`}>
      {compact ? (
        <button type="button" className="mw-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {label}
        </button>
      ) : (
        <div className="reminder-head">
          <span>Plan {expired ? 'expired' : 'expires'} on {formatDate(member.expiryDate)}</span>
          <button type="button" className="primary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            🔔 Reminder
          </button>
        </div>
      )}

      {open && (
        <div className={compact ? 'reminder mw-pop' : 'reminder-options'}>
          <div className="form-actions">
            {link && (
              <a className="wa-option" href={link} target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon /> WhatsApp
              </a>
            )}
            <button
              type="button"
              className="secondary"
              onClick={sendEmail}
              disabled={!member.email || email.status === 'sending' || email.status === 'sent'}
            >
              {email.status === 'sending' ? 'Sending…' : '✉️ Email'}
            </button>
            <SendSmsButton member={member} />
          </div>
          {!member.email && <p className="muted">No email saved for this member. Add one with Edit details.</p>}
          {email.status === 'sent' && <div className="alert success" role="status">Email sent successfully</div>}
          {email.status === 'error' && <div className="alert error" role="alert">{email.error}</div>}
        </div>
      )}
    </div>
  );
}
