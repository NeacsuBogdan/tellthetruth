import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore, type AppRole } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface ProtectedRouteProps {
  allowedRoles?: AppRole[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isOwnerAreaRestricted =
    location.pathname.startsWith('/owner') &&
    Array.isArray(allowedRoles) &&
    allowedRoles.includes('OWNER');

  if (!accessToken || !user) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle>Access restricted</CardTitle>
            <CardDescription>
              {isOwnerAreaRestricted
                ? 'Ask an admin to grant your account the OWNER role from Admin > Overview > User role access.'
                : 'Your account does not have permission for this area.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/">Return home</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
