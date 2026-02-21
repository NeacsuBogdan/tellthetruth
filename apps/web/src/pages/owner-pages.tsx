import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/common/empty-state';

export function OwnerDashboardPage() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Analytics preview</CardTitle>
          <CardDescription>Owner analytics cards and trends are delivered in Stage 8.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-border bg-muted/20 p-4 text-sm">Views: --</div>
          <div className="rounded-md border border-border bg-muted/20 p-4 text-sm">Favorites: --</div>
          <div className="rounded-md border border-border bg-muted/20 p-4 text-sm">Verified reviews: --</div>
        </CardContent>
      </Card>
    </div>
  );
}

export function OwnerLocationsPage() {
  return (
    <div className="space-y-4">
      <EmptyState
        title="No owner locations yet"
        description="Location management UI with media upload arrives in Stage 4."
        actionLabel="Back to home"
        actionHref="/"
      />
    </div>
  );
}

export function OwnerLocationDetailsPage() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Edit flow placeholder</CardTitle>
          <CardDescription>
            Pin-on-map editing, verification settings, and media management are introduced in Stage 4-5.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
