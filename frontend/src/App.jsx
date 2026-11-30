import { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./components/Layout";
import { Spinner } from "./components/ui";
import { ADMIN_BASE } from "./config";
import Cart from "./pages/Cart";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Orders from "./pages/Orders";
import ProductDetail from "./pages/ProductDetail";
import Profile from "./pages/Profile";
import Register from "./pages/Register";

// Lazy-load admin SOC bundle so normal storefront visitors never download admin code.
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const AuditLogs = lazy(() => import("./pages/admin/AuditLogs"));
const AdminCategories = lazy(() => import("./pages/admin/Categories"));
const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const AdminLogs = lazy(() => import("./pages/admin/Logs"));
const AdminOrders = lazy(() => import("./pages/admin/Orders"));
const OwaspLab = lazy(() => import("./pages/admin/OwaspLab"));
const AdminProducts = lazy(() => import("./pages/admin/Products"));
const AdminUsers = lazy(() => import("./pages/admin/Users"));

function RequireAuth({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

/** Stealth guard: unauthenticated or non-admin visitors see 404 instead of a login redirect. */
function RequireAdminStealth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user || user.role !== "admin") return <NotFound />;
  return <Suspense fallback={<Spinner />}>{children}</Suspense>;
}

const adminRoutePath = ADMIN_BASE.replace(/^\/+/, "");

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="products/:id" element={<ProductDetail />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="cart" element={<RequireAuth role="user"><Cart /></RequireAuth>} />
        <Route path="orders" element={<RequireAuth role="user"><Orders /></RequireAuth>} />
        <Route path="profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path={adminRoutePath} element={<RequireAdminStealth><AdminLayout /></RequireAdminStealth>}>
        <Route index element={<Dashboard />} />
        <Route path="owasp-lab" element={<OwaspLab />} />
        <Route path="logs" element={<AdminLogs />} />
        <Route path="audit" element={<AuditLogs />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="products" element={<AdminProducts />} />
        <Route path="categories" element={<AdminCategories />} />
        <Route path="orders" element={<AdminOrders />} />
      </Route>
    </Routes>
  );
}
