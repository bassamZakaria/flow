import { Button, EmptyState } from '@/ui/primitives';

export interface TaskFeedEmptyProps {
  hasFilters: boolean;
  onClearFilters?: () => void;
  onCreate?: () => void;
}

export function TaskFeedEmpty({ hasFilters, onClearFilters, onCreate }: TaskFeedEmptyProps) {
  if (hasFilters) {
    return (
      <div className="py-12">
        <EmptyState
          icon="Filter"
          title="No tasks match these filters"
          description="Try clearing filters or broadening the search."
          action={
            onClearFilters ? (
              <Button variant="secondary" size="sm" onClick={onClearFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }
  return (
    <div className="py-12">
      <EmptyState
        icon="ListTodo"
        title="No tasks yet"
        description="Create your first task to get started."
        action={
          onCreate ? (
            <Button size="sm" onClick={onCreate}>
              New task
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
