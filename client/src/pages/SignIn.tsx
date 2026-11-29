import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";

/** Sign in, or create an account. No email is needed to confirm it. */
export default function SignIn() {
  const auth = useAuth();
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (register) await auth.register(name.trim(), email.trim(), password);
      else await auth.signIn(email.trim(), password);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth-brand">
        <img src="/logo.png" alt="" width={56} height={56} />
        <span className="t-title">Baskit</span>
      </div>

      <form className="card auth-card" onSubmit={submit} noValidate>
        <h1 className="t-heading">{register ? "Create an account" : "Sign in"}</h1>
        <p className="t-small">Your lists are kept in your account, on all your devices, and can be shared.</p>

        {register && (
          <label className="field">
            <span className="field-label">Name</span>
            <input className="input" value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label className="field">
          <span className="field-label">Email</span>
          <input
            className="input"
            type="email"
            value={email}
            autoComplete="email"
            inputMode="email"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div className="field">
          <label className="field-label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className="input"
            type="password"
            value={password}
            autoComplete={register ? "new-password" : "current-password"}
            aria-describedby={register ? "password-help" : undefined}
            onChange={(e) => setPassword(e.target.value)}
          />
          {register && (
            <span id="password-help" className="field-help">
              At least 8 characters
            </span>
          )}
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <Icon name="alert" size={20} />
            {error}
          </div>
        )}

        <button type="submit" className={`btn btn-primary btn-lg${busy ? " is-loading" : ""}`} disabled={busy}>
          {busy && <span className="spinner" aria-hidden="true" />}
          {busy ? (register ? "Creating account…" : "Signing in…") : register ? "Create account" : "Sign in"}
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          disabled={busy}
          onClick={() => {
            setRegister(!register);
            setError(null);
          }}
        >
          {register ? "I already have an account" : "New here? Create an account"}
        </button>
      </form>
    </main>
  );
}
