import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { SignupProvider } from "./contexts/SignupContext";
import { MessagingProvider } from "./contexts/MessagingContext";
import { ToastProvider } from "./contexts/ToastContext";
import ProtectedRoute from "./Components/ProtectedRoute";
import RoleBasedRoute from "./Components/RoleBasedRoute";
import NavBar from "./Components/NavBar";
import AppointmentReminderMonitor from "./Components/AppointmentReminderMonitor";
import PreLoader from "./Components/PreLoader";
import LandingPage from "./LandingPage/LandingPage";
import BrowsePage from "./Pages/BrowsePlace";
import SelectRole from "./MainLoginScreens/SelectRole";
import HaveAccount from "./MainLoginScreens/HaveAccount";
import WelcomeBackPage from "./ServiceProvider/Login/WelcomeBackPage";
import ForgotPwdPage from "./ServiceProvider/Login/ForgotPwdPage";
import GetStartedPage from "./ServiceProvider/SignUp/GetStartedPage";
import SetupYourAccountPage from "./ServiceProvider/SignUp/SetupYourAccountPage";
import SetupYourLocationPage from "./ServiceProvider/SignUp/SetupYourLocationPage";
import VerifyYourIdPage from "./ServiceProvider/SignUp/VerifyYourIdPage";
import SetupYourImagePage from "./ServiceProvider/SignUp/SetupYourImagePage";
import SignupCompletePage from "./ServiceProvider/SignUp/SignupCompletePage";
import Profile from "./ServiceProvider/Profile";
import EditProfile from "./ServiceProvider/EditProfile";
import AddPost from "./ServiceProvider/PostAdd";
import PublicProfile from "./ServiceProvider/PublicProfile";
import AdminDashboard from "./Admin/AdminDashboard";
import AdminProfile from "./Admin/AdminProfile";
import FAQ from "./Pages/FAQ";
import PrivacyPolicy from "./Pages/PrivacyPolicy";
import BookingsPage from "./Pages/BookingsPage";
import Footer from "./Components/Footer";

// Placeholder components for protected routes
const SeekerDashboard = () => {
  return <Navigate to="/" replace />;
};
const ServiceProviderDashboard = () => <Navigate to="/profile" replace />;

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);

  return null;
}

function ProfileRouteGate() {
  const { userRole } = useAuth();
  return userRole === "admin" ? <AdminProfile /> : <Profile />;
}

