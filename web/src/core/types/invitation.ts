import type { WorkspaceRole } from './domain';

export enum InvitationStatus {
  Pending = 'PENDING',
  Accepted = 'ACCEPTED',
  Expired = 'EXPIRED',
  Revoked = 'REVOKED',
}

export enum InvitationMode {
  EmailLink = 'EMAIL_LINK',
  PreRegister = 'PRE_REGISTER',
}

export interface Invitation {
  uuid: string;
  email: string;
  role: WorkspaceRole;
  status: InvitationStatus;
  mode: InvitationMode;
  expiresAt: string;
  createdAt: string;
  acceptedAt: string | null;
  invitedBy?: { uuid: string; firstName: string; lastName: string; email: string } | null;
}

export interface InvitationResult {
  email: string;
  status: 'created' | 'skipped-already-member' | 'skipped-duplicate' | 'error';
  message?: string;
}
