import { EmptyState } from '@/components/common/empty-state';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl py-10">
      <EmptyState
        title="Page not found"
        description="The route you requested does not exist."
        actionLabel="Go home"
        actionHref="/"
      />
    </div>
  );
}
