import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/common/empty-state';

export function AdminOverviewPage() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Platform metrics placeholder</CardTitle>
          <CardDescription>
            Reports, hidden content count, and verification metrics will be connected in Stage 7.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}

export function AdminModerationPage() {
  return (
    <div className="space-y-4">
      <EmptyState
        title="No reported content in this preview"
        description="Report actions and moderation workflows land in Stage 7."
        actionLabel="Back to admin overview"
        actionHref="/admin"
      />
    </div>
  );
}
