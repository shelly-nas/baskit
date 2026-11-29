import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "./Icon";

export type DialogField = {
  name: string;
  label: string;
  type?: "text" | "password" | "email";
  value?: string;
  autoComplete?: string;
};

type Props = {
  title: string;
  description?: string;
  fields: DialogField[];
  confirmLabel: string;
  /** A destructive action gets a red button. */
  danger?: boolean;
  onCancel(): void;
  /** Rejects with an Error whose message is shown in the dialog. */
  onConfirm(values: Record<string, string>): Promise<void>;
};

/** A modal with a few fields and one action, such as "Change name". */
export function FormDialog({ title, description, fields, confirmLabel, danger, onCancel, onConfirm }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.value ?? ""])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current!;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm(values);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <form className="dialog-body" onSubmit={submit}>
        <h2 id="dialog-title" className="t-heading">
          {title}
        </h2>
        {description && <p className="t-small">{description}</p>}
        {fields.map((field, index) => (
          <label key={field.name} className="field">
            <span className="field-label">{field.label}</span>
            <input
              className={`input${error ? " is-error" : ""}`}
              type={field.type ?? "text"}
              value={values[field.name]}
              autoComplete={field.autoComplete}
              autoFocus={index === 0}
              onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
            />
          </label>
        ))}
        {error && (
          <p className="field-error" role="alert">
            <Icon name="alert" size={16} />
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="submit"
            className={`btn ${danger ? "btn-danger" : "btn-primary"}${busy ? " is-loading" : ""}`}
            disabled={busy}
          >
            {busy && <span className="spinner" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
