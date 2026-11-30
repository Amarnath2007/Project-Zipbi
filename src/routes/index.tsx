import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { NormalAdminLayout } from '@/components/layout/NormalAdminLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { OverviewPage } from '@/features/super-admin/overview/OverviewPage';
import { BusinessesPage } from '@/features/super-admin/businesses/BusinessesPage';
import { ReviewQueuePage } from '@/features/super-admin/reviews/ReviewQueuePage';
import { useAuth } from '@/features/auth/AuthContext';

// Code-split heavy routes (Leaflet maps, 5-step wizards, etc.)
const AddEditBusinessPage = lazy(() => 
  import('@/features/super-admin/businesses/wizard/AddEditBusinessPage').then(m => ({ default: m.AddEditBusinessPage }))
);
const BusinessDetailsPage = lazy(() => 
  import('@/features/super-admin/businesses/BusinessDetailsPage').then(m => ({ default: m.BusinessDetailsPage }))
);
const ReviewDetailPage = lazy(() => 
  import('@/features/super-admin/reviews/ReviewDetailPage').then(m => ({ default: m.ReviewDetailPage }))
);
const AdminTeamPage = lazy(() => 
  import('@/features/super-admin/team/AdminTeamPage').then(m => ({ default: m.AdminTeamPage }))
);
const ActivityLogsPage = lazy(() => 
  import('@/features/super-admin/activity/ActivityLogsPage').then(m => ({ default: m.ActivityLogsPage }))
);
const SettingsPage = lazy(() => 
  import('@/features/super-admin/settings/SettingsPage').then(m => ({ default: m.SettingsPage }))
);
const PublicDirectoryPage = lazy(() => 
  import('@/features/directory/PublicDirectoryPage').then(m => ({ default: m.PublicDirectoryPage }))
);
const AcceptInvitePage = lazy(() => 
  import('@/features/auth/AcceptInvitePage').then(m => ({ default: m.AcceptInvitePage }))
);

// Normal Admin Screens
const NormalAdminHomePage = lazy(() => 
  import('@/features/normal-admin/home/NormalAdminHomePage').then(m => ({ default: m.NormalAdminHomePage }))
);
const MyListingsPage = lazy(() => 
  import('@/features/normal-admin/listings/MyListingsPage').then(m => ({ default: m.MyListingsPage }))
);
const ListingDetailsPage = lazy(() => 
  import('@/features/normal-admin/listings/ListingDetailsPage').then(m => ({ default: m.ListingDetailsPage }))
);
const NormalAdminWizardPage = lazy(() => 
  import('@/features/normal-admin/wizard/NormalAdminWizardPage').then(m => ({ default: m.NormalAdminWizardPage }))
);
const NormalAdminActivityPage = lazy(() => 
  import('@/features/normal-admin/activity/NormalAdminActivityPage').then(m => ({ default: m.NormalAdminActivityPage }))
);
const NormalAdminProfilePage = lazy(() => 
  import('@/features/normal-admin/profile/NormalAdminProfilePage').then(m => ({ default: m.NormalAdminProfilePage }))
);

const PageLoaderFallback = () => (
  <div className="w-full py-16 flex items-center justify-center">
    <div className="w-7 h-7 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
  </div>
);

function RootRedirect() {
  const { isAuthenticated, role, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (role === 'SUPER_ADMIN') {
    return <Navigate to="/super-admin/overview" replace />;
  }

  return <Navigate to="/admin/home" replace />;
}

export const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<PageLoaderFallback />}>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/explore" element={<PublicDirectoryPage />} />
        <Route path="/directory" element={<Navigate to="/explore" replace />} />
        <Route path="/cafes" element={<Navigate to="/explore" replace />} />
        <Route path="/auth/accept-invite" element={<AcceptInvitePage />} />

        {/* Normal Admin Protected Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
              <NormalAdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/admin/home" replace />} />
          <Route path="home" element={<NormalAdminHomePage />} />
          <Route path="listings" element={<MyListingsPage />} />
          <Route path="listings/:id" element={<ListingDetailsPage />} />
          <Route path="businesses/new" element={<NormalAdminWizardPage />} />
          <Route path="activity" element={<NormalAdminActivityPage />} />
          <Route path="profile" element={<NormalAdminProfilePage />} />
        </Route>

        {/* Super Admin Protected Routes */}
        <Route
          path="/super-admin"
          element={
            <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/super-admin/overview" replace />} />
          <Route path="overview" element={<OverviewPage />} />
          <Route path="businesses" element={<BusinessesPage />} />
          <Route path="businesses/new" element={<AddEditBusinessPage />} />
          <Route path="businesses/:id" element={<BusinessDetailsPage />} />
          <Route path="businesses/:id/edit" element={<AddEditBusinessPage />} />
          <Route path="reviews" element={<ReviewQueuePage />} />
          <Route path="reviews/:id" element={<ReviewDetailPage />} />
          <Route path="reviews/:id/edit" element={<AddEditBusinessPage />} />
          <Route path="team" element={<AdminTeamPage />} />
          <Route path="activity" element={<ActivityLogsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        {/* Root & Catch-all */}
        <Route path="/" element={<RootRedirect />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};
