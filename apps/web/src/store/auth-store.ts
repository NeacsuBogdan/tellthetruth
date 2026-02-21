import { create } from 'zustand';

export type AppRole = 'GUEST' | 'USER' | 'OWNER' | 'ADMIN';

interface AuthStore {
  role: AppRole;
  isAuthenticated: boolean;
  signInAs: (role: Exclude<AppRole, 'GUEST'>) => void;
  signOut: () => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  role: 'GUEST',
  isAuthenticated: false,
  signInAs: (role) =>
    set({
      role,
      isAuthenticated: true,
    }),
  signOut: () =>
    set({
      role: 'GUEST',
      isAuthenticated: false,
    }),
}));
