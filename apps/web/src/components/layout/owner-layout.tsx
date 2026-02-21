import { SectionLayout } from './section-layout';

const ownerNavItems = [
  { to: '/owner', label: 'Dashboard' },
  { to: '/owner/locations', label: 'Locations' },
];

export function OwnerLayout() {
  return (
    <SectionLayout
      title="Owner Area"
      description="Manage listings, verification settings, media, and analytics."
      navItems={ownerNavItems}
    />
  );
}
