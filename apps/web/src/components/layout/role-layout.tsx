import { Link, Outlet } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { useAuthStore, type AppRole } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface RoleLayoutProps {
  allowedRoles: AppRole[];
  areaName: string;
}

export function RoleLayout({ allowedRoles, areaName }: RoleLayoutProps) {
  const { role } = useAuthStore();
  const hasAccess = allowedRoles.includes(role);

  if (!hasAccess) {
    return (
      <div className="space-y-4">
        <Card className="border-dashed">
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-muted">
              <LockKeyhole className="h-5 w-5 text-muted-foreground" />
            </div>
            <CardTitle>{areaName} is gated</CardTitle>
            <CardDescription>
              Use the demo role switcher in the header to preview role-based placeholders.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild>
              <Link to="/auth/login">Go to auth</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
