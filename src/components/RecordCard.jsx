import { calculateBmi, formatDate, formatPhone } from '../lib/members.js';
import { shownTag } from '../lib/monthly.js';
import { inr } from './HistoryTable.jsx';

// Read-only card for a monthly record whose member has since been deleted.
export default function RecordCard({ row, onBack }) {
  return (
    <section className="card member-detail">
      <button className="link back" onClick={onBack}>← Back to monthly records</button>
      <div className="detail-head">
        <div>
          <h2>{row.name}</h2>
          <span className="mono muted">{row.id}</span>
        </div>
        <span className={`badge tag-${String(shownTag(row)).toLowerCase()}`}>{shownTag(row)}</span>
      </div>
      <p className="muted">This member is no longer registered. These are the details saved for {row.month}.</p>
      <dl className="facts">
        <dt>Phone</dt><dd className="mono">{formatPhone(row.phone)}</dd>
        <dt>Package</dt><dd>{row.gymPackage || '—'}</dd>
        <dt>Duration</dt><dd>{row.plan}</dd>
        <dt>Fee paid</dt><dd>{row.fee ? inr.format(row.fee) : '—'}</dd>
        <dt>Start date</dt><dd>{formatDate(row.startDate)}</dd>
        <dt>Expiry date</dt><dd>{formatDate(row.expiryDate)}</dd>
        <dt>Weight</dt><dd>{row.weightKg ? `${row.weightKg} kg` : '—'}</dd>
        <dt>Height</dt><dd>{row.heightCm ? `${row.heightCm} cm` : '—'}</dd>
        <dt>BMI</dt><dd>{calculateBmi(row.weightKg, row.heightCm) ?? '—'}</dd>
      </dl>
    </section>
  );
}