function App() {
  const [showPreloader, setShowPreloader] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const hidePreloader = async () => {
      try {
        if ('fonts' in document && typeof document.fonts?.load === 'function') {
          await Promise.race([
            document.fonts.load('1em "Rostex"'),
            new Promise((resolve) => window.setTimeout(resolve, 1200)),
          ]);
        } else {
          await new Promise((resolve) => window.setTimeout(resolve, 800));
        }
      } catch (error) {
        console.warn('Font wait skipped for app preloader:', error);
      }

      if (!cancelled) {
        setShowPreloader(false);
      }
    };

    void hidePreloader();

    return () => {
      cancelled = true;
    };
  }, []);

  if (showPreloader) {
    return <PreLoader />;
  }

  return (
    <AuthProvider>
      <MessagingProvider>
        <SignupProvider>
          <ToastProvider>
            <ScrollToTop />
            <AppointmentReminderMonitor />
            <div className="App min-h-screen flex flex-col">
              <NavBar />
            <main className="flex-1">
              <Routes>

            {/* ── Public routes ─────────────────────────────────────────────── */}

            <Route path="/" element={
              <ProtectedRoute requireAuth={false}>
                <LandingPage />
              </ProtectedRoute>
            } />

            <Route path="/browseplace" element={
              <ProtectedRoute requireAuth={false}>
                <BrowsePage />
              </ProtectedRoute>
            } />

            <Route path="/selectrole" element={
              <ProtectedRoute requireAuth={false}>
                <SelectRole />
              </ProtectedRoute>
            } />

            <Route path="/haveaccount" element={
              <ProtectedRoute requireAuth={false}>
                <HaveAccount />
              </ProtectedRoute>
            } />

            <Route path="/welcomeback" element={
              <ProtectedRoute requireAuth={false}>
                <WelcomeBackPage />
              </ProtectedRoute>
            } />

            <Route path="/forgot-password" element={
              <ProtectedRoute requireAuth={false}>
                <ForgotPwdPage />
              </ProtectedRoute>
            } />

            <Route path="/getstarted" element={
              <ProtectedRoute requireAuth={false}>
                <GetStartedPage />
              </ProtectedRoute>
            } />

            {/* ── Signup flow ───────────────────────────────────────────────── */}

            <Route path="/signup/get-started" element={
              <ProtectedRoute requireAuth={false}>
                <GetStartedPage />
              </ProtectedRoute>
            } />

            <Route path="/signup/setup-account" element={
              <ProtectedRoute requireAuth={false}>
                <SetupYourAccountPage />
              </ProtectedRoute>
            } />

            <Route path="/signup/setup-location" element={
              <ProtectedRoute requireAuth={false}>
                <SetupYourLocationPage />
              </ProtectedRoute>
            } />

            <Route path="/signup/verify-id" element={
              <ProtectedRoute requireAuth={false}>
                <VerifyYourIdPage />
              </ProtectedRoute>
            } />

            <Route path="/signup/setup-image" element={
              <ProtectedRoute requireAuth={false}>
                <SetupYourImagePage />
              </ProtectedRoute>
            } />

            <Route path="/signup/complete" element={
              <ProtectedRoute requireAuth={false}>
                <SignupCompletePage />
              </ProtectedRoute>
            } />



            {/* ── Role-based protected routes ───────────────────────────────── */}

            <Route path="/seeker/*" element={
              <ProtectedRoute>
                <RoleBasedRoute allowedRoles={['seeker', 'admin']}>
                  <SeekerDashboard />
                </RoleBasedRoute>
              </ProtectedRoute>
            } />

            <Route path="/service-provider/*" element={
              <ProtectedRoute>
                <RoleBasedRoute allowedRoles={['service_provider', 'admin']}>
                  <ServiceProviderDashboard />
                </RoleBasedRoute>
              </ProtectedRoute>
            } />

            <Route path="/admin/dashboard" element={
              <ProtectedRoute>
                <RoleBasedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </RoleBasedRoute>
              </ProtectedRoute>
            } />

            <Route path="/bookings" element={
              <ProtectedRoute>
                <BookingsPage />
              </ProtectedRoute>
            } />

            {/* ── Provider profile (own, editable) ─────────────────────────── */}

            <Route path="/profile" element={
              <ProtectedRoute>
                <RoleBasedRoute allowedRoles={['service_provider', 'admin']}>
                  <ProfileRouteGate />
                </RoleBasedRoute>
              </ProtectedRoute>
            } />

            {/* ── Provider profile (read-only, login required) ──────────────── */}
            {/* Must be defined BEFORE /service-provider/* wildcard              */}

            <Route path="/public-profile/:serviceProviderId" element={
              <ProtectedRoute redirectTo="/selectrole">
                <PublicProfile />
              </ProtectedRoute>
            } />

            {/* ── Edit Profile ──────────────────────────────────────────────── */}

            <Route path="/edit-profile" element={
              <ProtectedRoute>
                <RoleBasedRoute allowedRoles={['service_provider', 'admin']}>
                  <EditProfile />
                </RoleBasedRoute>
              </ProtectedRoute>
            } />

            {/* ── Add Post (create new) ─────────────────────────────────────── */}

            <Route path="/add-post" element={
              <ProtectedRoute>
                <RoleBasedRoute allowedRoles={['service_provider']} requireVerifiedProvider>
                  <AddPost />
                </RoleBasedRoute>
              </ProtectedRoute>
            } />

            {/* ── Edit Post (prefills form from Supabase, resubmits as pending) */}

            <Route path="/add-post/:postId" element={
              <ProtectedRoute>
                <RoleBasedRoute allowedRoles={['service_provider']} requireVerifiedProvider>
                  <AddPost />
                </RoleBasedRoute>
              </ProtectedRoute>
            } />

            {/* ── FAQ and Privacy Policy ──────────────────────────────────────── */}

            <Route path="/faq" element={
              <ProtectedRoute requireAuth={false}>
                <FAQ />
              </ProtectedRoute>
            } />

            <Route path="/privacy-policy" element={
              <ProtectedRoute requireAuth={false}>
                <PrivacyPolicy />
              </ProtectedRoute>
            } />


            {/* ── Catch-all ─────────────────────────────────────────────────── */}

            <Route path="*" element={
              <ProtectedRoute requireAuth={false}>
                <Navigate to="/" replace />
              </ProtectedRoute>
            } />

          </Routes>          </main>
          <Footer />        </div>
          </ToastProvider>
      </SignupProvider>
      </MessagingProvider>
    </AuthProvider>
  );
}

export default App;