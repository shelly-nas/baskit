import { lazy, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { ToastProvider } from "./components/Toast";
import { TourProvider } from "./components/Tour";
import { UpdatePrompt } from "./components/UpdatePrompt";
import { StoresProvider } from "./offers/StoresContext";
import { FavoritesProvider } from "./lists/FavoritesContext";
import { ListsProvider } from "./lists/ListsContext";
import { followSystemTheme } from "./lib/theme";
import SignIn from "./pages/SignIn";
import { Shell } from "./shell/Shell";

const Offers = lazy(() => import("./pages/Offers"));
const Lists = lazy(() => import("./pages/Lists"));
const ListDetail = lazy(() => import("./pages/ListDetail"));
const Favorites = lazy(() => import("./pages/Favorites"));
const Admin = lazy(() => import("./pages/Admin"));
const Profile = lazy(() => import("./pages/Profile"));

export default function App() {
  useEffect(followSystemTheme, []);
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
          <UpdatePrompt />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

function AppRoutes() {
  const { user } = useAuth();
  // A stored sign-in is being checked: keep the screen calm, no flash of the sign-in form.
  if (user === undefined) return <div className="splash" aria-busy="true" />;
  if (user === null) return <SignIn />;
  return (
    <StoresProvider>
      <ListsProvider>
        <FavoritesProvider>
          <SignedInRoutes />
        </FavoritesProvider>
      </ListsProvider>
    </StoresProvider>
  );
}

/** The compare moved into the search on Offers; old links go there. */
function OldCompare() {
  const [params] = useSearchParams();
  return <Navigate to={`/offers?${params}`} replace />;
}

function SignedInRoutes() {
  return (
    <TourProvider>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/offers" element={<Offers />} />
          <Route path="/offers/compare" element={<OldCompare />} />
          <Route path="/lists" element={<Lists />} />
          <Route path="/lists/:id" element={<ListDetail />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/lists" replace />} />
        </Route>
      </Routes>
    </TourProvider>
  );
}
