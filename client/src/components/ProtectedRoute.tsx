import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { UserRole } from '../types/index.ts';

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case 'candidate':
      return '/candidate';
    case 'hr':
      return '/hr';
    case 'company_admin':
      return '/company';
    case 'platform_admin':
      return '/admin';
    default:
      return '/';
  }
}

export function ProtectedRoute({
  allowedRoles,
  requireApprovedHR = false,
  children,
}: {
  allowedRoles?: UserRole[];
  requireApprovedHR?: boolean;
  children: React.ReactNode;
}) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  if (requireApprovedHR && user.role === 'hr' && user.hrVerificationStatus !== 'approved') {
    return <Navigate to="/hr" replace />;
  }

  return <>{children}</>;
}
