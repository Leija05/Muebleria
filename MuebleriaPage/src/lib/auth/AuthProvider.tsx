import type { ReactNode} from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { User } from '../api';
import { getToken, getUser, setToken, setUser, clearAuth } from '../api';
import { authApi } from '../api';
import { AuthContext, type AuthContextType } from './AuthContext';

function initializeAuth(): { user: User | null; isLoading: boolean } {
  const storedUser = getUser();
  const storedToken = getToken();

  if (storedUser && storedToken) {
    return { user: storedUser, isLoading: false };
  }
  return { user: null, isLoading: false };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => initializeAuth().user);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const init = initializeAuth();
    setUserState(init.user);
    setIsLoading(init.isLoading);
  }, []);

  const refreshUser = useCallback(() => {
    const init = initializeAuth();
    setUserState(init.user);
    setIsLoading(init.isLoading);
    return Promise.resolve();
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (username: string, password: string) => {
    const { token, user: userData } = await authApi.login(username, password);
    const normalizedUser = {
      ...userData,
      tutorial_pending: userData.tutorial_pending ?? ['admin', 'vendedor', 'repartidor'].includes(userData.role),
    };
    setToken(token);
    setUser(normalizedUser);
    setUserState(normalizedUser);
  };

  const logout = () => {
    clearAuth();
    setUserState(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user, login, logout, refreshUser } satisfies AuthContextType}>
      {children}
    </AuthContext.Provider>
  );
}
