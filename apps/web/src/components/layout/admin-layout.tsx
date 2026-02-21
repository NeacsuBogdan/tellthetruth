import { SectionLayout } from './section-layout';

const adminNavItems = [
  { to: '/admin', label: 'Overview' },
  { to: '/admin/moderation', label: 'Moderation' },
];

export function AdminLayout() {
  return (
    <SectionLayout
      title="Admin Area"
      description="Moderation queue and platform oversight tools."
      navItems={adminNavItems}
    />
  );
}
