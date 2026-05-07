/**
 * Primitives barrel — the only public surface for the design system.
 *
 * Composites and pages MUST import from here (or `@/ui/atoms`) and never
 * reach into individual primitive files. This makes refactors and design-system
 * swaps a single-import-path change.
 */

export { Avatar } from './avatar';
export { Badge } from './badge';
export { Button } from './button';
export { Callout } from './callout';
export { Card } from './card';
export { Checkbox } from './checkbox';
export { Chip } from './chip';
export { Dialog, DialogFieldLabel } from './dialog';
export { EmptyState, InlineEmpty } from './empty-state';
export { Input, Textarea, Select } from './input';
export { Menu, MenuItem, MenuSeparator } from './menu';
export { NumberInput } from './number-input';
export { Pagination } from './pagination';
export { ProgressBar } from './progress-bar';
export { SideSheet } from './side-sheet';
export {
  Skeleton,
  SkeletonTable,
  SkeletonTreeTable,
  SkeletonCard,
  SkeletonDashboard,
  SkeletonBoard,
  SkeletonCalendar,
  SkeletonSearchResults,
} from './skeleton';
export { Spinner, PageSpinner } from './spinner';
export { Switch } from './switch';
export { Tooltip } from './tooltip';
