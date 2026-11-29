import { useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";

/**
 * Offers and search. The offers themselves move here from the Flutter app in
 * the next step of the rebuild; this screen holds the place in the tabs.
 */
export default function Offers() {
  const [params] = useSearchParams();
  const query = params.get("q");

  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Offers</h1>
        <p className="t-small">Find the best offers across all supermarkets</p>
      </header>
      <section className="empty card">
        <span className="empty-icon">
          <Icon name="search" />
        </span>
        <h2 className="t-heading">{query ? `Searching for "${query}"` : "Search all supermarkets"}</h2>
        <p className="t-small">
          Offers and prices are coming to this new version of Baskit next. Tap the search button to try the search
          field.
        </p>
      </section>
    </>
  );
}
