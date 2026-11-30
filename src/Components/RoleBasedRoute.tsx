import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

interface RoleBasedRouteProps {
  children: React.ReactNode;
  allowedRoles: Array<'seeker' | 'service_provider' | 'admin'>;
  fallback?: React.ReactNode;
  redirectTo?: string;
  requireVerifiedProvider?: boolean;
}

// Restricts a route to selected roles and verified providers when required.
const RoleBasedRoute: React.FC<RoleBasedRouteProps> = ({ 
  children, 
  allowedRoles, 
  fallback,
  redirectTo,
  requireVerifiedProvider = false,
}) => {
  const { currentUser, userProfile, userRole, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to={redirectTo || '/selectrole'} state={{ from: location }} replace />;
  }

  if (userRole && !allowedRoles.includes(userRole)) {
    if (fallback) {
      return <>{fallback}</>;
    }
    
    if (userRole === 'seeker') {
      return <Navigate to="/" replace />;
    } else if (userRole === 'service_provider') {
      return <Navigate to="/profile" replace />;
    } else if (userRole === 'admin') {
      return <Navigate to="/admin/dashboard" replace />;
    }
    
    return <Navigate to="/selectrole" replace />;
  }

  if (requireVerifiedProvider && (
    userRole !== 'service_provider'
    || userProfile?.verification_status !== 'approved'
    || userProfile.isVerified !== true
  )) {
    return <Navigate to="/profile" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default RoleBasedRoute;