import { Icon } from "../components/Icon";

/** Favorites: groceries you buy often. They move here from the Flutter app in the next step of the rebuild. */
export default function Favorites() {
  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Favorites</h1>
        <p className="t-small">Groceries you buy often, one tap onto a list</p>
      </header>
      <section className="empty card">
        <span className="empty-icon">
          <Icon name="star" />
        </span>
        <h2 className="t-heading">Favorites are coming next</h2>
        <p className="t-small">Your favorites are safe in your account and will show up here in the next update.</p>
      </section>
    </>
  );
}
