import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { Menu } from "../components/Menu";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { api, ApiError } from "../lib/api";

type AdminUser = {
  id: string;
  email: string;
  display_name: string;
  role: "user" | "admin";
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
  list_count: number;
};

const STATS: [string, string][] = [
  ["users", "Accounts"],
  ["active_users", "Active accounts"],
  ["users_last_30_days", "Signed in, 30 days"],
  ["lists", "Lists"],
  ["shared_lists", "Shared lists"],
  ["items", "Items"],
];

const date = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" }) : "Never";

/** Admins: who uses Baskit, and disabling, promoting or resetting accounts (FR-001). */
export default function Admin() {
  const me = useAuth().user!;
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState<{
    user: AdminUser;
    password?: string;
    busy?: boolean;
    copied?: "yes" | "failed";
  } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, u] = await Promise.all([
        api<Record<string, number>>("GET", "admin/stats"),
        api<AdminUser[]>("GET", "admin/users"),
      ]);
      setStats(s);
      setUsers(u);
    } catch (e) {
      setError((e as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function update(user: AdminUser, changes: { role?: string; isActive?: boolean }) {
    try {
      const updated = await api<AdminUser>("PATCH", `admin/users/${user.id}`, changes);
      setUsers((all) => all && all.map((u) => (u.id === user.id ? { ...u, ...updated, list_count: u.list_count } : u)));
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function resetPassword(user: AdminUser) {
    setResetting({ user, busy: true });
    try {
      const { temporaryPassword } = await api<{ temporaryPassword: string }>("POST", `admin/users/${user.id}/password`);
      setResetting({ user, password: temporaryPassword });
    } catch (e) {
      setResetting(null);
      toast((e as Error).message);
    }
  }

  // Feedback stays in the dialog: a toast would sit behind it.
  async function copy(password: string) {
    let copied: "yes" | "failed" = "yes";
    try {
      await navigator.clipboard.writeText(password);
    } catch {
      copied = "failed";
    }
    setResetting((current) => current && { ...current, copied });
  }

  return (
    <>
      <div className="detail-head">
        <button
          type="button"
          className="glass topbar-button"
          aria-label="Back"
          // Back to the profile it was opened from, so Back there goes on to the tabs, not here again.
          onClick={() => (location.key === "default" ? navigate("/profile") : navigate(-1))}
        >
          <Icon name="back" size={20} />
        </button>
      </div>
      <header className="page-header detail-header">
        <h1 className="t-title">Users and usage</h1>
      </header>

      {error && (
        <section className="empty card">
          <h2 className="t-heading">Couldn't load the overview</h2>
          <p className="t-small">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      )}
      {!error && !users && <div className="skel list-card-skeleton" aria-busy="true" />}

      {stats && (
        <dl className="stats">
          {STATS.map(([key, label]) => (
            <div key={key} className="card stat">
              <dt className="t-small">{label}</dt>
              <dd>{stats[key] ?? 0}</dd>
            </div>
          ))}
        </dl>
      )}

      {users && (
        <section className="section" aria-labelledby="accounts-heading">
          <h2 id="accounts-heading" className="t-label">
            Accounts
          </h2>
          <ul className="card item-list">
            {users.map((user) => (
              <li key={user.id} className="admin-user" aria-label={`${user.display_name}, ${user.email}`}>
                <span className="member-who">
                  <span className={user.is_active ? "" : "is-disabled"}>
                    {user.display_name}
                    {user.role === "admin" && <span className="badge badge-info">Admin</span>}
                    {!user.is_active && <span className="badge badge-error">Disabled</span>}
                  </span>
                  <span className="t-small">{user.email}</span>
                  <span className="t-small">
                    {user.list_count} {user.list_count === 1 ? "list" : "lists"} · last signed in{" "}
                    {date(user.last_login_at)}
                  </span>
                </span>
                {user.id !== me.id && (
                  <Menu
                    label={`Account options for ${user.display_name}`}
                    items={[
                      user.role === "admin"
                        ? { label: "Remove admin role", onSelect: () => void update(user, { role: "user" }) }
                        : { label: "Make admin", onSelect: () => void update(user, { role: "admin" }) },
                      { label: "Reset password", onSelect: () => setResetting({ user }) },
                      user.is_active
                        ? {
                            label: "Disable account",
                            danger: true,
                            onSelect: () => void update(user, { isActive: false }),
                          }
                        : { label: "Enable account", onSelect: () => void update(user, { isActive: true }) },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {resetting && (
        <Sheet title="Reset password" onClose={() => setResetting(null)}>
          {resetting.password ? (
            <>
              <p>
                Give this temporary password to {resetting.user.display_name}. They sign in with it and choose a new
                one under Profile.
              </p>
              <p className="temp-password" aria-label="Temporary password">
                {resetting.password}
              </p>
              {resetting.copied === "failed" && (
                <p className="t-small">Couldn't copy. Select the password and copy it yourself.</p>
              )}
              <div className="dialog-actions">
                <button type="button" className="btn btn-secondary" onClick={() => void copy(resetting.password!)}>
                  {resetting.copied === "yes" ? "Copied" : "Copy"}
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setResetting(null)}>
                  Done
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                {resetting.user.display_name} gets a temporary password and their current password stops working. This
                also unlocks the account.
              </p>
              <div className="dialog-actions">
                <button type="button" className="btn btn-quiet" onClick={() => setResetting(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={resetting.busy}
                  onClick={() => void resetPassword(resetting.user)}
                >
                  {resetting.busy ? "Resetting…" : "Reset password"}
                </button>
              </div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
