import { useState } from 'react';
import { sendReminder } from '../lib/storage.js';
import { formatDate, whatsappReminderLink } from '../lib/members.js';
import WhatsAppIcon from './WhatsAppIcon.jsx';
import SendSmsButton from './SendSmsButton.jsx';

// Shown on the card of a member whose plan has expired or runs out within 7 days: remind them on WhatsApp or by email.
export default function ExpiryReminder({ member, gymName }) {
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
    <div className={`reminder${expired ? ' expired' : ''}`}>
      <div className="reminder-head">
        <span>Plan {expired ? 'expired' : 'expires'} on {formatDate(member.expiryDate)}</span>
        <div className="reminder-actions">
          <button type="button" className="primary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            🔔 Reminder
          </button>
          <SendSmsButton member={member} />
        </div>
      </div>

      {open && (
        <>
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
          </div>
          {!member.email && <p className="muted">No email saved for this member. Add one with Edit details.</p>}
          {email.status === 'sent' && <div className="alert success" role="status">Email sent successfully</div>}
          {email.status === 'error' && <div className="alert error" role="alert">{email.error}</div>}
        </>
      )}
    </div>
  );
}
