import { useState } from 'react';
import { Dialog, DialogFieldLabel } from '@/ui/primitives/dialog';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import { useMarkDeployed } from '@/core/hooks/use-lifecycle';

interface Props {
  taskUuid: string;
  open: boolean;
  onClose: () => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function MarkDeployedDialog({ taskUuid, open, onClose }: Props) {
  const [version, setVersion] = useState('');
  const [deployedAt, setDeployedAt] = useState(todayIso());
  const markDeployed = useMarkDeployed();

  const handleConfirm = () => {
    markDeployed.mutate(
      { taskUuid, version: version.trim(), deployedAt: new Date(deployedAt).toISOString() },
      {
        onSuccess: () => {
          setVersion('');
          setDeployedAt(todayIso());
          onClose();
        },
      },
    );
  };

  const confirmDisabled = markDeployed.isPending || !version.trim() || !deployedAt;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => { if (!v) onClose(); }}
      title="Mark as deployed"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={markDeployed.isPending} className="whitespace-nowrap shrink-0">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleConfirm} disabled={confirmDisabled} className="whitespace-nowrap shrink-0">
            {markDeployed.isPending ? 'Deploying…' : 'Mark deployed'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <DialogFieldLabel>Version</DialogFieldLabel>
          <Input
            id="deploy-version"
            placeholder="v1.4.2"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            autoFocus
            aria-label="Deployed version"
            maxLength={64}
          />
        </div>
        <div>
          <DialogFieldLabel>Deployed at</DialogFieldLabel>
          <Input
            id="deploy-date"
            type="date"
            value={deployedAt}
            onChange={(e) => setDeployedAt(e.target.value)}
            aria-label="Deployed at"
          />
        </div>
      </div>
    </Dialog>
  );
}
