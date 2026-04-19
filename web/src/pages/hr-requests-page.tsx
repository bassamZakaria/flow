import { useMemo, useState } from 'react';
import { Plane, Plus } from 'lucide-react';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Select } from '@/ui/primitives/input';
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
import { VacationRequest, VacationStatus } from '@/core/types/domain';

type Tab = 'mine' | 'approvals' | 'all';

export function HrRequestsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('mine');
  const [statusFilter, setStatusFilter] = useState<VacationStatus | ''>('');
  const [createOpen, setCreateOpen] = useState(false);

  const mineParams = useMemo(
    () => ({ requesterUuid: user?.uuid, ...(statusFilter ? { status: statusFilter } : {}), pageSize: 50 }),
    [user?.uuid, statusFilter],
  );
  const approvalsParams = useMemo(() => ({ status: VacationStatus.Pending, pageSize: 50 }), []);
  const allParams = useMemo(() => ({ ...(statusFilter ? { status: statusFilter } : {}), pageSize: 50 }), [statusFilter]);

  const mine = useVacationRequests(tab === 'mine' ? mineParams : { requesterUuid: '__none__' });
  const approvals = useVacationRequests(tab === 'approvals' ? approvalsParams : { status: VacationStatus.Pending, pageSize: 1 });
  const all = useVacationRequests(tab === 'all' ? allParams : { pageSize: 1 });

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
    const note = window.prompt('Optional rejection note:') ?? undefined;
    rejectMut.mutate({ uuid: r.uuid, deciderUuid: user.uuid, note });
  }
  function handleCancel(r: VacationRequest) {
    if (!window.confirm('Cancel this request?')) return;
    cancelMut.mutate(r.uuid);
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
