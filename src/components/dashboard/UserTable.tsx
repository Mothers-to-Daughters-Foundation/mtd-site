'use client';

import { useState } from 'react';
import Switch from '@/components/ui/Switch';
import { GRANT_DURATIONS, type GrantDuration } from '@/lib/free-access';
import styles from './UserTable.module.css';

interface Tier {
  _id: string;
  name: string;
  pricePerMonth?: number;
  isActive?: boolean;
  /** 'mentee', 'mentor', or null for anyone. */
  audience?: string | null;
}

interface User {
  _id: string;

  name: string;

  email: string;

  role: "admin" | "mentor" | "mentee";

  /** Sign-in blocked; reversible. */
  deactivated?: boolean;

  /** 'admin' or 'free_expired' (free access ran out with no membership). */
  deactivatedReason?: string | null;

  /** When free access ends without a membership; null = never. */
  freeUntil?: string | null;

  /** End of the current membership; null = no end. */
  accessUntil?: string | null;

  /** The current membership was granted by an admin. */
  granted?: boolean;

  /** Pays by card through Stripe, renewing. */
  paysByCard?: boolean;

  /** Mentors only: false means a legacy member, not offered new matches. */
  availableForMatching?: boolean;

  subscriptionStatus?: string;

  subscriptionTierId?: string;

  createdAt?: string;

  phone?: string;

  city?: string;

  country?: string;

