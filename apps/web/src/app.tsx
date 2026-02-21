import { QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy } from 'react';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { AdminLayout } from '@/components/layout/admin-layout';
import { OwnerLayout } from '@/components/layout/owner-layout';
import { PublicLayout } from '@/components/layout/public-layout';
import { queryClient } from '@/lib/query-client';
import { AdminModerationPage, AdminOverviewPage } from '@/pages/admin-pages';
import { HomePage } from '@/pages/home-page';
import { LocationDetailsPage } from '@/pages/location-details-page';
import { LocationsPage } from '@/pages/locations-page';
import { LoginPage } from '@/pages/login-page';
import { NotFoundPage } from '@/pages/not-found-page';
import { RecommendationsPage } from '@/pages/recommendations-page';
import { RegisterPage } from '@/pages/register-page';
import { Skeleton } from '@/components/ui/skeleton';

const OwnerDashboardPage = lazy(async () => {
  const module = await import('@/pages/owner-pages');
  return { default: module.OwnerDashboardPage };
});

const OwnerLocationsPage = lazy(async () => {
  const module = await import('@/pages/owner-pages');
  return { default: module.OwnerLocationsPage };
});

const OwnerLocationDetailsPage = lazy(async () => {
  const module = await import('@/pages/owner-pages');
  return { default: module.OwnerLocationDetailsPage };
});

const VerificationPage = lazy(async () => {
  const module = await import('@/pages/verification-page');
  return { default: module.VerificationPage };
});

function RouteLoading() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      {
        index: true,
        element: <HomePage />,
      },
      {
        path: 'locations',
        element: <LocationsPage />,
      },
      {
        path: 'locations/:publicId',
        element: <LocationDetailsPage />,
      },
      {
        path: 'locations/:publicId/verify',
        element: (
          <Suspense fallback={<RouteLoading />}>
            <VerificationPage />
          </Suspense>
        ),
      },
      {
        path: 'recommendations',
        element: <RecommendationsPage />,
      },
      {
        path: 'auth/login',
        element: <LoginPage />,
      },
      {
        path: 'auth/register',
        element: <RegisterPage />,
      },
      {
        path: 'owner',
        element: <ProtectedRoute allowedRoles={['OWNER', 'ADMIN']} />,
        children: [
          {
            element: <OwnerLayout />,
            children: [
              {
                index: true,
                element: (
                  <Suspense fallback={<RouteLoading />}>
                    <OwnerDashboardPage />
                  </Suspense>
                ),
              },
              {
                path: 'locations',
                element: (
                  <Suspense fallback={<RouteLoading />}>
                    <OwnerLocationsPage />
                  </Suspense>
                ),
              },
              {
                path: 'locations/:id',
                element: (
                  <Suspense fallback={<RouteLoading />}>
                    <OwnerLocationDetailsPage />
                  </Suspense>
                ),
              },
            ],
          },
        ],
      },
      {
        path: 'admin',
        element: <ProtectedRoute allowedRoles={['ADMIN']} />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              {
                index: true,
                element: <AdminOverviewPage />,
              },
              {
                path: 'moderation',
                element: <AdminModerationPage />,
              },
            ],
          },
        ],
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}
