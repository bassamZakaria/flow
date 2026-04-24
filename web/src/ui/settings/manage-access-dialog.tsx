import { Dialog } from '@/ui/primitives/dialog';
import { AllowlistSection } from '@/ui/settings/allowlist-section';
import type { AllowlistResourceType } from '@/core/types/allowlist';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  resourceType: AllowlistResourceType;
  resourceUuid: string;
  resourceName: string;
  canEdit: boolean;
}

export function ManageAccessDialog({
  open,
  onOpenChange,
  resourceType,
  resourceUuid,
  resourceName,
  canEdit,
}: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Manage access — ${resourceName}`}
      size="md"
    >
      <AllowlistSection
        resourceType={resourceType}
        resourceUuid={resourceUuid}
        canEdit={canEdit}
      />
    </Dialog>
  );
}
