import { Button } from '@/ui/primitives/button';
import { Avatar } from '@/ui/components/shared/avatar';
import { VacationStatusBadge } from './vacation-status-badge';
import { VacationTypeBadge } from './vacation-type-badge';
import { VacationRequest, VacationStatus } from '@/core/types/domain';

interface Props {
  request: VacationRequest;
  showRequester?: boolean;
  onApprove?: (r: VacationRequest) => void;
  onReject?: (r: VacationRequest) => void;
  onCancel?: (r: VacationRequest) => void;
  actionsDisabled?: boolean;
}

export function VacationRequestRow({ request, showRequester, onApprove, onReject, onCancel, actionsDisabled }: Props) {
  const days = daysBetween(request.startDate, request.endDate);
  const canCancel =
    onCancel && (request.status === VacationStatus.Pending || request.status === VacationStatus.Approved);
  const canDecide = request.status === VacationStatus.Pending && (onApprove || onReject);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
      {showRequester && request.requester && (
        <div className="flex min-w-0 items-center gap-2">
          <Avatar
            name={`${request.requester.firstName} ${request.requester.lastName}`}
            src={request.requester.avatarUrl}
            size="sm"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
              {request.requester.firstName} {request.requester.lastName}
            </div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">{request.requester.email}</div>
          </div>
        </div>
      )}

      <VacationTypeBadge type={request.type} />
      <VacationStatusBadge status={request.status} />

      <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
        {formatDate(request.startDate)}
        {request.endDate !== request.startDate && ` – ${formatDate(request.endDate)}`}
        <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">({days} day{days > 1 ? 's' : ''})</span>
      </div>

      {request.reason && (
        <div className="min-w-0 flex-1 truncate text-xs text-slate-500 dark:text-slate-400">“{request.reason}”</div>
      )}

      {request.googleSyncStatus === 'FAILED' && (
        <span className="text-xs text-amber-600 dark:text-amber-400">Google sync failed</span>
      )}
      {request.googleSyncStatus === 'PENDING' && (
        <span className="text-xs text-slate-500 dark:text-slate-400">Google not connected</span>
      )}

      <div className="ml-auto flex items-center gap-2">
        {canDecide && onApprove && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => onApprove(request)}
            disabled={actionsDisabled}
            className="whitespace-nowrap shrink-0"
          >
            Approve
          </Button>
        )}
        {canDecide && onReject && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onReject(request)}
            disabled={actionsDisabled}
            className="whitespace-nowrap shrink-0"
          >
            Reject
          </Button>
        )}
        {canCancel && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onCancel!(request)}
            disabled={actionsDisabled}
            className="whitespace-nowrap shrink-0"
          >
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function daysBetween(startIso: string, endIso: string): number {
  const a = new Date(`${startIso}T00:00:00`);
  const b = new Date(`${endIso}T00:00:00`);
  return Math.floor((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}
