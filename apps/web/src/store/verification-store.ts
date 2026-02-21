import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface StoredPermit {
  permitId: string;
  locationId: string;
  locationPublicId: string;
  method: 'GPS' | 'GPS+PIN';
  expiresAt: string;
  distanceMeters: number;
  issuedAt: string;
}

interface VerificationStore {
  permitsByLocationPublicId: Record<string, StoredPermit>;
  savePermit: (permit: StoredPermit) => void;
  clearPermit: (locationPublicId: string) => void;
}

export const useVerificationStore = create<VerificationStore>()(
  persist(
    (set) => ({
      permitsByLocationPublicId: {},
      savePermit: (permit) =>
        set((state) => ({
          permitsByLocationPublicId: {
            ...state.permitsByLocationPublicId,
            [permit.locationPublicId]: permit,
          },
        })),
      clearPermit: (locationPublicId) =>
        set((state) => {
          const next = { ...state.permitsByLocationPublicId };
          delete next[locationPublicId];
          return { permitsByLocationPublicId: next };
        }),
    }),
    {
      name: 'tellthetruth-verification-permits',
    },
  ),
);