  expertise?: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

interface UserTableProps {
  users: User[];
  tiers: Tier[];
  /** The signed-in admin, who can't deactivate or delete themselves. */
  currentUserId?: string;
}

export default function UserTable({ users: initialUsers, tiers, currentUserId }: UserTableProps) {
  const [users, setUsers] = useState(initialUsers);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [actionType, setActionType] = useState<'success' | 'error'>('success');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<User | null>(null);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const flash = (type: 'success' | 'error', msg: string) => {
    setActionType(type);
    setActionMsg(msg);
    setTimeout(() => setActionMsg(''), 4000);
  };

  // Grant dialog: give a member a membership for a set time.
  const [toGrant, setToGrant] = useState<User | null>(null);
  const [grantPlan, setGrantPlan] = useState('');
  const [grantDuration, setGrantDuration] = useState<GrantDuration>('3m');
  const [grantDate, setGrantDate] = useState('');
  const [grantError, setGrantError] = useState('');

  const plansFor = (u: User) =>
    tiers.filter((t) => t.isActive !== false && (!t.audience || t.audience === u.role));

  const openGrant = (u: User) => {
    const options = plansFor(u);
    setToGrant(u);
    setGrantPlan(
      options.some((t) => t._id === u.subscriptionTierId)
        ? (u.subscriptionTierId as string)
        : (options[0]?._id ?? '')
    );
    setGrantDuration('3m');
    setGrantDate('');
    setGrantError('');
  };

  const handleGrant = async () => {
    if (!toGrant) return;
    setBusyId(toGrant._id);
    setGrantError('');
    const res = await fetch(`/api/admin/users/${toGrant._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant: {
          planId: grantPlan,
          duration: grantDuration,
          date: grantDuration === 'date' ? grantDate : undefined,
        },
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      setGrantError(data.error ?? 'Could not grant the membership.');
      return;
    }
    const target = toGrant;
    setUsers((prev) =>
      prev.map((x) =>
        x._id === target._id
          ? {
              ...x,
              subscriptionTierId: grantPlan,
              subscriptionStatus: 'active',
              accessUntil: data.until ?? null,
              granted: true,
              paysByCard: false,
              deactivated: x.deactivatedReason === 'free_expired' ? false : x.deactivated,
              deactivatedReason: x.deactivatedReason === 'free_expired' ? null : x.deactivatedReason,
            }
          : x
      )
    );
    setToGrant(null);
    flash(
      'success',
      `${target.name || target.email} has full access ${data.until ? `until ${formatDate(data.until)}` : 'with no end date'}.`
    );
  };

  const handleActive = async (u: User, active: boolean) => {
    if (
      !active &&
      !window.confirm(
        `Deactivate ${u.name || u.email}? They won't be able to sign in until you reactivate them. Nothing is deleted.`
      )
    ) {
      return;
    }
    setBusyId(u._id);
    const res = await fetch(`/api/admin/users/${u._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    setBusyId(null);
    if (res.ok) {
      setUsers((prev) => prev.map((x) => (x._id === u._id ? { ...x, deactivated: !active } : x)));
      flash('success', active ? 'User reactivated.' : 'User deactivated.');
    } else {
      const data = await res.json().catch(() => ({}));
      flash('error', data.error ?? 'Something went wrong.');
    }
  };

  const openDelete = (u: User) => {
    setToDelete(u);
    setConfirmEmail('');
    setDeleteError('');
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setBusyId(toDelete._id);
    setDeleteError('');
    const res = await fetch(`/api/admin/users/${toDelete._id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmEmail }),
    });
    setBusyId(null);
    if (res.ok) {
      setUsers((prev) => prev.filter((x) => x._id !== toDelete._id));
      setToDelete(null);
      flash('success', 'User and their data permanently deleted.');
    } else {
      const data = await res.json().catch(() => ({}));
      setDeleteError(data.error ?? 'Could not delete this user.');
    }
  };

  const filtered = users.filter((u) => {
    const matchesSearch =
      !search ||
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    const matchesRole =
      !roleFilter ||
      (roleFilter === 'legacy'
        ? u.role === 'mentor' && u.availableForMatching === false
        : u.role === roleFilter);
    const matchesStatus =
      !statusFilter || (u.subscriptionStatus || 'none') === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const handleRoleChange = async (userId: string, 
    newRole: "admin" | "mentor" | "mentee") => {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok) {
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, role: newRole } : u))
      );
      setActionType('success');
      setActionMsg('Role updated.');
    } else {
      const data = await res.json();
      setActionType('error');
      setActionMsg(data.error ?? 'Failed to update role');
    }
    setTimeout(() => setActionMsg(''), 3000);
  };

  // Active mentors can be matched; switched-off mentors are legacy members.
  const handleMatching = async (u: User, on: boolean) => {
    setBusyId(u._id);
    const res = await fetch(`/api/admin/users/${u._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ availableForMatching: on }),
    });
    setBusyId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      flash('error', data.error ?? 'Could not change matching.');
      return;
    }
    setUsers((prev) => prev.map((x) => (x._id === u._id ? { ...x, availableForMatching: on } : x)));
    flash(
      'success',
      on
        ? `${u.name || u.email} is active for matching.`
        : `${u.name || u.email} is now a legacy member. She stays in the system but won't get new matches.`
    );
  };

  const tierName = (tierId?: string) =>
    tierId ? (tiers.find((t) => t._id === tierId)?.name ?? 'Plan') : '-';

  const accessEnded = (u: User) =>
    Boolean(u.accessUntil) && new Date(u.accessUntil as string).getTime() <= Date.now();

  // What a member can use right now, in a few words.
  const accessLabel = (u: User) => {
    const active = u.subscriptionTierId && u.subscriptionStatus === 'active' && !accessEnded(u);
    if (active) {
      const name = tierName(u.subscriptionTierId);
      if (u.paysByCard) return name;
      return u.accessUntil ? `${name} until ${formatDate(u.accessUntil)}` : `${name}, no end date`;
    }
    if (u.deactivatedReason === 'free_expired') return 'Free access ended';
    if (!u.freeUntil) return 'Free, no end date';
    return new Date(u.freeUntil).getTime() > Date.now()
      ? `Free until ${formatDate(u.freeUntil)}`
      : 'Free access ended';
  };

  return (
    <div>
      {actionMsg && (
        <div className={`${styles.alert} ${styles[`alert-${actionType}`]}`}>
          {actionMsg}
        </div>
      )}

      <div className={styles.filters}>
        <input
          type="search"
          placeholder="Search name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={styles.searchInput}
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className={styles.select}
        >
          <option value="">All Roles</option>
          <option value="admin">Admin</option>
          <option value="mentor">Mentor</option>
          <option value="mentee">Mentee</option>
          <option value="legacy">Legacy members</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={styles.select}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="cancelled">Cancelled</option>
          <option value="none">None</option>
        </select>
      </div>

      <div className={styles.tableWrapper}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Matching</th>
              <th>Subscription</th>
              <th>Plan</th>
              <th>Joined</th>
              <th>Account</th>
              <th>
                <span className={styles.srOnly}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className={styles.emptyCell}>
                  No users match the current filters.
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u._id} className={u.deactivated ? styles.rowDeactivated : undefined}>
                  <td className={styles.nameCell}>
                    <div className={styles.avatar}>{u.name.charAt(0).toUpperCase()}</div>
                    {u.name}
                  </td>
                  <td className={styles.emailCell}>{u.email}</td>
                  <td>
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u._id, e.target.value as "admin" | "mentor" | "mentee")}
                      className={styles.roleSelect}
                    >
                      <option value="admin">admin</option>
                      <option value="mentor">mentor</option>
                      <option value="mentee">mentee</option>
                    </select>
                  </td>
                  <td>
                    {u.role === 'mentor' ? (
                      <Switch
                        id={`match-${u._id}`}
                        checked={u.availableForMatching !== false}
                        onChange={(on) => handleMatching(u, on)}
                        label={`Active for matching: ${u.name || u.email}`}
                        hideLabel
                        stateText={['Active', 'Legacy member']}
                        disabled={busyId === u._id}
                      />
                    ) : (
                      '-'
                    )}
                  </td>
                  <td>
                    <span
                      className={`${styles.badge} ${styles[`badge-${u.subscriptionStatus || 'none'}`] ?? ''}`}
                    >
                      {u.subscriptionStatus || 'none'}
                    </span>
                  </td>
                  <td>
                    {u.role !== 'admin' ? (
                      <div className={styles.access}>
                        <span className={styles.accessText}>{accessLabel(u)}</span>
                        {u.paysByCard ? (
                          <span className={styles.accessNote}>Pays by card</span>
                        ) : (
                          <button
                            type="button"
                            className={styles.linkBtn}
                            disabled={busyId === u._id}
                            onClick={() => openGrant(u)}
                          >
                            {u.granted && !accessEnded(u) ? 'Change grant' : 'Grant access'}
                          </button>
                        )}
                      </div>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className={styles.dateCell}>
                    {u.createdAt
                      ? new Date(u.createdAt).toLocaleDateString()
                      : '-'}
                  </td>
                  <td>
                    <span
                      className={`${styles.badge} ${styles.badgePlain} ${u.deactivated ? styles['badge-cancelled'] : styles['badge-active']}`}
                    >
                      {u.deactivated
                        ? u.deactivatedReason === 'free_expired'
                          ? 'Free ended'
                          : 'Deactivated'
                        : 'Active'}
                    </span>
                  </td>
                  <td className={styles.actionsCell}>
                    {u._id === currentUserId ? (
                      <span className={styles.youLabel}>You</span>
                    ) : (
                      <>
                        {u.deactivatedReason !== 'free_expired' && (
                          <button
                            type="button"
                            className={styles.actionBtn}
                            disabled={busyId === u._id}
                            onClick={() => handleActive(u, Boolean(u.deactivated))}
                          >
                            {u.deactivated ? 'Reactivate' : 'Deactivate'}
                          </button>
                        )}
                        <button
                          type="button"
                          className={`${styles.actionBtn} ${styles.dangerBtn}`}
                          disabled={busyId === u._id}
                          onClick={() => openDelete(u)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className={styles.count}>{filtered.length} user(s) shown</div>

      {toDelete && (
        <div className={styles.overlay} onClick={() => busyId || setToDelete(null)}>
          <div
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-user-title"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === 'Escape' && !busyId && setToDelete(null)}
          >
            <h2 id="delete-user-title" className={styles.dialogTitle}>
              Delete {toDelete.name || 'this user'} permanently?
            </h2>
            <p className={styles.dialogText}>
              This removes their sign-in, profile, subscription, sessions, messages, matches and
              uploaded files from Supabase. It can&apos;t be undone. To only block sign-in, use
              Deactivate instead.
            </p>
            <label className={styles.dialogLabel} htmlFor="delete-confirm">
              Type <strong>{toDelete.email}</strong> to confirm
            </label>
            <input
              id="delete-confirm"
              type="email"
              autoComplete="off"
              autoFocus
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              className={styles.searchInput}
            />
            {deleteError && (
              <p className={styles.dialogError} role="alert">
                {deleteError}
              </p>
            )}
            <div className={styles.dialogActions}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setToDelete(null)}
                disabled={Boolean(busyId)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.dangerSolid}`}
                onClick={handleDelete}
                disabled={
                  Boolean(busyId) ||
                  confirmEmail.trim().toLowerCase() !== toDelete.email.toLowerCase()
                }
              >
                {busyId ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toGrant && (
        <div className={styles.overlay} onClick={() => busyId || setToGrant(null)}>
          <div
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="grant-title"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === 'Escape' && !busyId && setToGrant(null)}
          >
            <h2 id="grant-title" className={styles.dialogTitle}>
              Grant access to {toGrant.name || toGrant.email}
            </h2>
            <p className={styles.dialogText}>
              They get the plan&apos;s full access at no charge, starting on their next page load.
              When it ends they go back to free access
              {toGrant.freeUntil ? `, which ends ${formatDate(toGrant.freeUntil)}` : ''}.
            </p>

            <label className={styles.dialogLabel} htmlFor="grant-plan">
              Plan
            </label>
            <select
              id="grant-plan"
              value={grantPlan}
              onChange={(e) => setGrantPlan(e.target.value)}
              className={styles.select}
            >
              {plansFor(toGrant).map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>

            <fieldset className={styles.grantFieldset}>
              <legend className={styles.dialogLabel}>How long</legend>
              <div className={styles.grantOptions}>
                {[
                  ...GRANT_DURATIONS.map((d) => ({ value: d.value as GrantDuration, label: d.label })),
                  { value: 'date' as GrantDuration, label: 'Until a date' },
                  { value: 'forever' as GrantDuration, label: 'No end date' },
                ].map((d) => (
                  <label
                    key={d.value}
                    className={`${styles.grantOption} ${grantDuration === d.value ? styles.grantOptionOn : ''}`}
                  >
                    <input
                      type="radio"
                      name="grant-duration"
                      value={d.value}
                      checked={grantDuration === d.value}
                      onChange={() => setGrantDuration(d.value)}
                    />
                    {d.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {grantDuration === 'date' && (
              <>
                <label className={styles.dialogLabel} htmlFor="grant-date">
                  Last day of access
                </label>
                <input
                  id="grant-date"
                  type="date"
                  value={grantDate}
                  min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                  onChange={(e) => setGrantDate(e.target.value)}
                  className={styles.searchInput}
                />
              </>
            )}

            {grantError && (
              <p className={styles.dialogError} role="alert">
                {grantError}
              </p>
            )}
            <div className={styles.dialogActions}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => setToGrant(null)}
                disabled={Boolean(busyId)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.primarySolid}`}
                onClick={handleGrant}
                disabled={
                  Boolean(busyId) || !grantPlan || (grantDuration === 'date' && !grantDate)
                }
              >
                {busyId ? 'Granting…' : 'Grant access'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
