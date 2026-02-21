import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LogOut, ShieldCheck, UserCircle } from 'lucide-react';
import { logout } from '@/api/auth-service';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';

const baseNavItems = [
  { to: '/', label: 'Home' },
  { to: '/locations', label: 'Locations' },
  { to: '/recommendations', label: 'Recommendations' },
];

export function MainHeader() {
  const user = useAuthStore((state) => state.user);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const clearSession = useAuthStore((state) => state.clearSession);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const navItems = [...baseNavItems];
  if (user?.role === 'OWNER' || user?.role === 'ADMIN') {
    navItems.push({ to: '/owner', label: 'Owner' });
  }
  if (user?.role === 'ADMIN') {
    navItems.push({ to: '/admin', label: 'Admin' });
  }

  const handleLogout = async () => {
    setIsLoggingOut(true);

    if (refreshToken) {
      try {
        await logout({ refreshToken });
      } catch {
        // Local session is cleared even if backend logout fails.
      }
    }

    clearSession();
    setIsLoggingOut(false);
  };

  return (
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background/90 backdrop-blur">
      <div className="container flex h-16 items-center justify-between">
        <div className="flex items-center gap-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <ShieldCheck className="h-4 w-4" />
            </span>
            TellTheTruth
          </Link>
          <nav className="hidden gap-2 md:flex">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors duration-150',
                    isActive && 'bg-muted text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <div className="hidden items-center gap-2 rounded-md border border-border bg-card px-3 py-2 md:flex">
                <UserCircle className="h-4 w-4 text-primary" />
                <p className="text-xs text-muted-foreground">{user.email}</p>
                <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                  {user.role}
                </span>
              </div>
              <Button variant="outline" size="sm" onClick={() => void handleLogout()} disabled={isLoggingOut}>
                <LogOut className="h-4 w-4" />
                {isLoggingOut ? 'Signing out...' : 'Logout'}
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/auth/login"
                className="rounded-md border border-border px-3 py-2 text-sm transition-colors duration-150 hover:bg-muted"
              >
                Login
              </Link>
              <Button asChild size="sm">
                <Link to="/auth/register">Register</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
