import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./context/AppContext";
import Navbar from "./components/Navbar";
import DashboardLayout from "./components/DashboardLayout";
import { ProfilePage, NotificationsPage } from "./components/Shared";
import { Loader } from "./components/ui";
import Landing from "./pages/Landing";
import { Login, Register, AdminLogin } from "./pages/AuthPages";
import Apartments from "./pages/Apartments";
import ApartmentDetails from "./pages/ApartmentDetails";
import Compare from "./pages/Compare";
import { Wishlist, MyBookings, MyPayments, MyComplaints } from "./pages/tenant/TenantPages";
import ApartmentForm from "./pages/owner/ApartmentForm";
import { ManageApartments, BookingRequests, AvailabilityPage, OwnerPayments, OwnerComplaints } from "./pages/owner/OwnerPages";
import { Overview, Users, Listings, AdminBookings, AdminPayments, AdminComplaints, Verification, Analytics, SendNotification } from "./pages/admin/AdminPages";

export const homeFor = (role) => ({ TENANT: "/tenant", OWNER: "/owner", ADMIN: "/admin" }[role] || "/");

function Guard({ role, children }) {
  const { user, ready } = useAuth();
  if (!ready) return <Loader />;
  if (!user) return <Navigate to={role === "ADMIN" ? "/admin/login" : "/login"} replace />;
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

const tenantLinks = [
  ["/tenant", "Profile", true], ["/apartments", "Search apartments"], ["/tenant/wishlist", "Wishlist"], ["/compare", "Compare"],
  ["/tenant/bookings", "My bookings"], ["/tenant/payments", "Payments & receipts"], ["/tenant/complaints", "Complaints"], ["/tenant/notifications", "Notifications"],
];
const ownerLinks = [
  ["/owner", "Profile", true], ["/owner/add", "Add apartment"], ["/owner/apartments", "Manage apartments"], ["/owner/bookings", "Booking requests"],
  ["/owner/availability", "Availability"], ["/owner/payments", "Payment records"], ["/owner/complaints", "Complaints"], ["/owner/notifications", "Notifications"],
];
const adminLinks = [
  ["/admin", "Overview", true], ["/admin/users", "Users"], ["/admin/listings", "Listings"], ["/admin/bookings", "Bookings"], ["/admin/payments", "Payments"],
  ["/admin/complaints", "Complaints"], ["/admin/verification", "Verification"], ["/admin/analytics", "Analytics"], ["/admin/notifications", "Notifications"],
];

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/apartments" element={<Apartments />} />
        <Route path="/apartments/:id" element={<ApartmentDetails />} />
        <Route path="/compare" element={<Compare />} />

        <Route path="/tenant" element={<Guard role="TENANT"><DashboardLayout links={tenantLinks} title="Tenant" /></Guard>}>
          <Route index element={<ProfilePage />} />
          <Route path="wishlist" element={<Wishlist />} />
          <Route path="bookings" element={<MyBookings />} />
          <Route path="payments" element={<MyPayments />} />
          <Route path="complaints" element={<MyComplaints />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>

        <Route path="/owner" element={<Guard role="OWNER"><DashboardLayout links={ownerLinks} title="Property owner" /></Guard>}>
          <Route index element={<ProfilePage />} />
          <Route path="add" element={<ApartmentForm />} />
          <Route path="edit/:id" element={<ApartmentForm />} />
          <Route path="apartments" element={<ManageApartments />} />
          <Route path="bookings" element={<BookingRequests />} />
          <Route path="availability" element={<AvailabilityPage />} />
          <Route path="payments" element={<OwnerPayments />} />
          <Route path="complaints" element={<OwnerComplaints />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>

        <Route path="/admin" element={<Guard role="ADMIN"><DashboardLayout links={adminLinks} title="Administrator" /></Guard>}>
          <Route index element={<Overview />} />
          <Route path="users" element={<Users />} />
          <Route path="listings" element={<Listings />} />
          <Route path="bookings" element={<AdminBookings />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="complaints" element={<AdminComplaints />} />
          <Route path="verification" element={<Verification />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="notifications" element={<SendNotification />} />
        </Route>

        <Route path="*" element={<div className="container py-5 text-center"><h2>Page not found</h2><a href="/">Back to home</a></div>} />
      </Routes>
    </>
  );
}
