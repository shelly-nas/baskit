import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FormDialog } from "../components/FormDialog";
import { Icon } from "../components/Icon";
import { useLists } from "../lists/ListsContext";
import { sharedLabel, type ShoppingList } from "../lists/types";

/** The user's lists and the lists shared with them. */
export default function Lists() {
  const { lists, error, reload, createList } = useLists();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [params, setParams] = useSearchParams();

  // The New list button at the top (Shell) opens the dialog through ?new=1.
  useEffect(() => {
    if (!params.has("new")) return;
    setCreating(true);
    setParams({}, { replace: true });
  }, [params, setParams]);

  const newList = (
    <button type="button" className="btn btn-primary" data-tour="new-list" onClick={() => setCreating(true)}>
      New list
    </button>
  );

  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Lists</h1>
        <p className="t-small">Your shopping lists and the lists shared with you</p>
      </header>

      {lists === null && !error && (
        <div className="list-cards" aria-busy="true">
          <div className="skel list-card-skeleton" />
          <div className="skel list-card-skeleton" />
        </div>
      )}

      {lists === null && error && (
        <section className="empty card">
          <h2 className="t-heading">Couldn't load your lists</h2>
          <p className="t-small">{error} Your lists are safe in your account.</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
            Try again
          </button>
        </section>
      )}

      {lists?.length === 0 && (
        <section className="empty card">
          <span className="empty-icon">
            <Icon name="list" />
          </span>
          <h2 className="t-heading">No lists yet</h2>
          <p className="t-small">Create a list for your next shop, and share it with your household.</p>
          {newList}
        </section>
      )}

      {lists && lists.length > 0 && (
        <ul className="list-cards">
          {lists.map((list) => (
            <li key={list.id}>
              <ListCard list={list} />
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <FormDialog
          title="New list"
          fields={[{ name: "name", label: "Name" }]}
          confirmLabel="Create"
          onCancel={() => setCreating(false)}
          onConfirm={async ({ name }) => {
            if (!name.trim()) throw new Error("Give the list a name, like Weekend");
            const list = await createList(name.trim());
            setCreating(false);
            navigate(`/lists/${list.id}`);
          }}
        />
      )}
    </>
  );
}

function ListCard({ list }: { list: ShoppingList }) {
  const total = list.items.length;
  const done = list.items.filter((i) => i.is_completed).length;
  const shared = sharedLabel(list);
  const counts = `${done}/${total} ${total === 1 ? "item" : "items"} completed`;
  return (
    <Link
      to={`/lists/${list.id}`}
      className="card card-link list-card"
      aria-label={`${list.name}${list.is_new ? ", new" : list.added_by_name ? `, ${list.added_by_name} added items` : ""}, ${counts}${shared ? `, ${shared}` : ""}`}
    >
      <span className="list-card-top">
        <span className="t-heading">{list.name}</span>
        {list.is_new ? (
          <span className="badge badge-new" aria-hidden="true">
            New
          </span>
        ) : (
          list.added_by_name && <span className="news-dot" aria-hidden="true" />
        )}
        <Icon name="chevron" size={20} />
      </span>
      <span className="t-small">
        {!list.is_new && list.added_by_name && <span className="list-card-news">{list.added_by_name} added items · </span>}
        {counts}
        {shared && (
          <>
            {" · "}
            <span className="list-card-shared">{shared}</span>
          </>
        )}
      </span>
      <span className="progress" aria-hidden="true">
        <span style={{ width: total ? `${(done / total) * 100}%` : 0 }} />
      </span>
    </Link>
  );
}
