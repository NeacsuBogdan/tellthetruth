import { Link, Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface SectionLayoutProps {
  title: string;
  description: string;
  navItems: Array<{ to: string; label: string }>;
}

export function SectionLayout({ title, description, navItems }: SectionLayoutProps) {
  const location = useLocation();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <nav className="flex flex-wrap gap-2 rounded-md border border-border bg-card p-2">
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              'rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors duration-150',
              location.pathname === item.to && 'bg-muted text-foreground',
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
