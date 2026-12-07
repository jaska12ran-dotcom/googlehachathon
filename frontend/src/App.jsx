import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import Register from './pages/Register';
import Storefront from './pages/Storefront';
import Checkout from './pages/Checkout';

import DashboardLayout from './components/DashboardLayout';
import Dashboard from './pages/Dashboard';
import BusinessProfile from './pages/BusinessProfile';
import Products from './pages/Products';
import MarketingStudio from './pages/MarketingStudio';
import CampaignPlanner from './pages/CampaignPlanner';
import Customers from './pages/Customers';
import Orders from './pages/Orders';
import Loyalty from './pages/Loyalty';
import Analytics from './pages/Analytics';
import PricingAssistant from './pages/PricingAssistant';
import Settings from './pages/Settings';
import Bundles from './pages/Bundles';
import Festivals from './pages/Festivals';
import Competitors from './pages/Competitors';
import Reviews from './pages/Reviews';

function FullScreen({ children }) {
  return <div className="solo-screen mm-page">{children}</div>;
}

function Loading() {
  return (
    <div className="loading-screen">
      <div className="spinner" aria-hidden="true" />
      <p>Loading MarketMate AI…</p>
    </div>
  );
}

function RequireAuth({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <Loading />;
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

function RedirectIfAuthed({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <Loading />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  const { backendStatus } = useAuth();
  const misconfigured = backendStatus && backendStatus.supabase_configured === false;

  return (
    <>
      {misconfigured && (
        <div className="config-banner" role="alert">
          Backend is running but Supabase is not configured. Add SUPABASE_URL and
          SUPABASE_SERVICE_ROLE_KEY to <code>backend/.env</code>, then restart the server.
        </div>
      )}
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/login"
          element={
            <RedirectIfAuthed>
              <FullScreen>
                <Login />
              </FullScreen>
            </RedirectIfAuthed>
          }
        />
        <Route
          path="/register"
          element={
            <RedirectIfAuthed>
              <FullScreen>
                <Register />
              </FullScreen>
            </RedirectIfAuthed>
          }
        />
        <Route path="/store/:businessId" element={<Storefront />} />
        <Route path="/checkout" element={<Checkout />} />

        {/* App */}
        <Route
          path="/app"
          element={
            <RequireAuth>
              <DashboardLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/app/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="business" element={<BusinessProfile />} />
          <Route path="products" element={<Products />} />
          <Route path="marketing" element={<MarketingStudio />} />
          <Route path="campaigns" element={<CampaignPlanner />} />
          <Route path="customers" element={<Customers />} />
          <Route path="orders" element={<Orders />} />
          <Route path="loyalty" element={<Loyalty />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="pricing" element={<PricingAssistant />} />
          <Route path="bundles" element={<Bundles />} />
          <Route path="festivals" element={<Festivals />} />
          <Route path="competitors" element={<Competitors />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Legacy-friendly redirects */}
        <Route path="/dashboard" element={<Navigate to="/app/dashboard" replace />} />
        <Route path="/products" element={<Navigate to="/app/products" replace />} />

        <Route
          path="*"
          element={
            <FullScreen>
              <div className="not-found">
                <h1>404</h1>
                <p>That page does not exist.</p>
                <a className="btn btn--primary" href="/">
                  Back to home
                </a>
              </div>
            </FullScreen>
          }
        />
      </Routes>
    </>
  );
}
