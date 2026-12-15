import { calculateBmi, formatDate, formatPhone } from '../lib/members.js';
import { shownTag } from '../lib/monthly.js';

export const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

// The table of monthly records. Each row needs `month` set; showMonth adds a Month column.
// With onOpen, clicking a row (or pressing Enter on it) opens that member's card.
export default function HistoryTable({ rows, showMonth, emptyText = 'No records match.', onOpen }) {
  return (
    <div className="table-wrap">
      <table className="history-table">
        <thead>
          <tr>
            {showMonth && <th>Month</th>}
            <th>ID</th><th>Name</th><th>Package</th><th>Duration</th>
            <th>Start</th><th>Expiry</th><th className="num">Fee paid</th>
            <th className="num">Weight</th><th className="num">Height</th><th className="num">BMI</th><th>Tag</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={`${r.month}-${r.id}-${r.phone}`}
              {...(onOpen && {
                className: 'clickable',
                tabIndex: 0,
                onClick: () => onOpen(r),
                onKeyDown: (e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(r); }
                },
                'aria-label': `View details for ${r.name}`,
              })}
            >
              {showMonth && <td>{r.month}</td>}
              <td className="mono">{r.id}</td>
              <td>{r.name}<div className="muted small-text mono">{formatPhone(r.phone)}</div></td>
              <td>
                {r.gymPackage || '—'}
                {r.upgradedFrom && <div className="muted small-text">from {r.upgradedFrom}</div>}
              </td>
              <td>{r.plan}</td>
              <td>{formatDate(r.startDate)}</td>
              <td>{formatDate(r.expiryDate)}</td>
              <td className="num">{r.fee ? inr.format(r.fee) : '—'}</td>
              <td className="num">{r.weightKg ? `${r.weightKg} kg` : '—'}</td>
              <td className="num">{r.heightCm ? `${r.heightCm} cm` : '—'}</td>
              <td className="num">{calculateBmi(r.weightKg, r.heightCm) ?? '—'}</td>
              <td><span className={`badge tag-${String(shownTag(r)).toLowerCase()}`}>{shownTag(r)}</span></td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={showMonth ? 12 : 11} className="muted center">{emptyText}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
