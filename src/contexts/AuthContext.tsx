import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { userService } from '../services/userService';

type CurrentUser = User & {
  uid: string;
  displayName?: string;
  photoURL?: string;
};

interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  profilePicture?: string;
  profileImage?: string;
  profileImageUrl?: string;
  profilePhoto?: string;
  avatar?: string;
  avatarUrl?: string;
  imageUrl?: string;
  image?: string;
  firstName?: string;
  lastName?: string;
  role: 'seeker' | 'service_provider' | 'admin';
  phoneNumber?: string;
  address?: string;
  nic?: string;
  verification_status?: 'pending' | 'approved' | 'rejected';
  isVerified?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

interface AuthContextType {
  currentUser: CurrentUser | null;
  userProfile: UserProfile | null;
  userRole: 'seeker' | 'service_provider' | 'admin' | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  beginPasswordRecovery: () => void;
  cancelPasswordRecovery: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

// Provides authentication state and streams the signed-in user's profile.
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const { pathname } = useLocation();
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userRole, setUserRole] = useState<'seeker' | 'service_provider' | 'admin' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const passwordRecoveryActive = useRef(false);

  const beginPasswordRecovery = useCallback(() => {
    passwordRecoveryActive.current = true;
    setCurrentUser(null);
    setUserProfile(null);
    setUserRole(null);
    setLoading(false);
    setError(null);
  }, []);

  const cancelPasswordRecovery = useCallback(async () => {
    if (!passwordRecoveryActive.current) return;

    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
    if (signOutError) throw signOutError;

    passwordRecoveryActive.current = false;
    setCurrentUser(null);
    setUserProfile(null);
    setUserRole(null);
    setLoading(false);
    setError(null);
  }, []);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;
    let disposed = false;
    let activeProfileUserId: string | null | undefined;

    // Syncs the current user and subscribes to their profile updates.
    const loadUserProfile = (user: User | null) => {
      const nextUserId = user?.id ?? null;
      setCurrentUser(user ? {
        ...user,
        uid: user.id,
        displayName: user.user_metadata?.full_name || user.user_metadata?.displayName,
        photoURL: user.user_metadata?.avatar_url || user.user_metadata?.photoURL,
      } : null);
      if (activeProfileUserId === nextUserId) return;
      activeProfileUserId = nextUserId;
      setLoading(true);
      setError(null);

      unsubscribeProfile?.();
      unsubscribeProfile = null;
      setUserProfile(null);
      setUserRole(null);

      if (user) {
        unsubscribeProfile = userService.getUserStream(
          user.id,
          (profile) => {
            if (disposed) return;
            const profileImage = profile?.profilePicture || profile?.photoURL || user.user_metadata?.avatar_url || '';
            const nextProfile = profile
              ? { ...profile, email: user.email || '', photoURL: profileImage, profilePicture: profileImage }
              : {
                  uid: user.id,
                  email: user.email || '',
                  displayName: user.user_metadata?.full_name || '',
                  photoURL: profileImage,
                  profilePicture: profileImage,
                  role: 'seeker' as const,
                  createdAt: new Date(),
                  updatedAt: new Date(),
                };
            setUserProfile(nextProfile as UserProfile);
            setUserRole(nextProfile.role || 'seeker');
            setLoading(false);
          },
          (err) => {
            if (disposed) return;
            if (activeProfileUserId === user.id) activeProfileUserId = null;
            console.error('Error listening to user profile:', err);
            setError('Failed to load user profile');
            setLoading(false);
          }
        );
      } else {
        setUserProfile(null);
        setUserRole(null);
        setLoading(false);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        passwordRecoveryActive.current = false;
        loadUserProfile(null);
        return;
      }

      if (event === 'PASSWORD_RECOVERY' || passwordRecoveryActive.current) {
        passwordRecoveryActive.current = true;
        loadUserProfile(null);
        return;
      }

      loadUserProfile(session?.user ?? null);
    });

    return () => {
      disposed = true;
      subscription.unsubscribe();
      unsubscribeProfile?.();
    };
  }, []);

  // Signs out the user and clears local authentication state.
  const signOut = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      setCurrentUser(null);
      setUserProfile(null);
      setUserRole(null);
      setError(null);
    } catch (err) {
      console.error('Error signing out:', err);
      setError('Failed to sign out');
    }
  };

  const value = {
    currentUser: pathname === '/forgot-password' || passwordRecoveryActive.current ? null : currentUser,
    userProfile: pathname === '/forgot-password' || passwordRecoveryActive.current ? null : userProfile,
    userRole: pathname === '/forgot-password' || passwordRecoveryActive.current ? null : userRole,
    loading,
    error,
    signOut,
    beginPasswordRecovery,
    cancelPasswordRecovery
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Returns authentication state or throws when used outside its provider.
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
