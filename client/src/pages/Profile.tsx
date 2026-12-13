import { useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { FormDialog, type DialogField } from "../components/FormDialog";
import { Icon, type IconName } from "../components/Icon";
import { useToast } from "../components/Toast";
import { StoreSettings } from "../components/StoreSettings";
import { useTour } from "../components/Tour";
import { AppVersion } from "../components/UpdatePrompt";
import { initialsOf } from "../lib/initials";
import { setThemeChoice, themeChoice, type ThemeChoice } from "../lib/theme";

type Dialog = "name" | "password" | "delete" | null;

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function Profile() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const user = auth.user!;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [theme, setTheme] = useState(themeChoice);
  const tour = useTour();

  const initials = initialsOf(user.display_name);

  function chooseTheme(choice: ThemeChoice) {
    setThemeChoice(choice);
    setTheme(choice);
  }

  return (
    <>
      <div className="detail-head">
        <button
          type="button"
          className="glass topbar-button back-button"
          aria-label="Back"
          // Back where it was opened from; opened directly, to Lists.
          onClick={() => (location.key === "default" ? navigate("/lists") : navigate(-1))}
        >
          <Icon name="back" size={20} />
        </button>
      </div>
      <header className="page-header detail-header">
        <h1 className="t-title">Profile</h1>
      </header>

      <section className="card profile-card">
        <span className="avatar avatar-lg" aria-hidden="true">
          {initials}
        </span>
        <div className="profile-who">
          <p className="t-heading">{user.display_name}</p>
          <p className="t-small">{user.email}</p>
          <span className={`badge ${user.role === "admin" ? "badge-info" : "badge-neutral"}`}>
            {user.role === "admin" ? "Admin" : "Member"}
          </span>
        </div>
      </section>
      <p className="t-small profile-note">Your lists are saved to your account and can be shared.</p>

      <section className="section" aria-labelledby="account-heading">
        <h2 id="account-heading" className="t-label">
          Account
        </h2>
        <div className="card menu">
          <MenuRow icon="pen" label="Change name" onClick={() => setDialog("name")} />
          <MenuRow icon="lock" label="Change password" onClick={() => setDialog("password")} />
        </div>
      </section>

      <StoreSettings />

      {user.role === "admin" && (
        <section className="section" aria-labelledby="admin-heading">
          <h2 id="admin-heading" className="t-label">
            Admin
          </h2>
          <div className="card menu">
            <MenuRow icon="person" label="Users and usage" onClick={() => navigate("/admin")} />
          </div>
        </section>
      )}

      <section className="section" aria-labelledby="appearance-heading">
        <h2 id="appearance-heading" className="t-label">
          Appearance
        </h2>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {THEMES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={theme === option.value}
              className={`chip${theme === option.value ? " is-active" : ""}`}
              onClick={() => chooseTheme(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="help-heading">
        <h2 id="help-heading" className="t-label">
          Help
        </h2>
        <div className="card menu" data-tour="tour">
          <MenuRow icon="compare" label="How Baskit works" onClick={tour.start} />
        </div>
      </section>

      <AppVersion />

      <section className="section">
        <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={auth.signOut}>
          Sign out
        </button>
      </section>

      <section className="section danger-zone">
        <button type="button" className="btn btn-danger" onClick={() => setDialog("delete")}>
          Delete account…
        </button>
        <p className="t-small">Deletes your account and your own lists. Lists others shared with you stay with them.</p>
      </section>

      {dialog === "name" && (
        <FormDialog
          title="Change name"
          fields={[{ name: "name", label: "Name", value: user.display_name, autoComplete: "name" }]}
          confirmLabel="Save"
          onCancel={() => setDialog(null)}
          onConfirm={async ({ name }) => {
            await auth.updateProfile({ displayName: name.trim() });
            setDialog(null);
            toast("Name changed");
          }}
        />
      )}
      {dialog === "password" && (
        <FormDialog
          title="Change password"
          fields={PASSWORD_FIELDS}
          confirmLabel="Change password"
          onCancel={() => setDialog(null)}
          onConfirm={async ({ current, next }) => {
            await auth.updateProfile({ currentPassword: current, newPassword: next });
            setDialog(null);
            toast("Password changed");
          }}
        />
      )}
      {dialog === "delete" && (
        <FormDialog
          title="Delete account"
          description="This cannot be undone. Enter your password to confirm."
          fields={[{ name: "password", label: "Password", type: "password", autoComplete: "current-password" }]}
          confirmLabel="Delete"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={({ password }) => auth.deleteAccount(password)}
        />
      )}
    </>
  );
}

const PASSWORD_FIELDS: DialogField[] = [
  { name: "current", label: "Current password", type: "password", autoComplete: "current-password" },
  { name: "next", label: "New password", type: "password", autoComplete: "new-password" },
];

function MenuRow({ icon, label, onClick }: { icon: IconName; label: string; onClick(): void }) {
  return (
    <button type="button" className="menu-row" onClick={onClick}>
      <Icon name={icon} size={20} />
      <span>{label}</span>
      <Icon name="chevron" size={16} />
    </button>
  );
}
