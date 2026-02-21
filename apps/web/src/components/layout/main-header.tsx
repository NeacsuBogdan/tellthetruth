import { Link, NavLink } from 'react-router-dom';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { useAuthStore, type AppRole } from '@/store/auth-store';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/', label: 'Home' },
  { to: '/locations', label: 'Locations' },
  { to: '/recommendations', label: 'Recommendations' },
];

const roleOptions: AppRole[] = ['GUEST', 'USER', 'OWNER', 'ADMIN'];

export function MainHeader() {
  const { role, isAuthenticated, signInAs, signOut } = useAuthStore();

  const handleRoleChange = (nextRole: AppRole) => {
    if (nextRole === 'GUEST') {
      signOut();
      return;
    }
    signInAs(nextRole);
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
          <div className="hidden items-center gap-2 rounded-md border border-border bg-card px-2 py-1 md:flex">
            <Sparkles className="h-4 w-4 text-primary" />
            <label className="text-xs text-muted-foreground" htmlFor="role-switcher">
              Demo role
            </label>
            <select
              id="role-switcher"
              className="rounded border border-border bg-background px-2 py-1 text-xs"
              value={role}
              onChange={(event) => handleRoleChange(event.target.value as AppRole)}
            >
              {roleOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <Link
            to={isAuthenticated ? '/auth/login' : '/auth/register'}
            className="rounded-md border border-border px-3 py-2 text-sm transition-colors duration-150 hover:bg-muted"
          >
            {isAuthenticated ? 'Switch account' : 'Get started'}
          </Link>
        </div>
      </div>
    </header>
  );
}
