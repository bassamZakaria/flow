import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plane, Plus } from 'lucide-react';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Select, Textarea } from '@/ui/primitives/input';
import { Skeleton } from '@/ui/components/shared/skeleton';
import { EmptyState } from '@/ui/components/shared/empty-state';
import { Dialog } from '@/ui/primitives/dialog';
import { VacationRequestForm } from '@/ui/components/hr/vacation-request-form';
import { VacationRequestRow } from '@/ui/components/hr/vacation-request-row';
import {
  useApproveVacation,
  useCancelVacationRequest,
  useCreateVacationRequest,
  useRejectVacation,
  useVacationRequests,
} from '@/core/hooks/use-hr';
import { useAuth } from '@/core/hooks/use-auth';
import { usersApi } from '@/core/api/endpoints/users.api';
import { VacationRequest, VacationStatus } from '@/core/types/domain';

type Tab = 'mine' | 'approvals' | 'all';

export function HrRequestsPage() {
  const { user: authUser } = useAuth();
  // Fall back to the first user when auth is disabled so the page is usable in dev.
  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list({ pageSize: 100 }),
    enabled: !authUser,
  });
  const user = authUser
    ? { uuid: authUser.uuid }
    : usersData?.items?.[0]
      ? { uuid: usersData.items[0].uuid }
      : null;
  const [tab, setTab] = useState<Tab>('mine');
  const [statusFilter, setStatusFilter] = useState<VacationStatus | ''>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<VacationRequest | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [cancelTarget, setCancelTarget] = useState<VacationRequest | null>(null);

  const mineParams = useMemo(
    () => ({ requesterUuid: user?.uuid, ...(statusFilter ? { status: statusFilter } : {}), pageSize: 50 }),
    [user?.uuid, statusFilter],
  );
  const approvalsParams = useMemo(() => ({ status: VacationStatus.Pending, pageSize: 50 }), []);
  const allParams = useMemo(() => ({ ...(statusFilter ? { status: statusFilter } : {}), pageSize: 50 }), [statusFilter]);

  const mine = useVacationRequests(mineParams, { enabled: tab === 'mine' });
  const approvals = useVacationRequests(approvalsParams, { enabled: tab === 'approvals' });
  const all = useVacationRequests(allParams, { enabled: tab === 'all' });

  const createMut = useCreateVacationRequest();
  const cancelMut = useCancelVacationRequest();
  const approveMut = useApproveVacation();
  const rejectMut = useRejectVacation();

  const data = tab === 'mine' ? mine.data : tab === 'approvals' ? approvals.data : all.data;
  const loading = tab === 'mine' ? mine.isLoading : tab === 'approvals' ? approvals.isLoading : all.isLoading;

  function handleApprove(r: VacationRequest) {
    if (!user) return;
    approveMut.mutate({ uuid: r.uuid, deciderUuid: user.uuid });
  }
  function handleReject(r: VacationRequest) {
    if (!user) return;
    setRejectNote('');
    setRejectTarget(r);
  }
  function submitReject() {
    if (!user || !rejectTarget) return;
    const note = rejectNote.trim() || undefined;
    rejectMut.mutate(
      { uuid: rejectTarget.uuid, deciderUuid: user.uuid, note },
      {
        onSuccess: () => {
          setRejectTarget(null);
          setRejectNote('');
        },
      },
    );
  }
  function handleCancel(r: VacationRequest) {
    setCancelTarget(r);
  }
  function submitCancel() {
    if (!cancelTarget) return;
    cancelMut.mutate(cancelTarget.uuid, {
      onSuccess: () => setCancelTarget(null),
    });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
            <Plane size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">My Time Off</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Request, track, and manage vacations.</p>
          </div>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="whitespace-nowrap shrink-0">
          <Plus size={16} aria-hidden="true" /> New request
        </Button>
      </div>

      <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
        <TabBtn active={tab === 'mine'} onClick={() => setTab('mine')} label="My requests" />
        <TabBtn active={tab === 'approvals'} onClick={() => setTab('approvals')} label="Pending approvals" />
        <TabBtn active={tab === 'all'} onClick={() => setTab('all')} label="All requests" />
      </div>

      {tab !== 'approvals' && (
        <Card className="flex flex-wrap items-end gap-4 p-4">
          <div className="min-w-0 flex-1 sm:flex-initial">
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Status</label>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as VacationStatus | '')}
              className="sm:w-48"
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              <option value={VacationStatus.Pending}>Pending</option>
              <option value={VacationStatus.Approved}>Approved</option>
              <option value={VacationStatus.Rejected}>Rejected</option>
              <option value={VacationStatus.Cancelled}>Cancelled</option>
            </Select>
          </div>
        </Card>
      )}

      {loading && (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
        </div>
      )}

      {!loading && (!data || data.items.length === 0) && (
        <EmptyState
          icon={Plane}
          title={tab === 'approvals' ? 'No pending approvals' : 'No requests yet'}
          description={tab === 'mine' ? 'Create your first time-off request above.' : undefined}
        />
      )}

      {!loading && data && data.items.length > 0 && (
        <div className="space-y-2">
          {data.items.map((r) => (
            <VacationRequestRow
              key={r.uuid}
              request={r}
              showRequester={tab !== 'mine'}
              onApprove={tab === 'approvals' || tab === 'all' ? handleApprove : undefined}
              onReject={tab === 'approvals' || tab === 'all' ? handleReject : undefined}
              onCancel={tab === 'mine' ? handleCancel : undefined}
              actionsDisabled={approveMut.isPending || rejectMut.isPending || cancelMut.isPending}
            />
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title="New time-off request">
        <VacationRequestForm
          submitting={createMut.isPending}
          onSubmit={(vals) => {
            if (!user) return;
            createMut.mutate(
              { requesterUuid: user.uuid, ...vals },
              {
                onSuccess: () => {
                  setCreateOpen(false);
                },
              },
            );
          }}
        />
      </Dialog>

      <Dialog
        open={!!rejectTarget}
        onOpenChange={(o) => {
          if (!o) {
            setRejectTarget(null);
            setRejectNote('');
          }
        }}
        title="Reject request"
      >
        <div className="space-y-4" data-cy="reject-dialog">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Add an optional note explaining why this request is being rejected.
          </p>
          <div>
            <label
              htmlFor="reject-note"
              className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400"
            >
              Rejection note
            </label>
            <Textarea
              id="reject-note"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Optional reason visible to the requester"
              aria-label="Rejection note"
              data-cy="reject-note"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setRejectTarget(null);
                setRejectNote('');
              }}
              className="whitespace-nowrap shrink-0"
              disabled={rejectMut.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={submitReject}
              className="whitespace-nowrap shrink-0"
              disabled={rejectMut.isPending}
              data-cy="reject-submit"
            >
              {rejectMut.isPending ? 'Rejecting…' : 'Reject'}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={!!cancelTarget}
        onOpenChange={(o) => {
          if (!o) setCancelTarget(null);
        }}
        title="Cancel request"
      >
        <div className="space-y-4" data-cy="cancel-dialog">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to cancel this time-off request? This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCancelTarget(null)}
              className="whitespace-nowrap shrink-0"
              disabled={cancelMut.isPending}
            >
              Keep request
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={submitCancel}
              className="whitespace-nowrap shrink-0"
              disabled={cancelMut.isPending}
              data-cy="cancel-confirm"
            >
              {cancelMut.isPending ? 'Cancelling…' : 'Confirm cancel'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function TabBtn({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
        active
          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
          : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
      }`}
    >
      {label}
    </button>
  );
}
