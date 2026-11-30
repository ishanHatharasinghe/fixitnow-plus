import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, LayoutDashboard, Search, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

// Displays the administrator's account details and shortcuts.
const AdminProfile: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, userProfile, signOut } = useAuth();

  // Signs out the administrator and returns to role selection.
  const handleLogout = async () => {
    await signOut();
    navigate('/selectrole');
  };

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-[28px] border border-gray-200 bg-white p-8 shadow-sm sm:p-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0072D1]/10 text-[#0072D1]">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#FF5A00]">Admin Profile</p>
                <h1 className="text-2xl font-black text-gray-900">
                  {userProfile?.displayName || userProfile?.firstName || 'Administrator'}
                </h1>
              </div>
            </div>
            <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-2 text-sm font-semibold text-green-700">
              Active Admin Account
            </div>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
              <p className="text-sm font-semibold uppercase tracking-[0.25em] text-gray-500">Email</p>
              <p className="mt-2 text-base font-semibold text-gray-900">{currentUser?.email || 'Not available'}</p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
              <p className="text-sm font-semibold uppercase tracking-[0.25em] text-gray-500">Role</p>
              <p className="mt-2 text-base font-semibold text-gray-900">Administrator</p>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => navigate('/admin/dashboard')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0072D1] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#005fa8]"
            >
              <LayoutDashboard className="h-4 w-4" />
              Open Admin Dashboard
            </button>
            <button
              onClick={() => navigate('/browseplace')}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-gray-300 bg-white px-5 py-3 text-sm font-bold text-gray-700 transition hover:border-[#0072D1] hover:text-[#0072D1]"
            >
              <Search className="h-4 w-4" />
              Browse Services
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-bold text-red-600 transition hover:bg-red-100"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminProfile;
