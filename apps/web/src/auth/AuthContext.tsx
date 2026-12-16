import { createContext, ReactNode, useContext, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api/client';
import { cart, setCartOwner } from '../pages/orders/cart';
import { AuthUser } from './types';

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
const ME_KEY = ['auth', 'me'];

/** Asks the server who is logged in (the token itself is in an httpOnly cookie). */
async function fetchMe(): Promise<AuthUser | null> {
  try {
    return (await api.get<{ user: AuthUser }>('/auth/me')).user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ME_KEY, queryFn: fetchMe });
  const userId = me.data?.id ?? null;

  // Each user sees only their own cart.
  useEffect(() => setCartOwner(userId), [userId]);

  const loginMutation = useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api.post<{ user: AuthUser }>('/auth/login', input),
    onSuccess: ({ user }) => queryClient.setQueryData(ME_KEY, user),
  });

  const logoutMutation = useMutation({
    mutationFn: () => api.post<void>('/auth/logout'),
    onSuccess: () => {
      cart.clear(); // the next person on this browser starts with an empty cart
      queryClient.clear();
      queryClient.setQueryData(ME_KEY, null);
    },
  });

  const value: AuthState = {
    user: me.data ?? null,
    isLoading: me.isLoading,
    login: async (email, password) => (await loginMutation.mutateAsync({ email, password })).user,
    logout: () => logoutMutation.mutateAsync(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
