import { useContext } from 'react';
import { AuthContext } from '../contexts/AuthContext';

// Returns authentication state or throws when used outside its provider.
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};