// Pieces shared by the wide and the phone member card.
import { formatDate } from '../lib/members.js';

const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

/** What the coloured tile says: [small label, big text, line underneath]. */
export function planTile(m) {
  const { key, daysLeft } = m.status;
  const date = formatDate(m.expiryDate);
  if (key === 'inactive') return ['Inactive', 'Left the gym', m.inactiveSince ? `Since ${formatDate(m.inactiveSince)}` : ''];
  if (key === 'expired') return ['Plan expired', `${days(-daysLeft)} ago`, `Ended ${date}`];
  if (key === 'expiring') {
    const when = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${days(daysLeft)}`;
    return ['Plan expires', when, `Ends ${date}`];
  }
  return ['Plan active', `${days(daysLeft)} left`, `Ends ${date}`];
}

/** The round photograph, or a camera (or `placeholder` text) to add one. */
export function Photo({ url, name, readOnly, onPick, placeholder }) {
  const picture = url
    ? <img src={url} alt={`Photograph of ${name}`} />
    : placeholder || (
      <svg viewBox="0 0 24 24" width="38%" height="38%" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
        <circle cx="12" cy="13" r="3.5" />
      </svg>
    );
  if (readOnly) return <div className="mw-photo">{picture}</div>;

  const pick = (e) => {
    const file = e.target.files?.[0];
    if (file?.type.startsWith('image/')) onPick(file);
    e.target.value = ''; // so the same file can be picked again
  };
  return (
    <label className="mw-photo pickable" title={url ? 'Change photograph' : 'Add photograph'}>
      {picture}
      <input type="file" accept="image/*" className="mw-file" onChange={pick} aria-label={url ? 'Change photograph' : 'Add photograph'} />
    </label>
  );
}
