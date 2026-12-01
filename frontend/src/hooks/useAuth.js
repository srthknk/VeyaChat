import { useCallback } from 'react';
import { useAuthStore } from '../store/index.js';
import { authService } from '../services/index.js';

export const useAuth = () => {
  const { user, token, isLoading, error, setUser, setToken, logout } = useAuthStore();

  const handleLogout = useCallback(async () => {
    try {
      await authService.logout();
      await logout();
    } catch (error) {
      console.error('Logout error:', error);
    }
  }, [logout]);

  return {
    user,
    token,
    setUser,
    setToken,
    isLoading,
    error,
    logout: handleLogout,
    isAuthenticated: !!token || !!user,
  };
};
