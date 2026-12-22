// Numbers for the Home page. Pure logic (no React, no network).
// Money is deliberately NOT computed here: the Home page can be on screen in front of
// members, so fees and revenue live inside the app, not on the first screen.

import { DEFAULT_PACKAGE, PLAN_NAMES, isListedMember, memberStatus, todayISO } from './members.js';

/** "2026-11" for an ISO date, and the month before it. */
const monthKey = (iso) => String(iso ?? '').slice(0, 7);
function previousMonthKey(iso) {
  const [y, m] = monthKey(iso).split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** The month a member joined the gym: when the record was created, else the plan's start date. */
const joinedMonth = (member) => monthKey(member.createdAt || member.startDate);

function countBy(list, keyOf) {
  const out = new Map();
  for (const item of list) {
    const key = keyOf(item);
    out.set(key, (out.get(key) || 0) + 1);
  }
  return [...out].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

/**
 * Everything the Home page shows.
 *  - counts: members listed on the Members page, split by plan status
 *  - attention: who needs a nudge, most urgent first (expiring soonest, then expired longest ago)
 *  - joined: new members this month vs last month
 *  - byPackage / byPlan: running plans (not expired), biggest group first
 */
export function dashboardStats(members, today = todayISO()) {
  const listed = members
    .filter((m) => !m.inactive && isListedMember(m, today)) // people who left are not counted
    .map((m) => ({ ...m, status: memberStatus(m, today) }));
  const running = listed.filter((m) => m.status.key !== 'expired');

  const attention = listed
    .filter((m) => m.status.key !== 'active')
    .sort((a, b) => {
      // Expiring (0..7 days left) first, soonest first; then expired, most recent first.
      const rank = (m) => (m.status.key === 'expiring' ? 0 : 1);
      return rank(a) - rank(b) || (rank(a) === 0 ? a.status.daysLeft - b.status.daysLeft : b.status.daysLeft - a.status.daysLeft);
    })
    .map(({ id, name, status }) => ({ id, name, status })); // only what the page shows: no fee, no phone

  const thisMonth = monthKey(today);
  const lastMonth = previousMonthKey(today);

  return {
    counts: {
      listed: listed.length,
      inactive: members.filter((m) => m.inactive).length,
      active: running.length,
      expiring: listed.filter((m) => m.status.key === 'expiring').length,
      expired: listed.filter((m) => m.status.key === 'expired').length,
    },
    attention,
    joined: {
      thisMonth: members.filter((m) => joinedMonth(m) === thisMonth).length,
      lastMonth: members.filter((m) => joinedMonth(m) === lastMonth).length,
    },
    byPackage: countBy(running, (m) => m.gymPackage || DEFAULT_PACKAGE),
    byPlan: countBy(running, (m) => (PLAN_NAMES.includes(m.plan) ? m.plan : 'Other')),
  };
}
