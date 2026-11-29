import { Icon } from "../components/Icon";

/** Shopping lists. They move here from the Flutter app in the next step of the rebuild. */
export default function Lists() {
  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Lists</h1>
        <p className="t-small">Your shopping lists and the lists shared with you</p>
      </header>
      <section className="empty card">
        <span className="empty-icon">
          <Icon name="list" />
        </span>
        <h2 className="t-heading">Lists are coming next</h2>
        <p className="t-small">Your lists are safe in your account and will show up here in the next update.</p>
      </section>
    </>
  );
}
