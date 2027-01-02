import type { ReactNode} from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { User } from '../api';
import { api, getToken, getUser, setToken, setUser, clearAuth } from '../api';
import { authApi } from '../api';
import { clearTutorialSession, getTutorialSession } from '../tutorialSession';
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
    if (import.meta.env.MODE !== 'test' && getToken()) {
      void api.get('/alerts').catch(() => undefined);
    }
    const onCleared = () => setUserState(null);
    window.addEventListener('nova:auth-cleared', onCleared);
    return () => window.removeEventListener('nova:auth-cleared', onCleared);
  }, [refreshUser]);

  const login = async (username: string, password: string, keepSession = false) => {
    const { token, user: userData } = await authApi.login(username, password);
    const normalizedUser = {
      ...userData,
      tutorial_pending: userData.tutorial_pending === true,
    };
    setToken(token, keepSession);
    setUser(normalizedUser, keepSession);
    setUserState(normalizedUser);
  };

  const logout = () => {
    const activeSandbox = getTutorialSession(user?.id);
    if (activeSandbox && getToken()) {
      void api.post('/tutorial/session/cleanup', { session_id: activeSandbox.id }).catch(() => undefined);
    }
    clearTutorialSession(user?.id);
    clearAuth();
    setUserState(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user, login, logout, refreshUser } satisfies AuthContextType}>
      {children}
    </AuthContext.Provider>
  );
}
