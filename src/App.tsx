import { useLayoutEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import HomeDashboard from './pages/HomeDashboard';
import PropertyListingPage from './pages/PropertyListingPage';
import PropertyDetailPage from './pages/PropertyDetailPage';
import SmartMatchPage from './pages/SmartMatchPage';
import MapPage from './pages/MapPage';
import TenantDashboard from './pages/TenantDashboard';
import RentalHistory from './pages/RentalHistory';
import CheckoutPage from './pages/CheckoutPage';
import ReceiptPage from './pages/ReceiptPage';
import LandlordDashboard from './pages/LandlordDashboard';
import AddProperty from './pages/AddProperty';
import MessagesPage from './pages/MessagesPage';

export default function App() {
  const location = useLocation();

  // Start every new page at the top, before it is painted, so pages do not open half-way down.
  useLayoutEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    // Keyed by path: each new page fades in instead of appearing with a hard cut.
    <div key={location.pathname} className="page-enter">
    <Routes location={location}>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/home" element={<HomeDashboard />} />
      <Route path="/properties" element={<PropertyListingPage />} />
      <Route path="/property/:id" element={<PropertyDetailPage />} />
      <Route path="/smartmatch" element={<SmartMatchPage />} />
      <Route path="/map" element={<MapPage />} />
      <Route path="/tenant-dashboard" element={<TenantDashboard />} />
      <Route path="/rental-history" element={<RentalHistory />} />
      <Route path="/landlord-dashboard" element={<LandlordDashboard />} />
      <Route path="/add-property" element={<AddProperty />} />
      <Route path="/edit-property/:id" element={<AddProperty />} />
      <Route path="/messages" element={<MessagesPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/receipt/:id" element={<ReceiptPage />} />
    </Routes>
    </div>
  );
}
