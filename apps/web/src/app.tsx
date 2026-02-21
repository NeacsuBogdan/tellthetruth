import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AdminLayout } from '@/components/layout/admin-layout';
import { OwnerLayout } from '@/components/layout/owner-layout';
import { PublicLayout } from '@/components/layout/public-layout';
import { RoleLayout } from '@/components/layout/role-layout';
import { queryClient } from '@/lib/query-client';
import { AdminModerationPage, AdminOverviewPage } from '@/pages/admin-pages';
import { HomePage } from '@/pages/home-page';
import { LocationDetailsPage } from '@/pages/location-details-page';
import { LocationsPage } from '@/pages/locations-page';
import { LoginPage } from '@/pages/login-page';
import { NotFoundPage } from '@/pages/not-found-page';
import { OwnerDashboardPage, OwnerLocationDetailsPage, OwnerLocationsPage } from '@/pages/owner-pages';
import { RecommendationsPage } from '@/pages/recommendations-page';
import { RegisterPage } from '@/pages/register-page';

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
        element: <RoleLayout allowedRoles={['OWNER', 'ADMIN']} areaName="Owner area" />,
        children: [
          {
            element: <OwnerLayout />,
            children: [
              {
                index: true,
                element: <OwnerDashboardPage />,
              },
              {
                path: 'locations',
                element: <OwnerLocationsPage />,
              },
              {
                path: 'locations/:id',
                element: <OwnerLocationDetailsPage />,
              },
            ],
          },
        ],
      },
      {
        path: 'admin',
        element: <RoleLayout allowedRoles={['ADMIN']} areaName="Admin area" />,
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
