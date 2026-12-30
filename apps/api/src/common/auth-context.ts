import type { GlobalRole } from '@sos/shared';

export interface AuthContext {
  userId: string;
  sessionId: string;
  roles: GlobalRole[];
  activeCabinetId: string | null;
  professionalProfileId: string | null;
  mfaEnabled: boolean;
  mfaVerifiedAt: Date | null;
}
