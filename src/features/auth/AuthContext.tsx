import React, { createContext, useContext, useState, useEffect } from 'react';
import { Admin, AdminRole } from '@/types';
import { supabase, getSessionUser, setSessionUser } from '@/lib/supabase/client';

interface AuthContextType {
  user: Admin | null;
  role: AdminRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshAdminSession: () => Promise<Admin | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Admin | null>(() => {
    return getSessionUser();
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    async function initAuth() {
      try {
        // 1. Check live Supabase Auth session
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          let { data: adminRecord } = await supabase
            .from('admins')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();

          // Link by email if ID hasn't yet been synced to auth.users UUID
          if (!adminRecord && session.user.email) {
            const { data: byEmail } = await supabase
              .from('admins')
              .select('*')
              .ilike('email', session.user.email)
              .maybeSingle();

            if (byEmail) {
              await supabase
                .from('admins')
                .update({ id: session.user.id })
                .eq('email', byEmail.email);
              adminRecord = { ...byEmail, id: session.user.id };
            }
          }

          if (adminRecord) {
            // Enforce account status
            if (adminRecord.status === 'active') {
              setUser(adminRecord as Admin);
              setSessionUser(adminRecord as Admin);
              setIsLoading(false);
              return;
            } else if (adminRecord.status === 'deactivated') {
              // Account is suspended/deactivated: revoke session
              await supabase.auth.signOut();
              setUser(null);
              setSessionUser(null);
              setIsLoading(false);
              return;
            } else if (adminRecord.status === 'pending') {
              // Account is awaiting invitation acceptance & password setup.
              // CRITICAL: DO NOT call supabase.auth.signOut()! The user is on /auth/accept-invite.
              // Setting user to null prevents premature dashboard access without destroying the GoTrue session.
              setUser(null);
              setSessionUser(null);
              setIsLoading(false);
              return;
            }
          }
        }

        // If no active verified Supabase session, clear state
        setUser(null);
        setSessionUser(null);
      } catch (err) {
        console.error('Auth initialization error:', err);
        setUser(null);
        setSessionUser(null);
      } finally {
        setIsLoading(false);
      }
    }

    initAuth();

    // Listen to Supabase auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        setUser(null);
        setSessionUser(null);
        return;
      }

      if (session?.user) {
        const { data: adminRecord } = await supabase
          .from('admins')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();

        if (adminRecord && adminRecord.status === 'active') {
          setUser(adminRecord as Admin);
          setSessionUser(adminRecord as Admin);
        } else if (adminRecord && adminRecord.status === 'deactivated') {
          await supabase.auth.signOut();
          setUser(null);
          setSessionUser(null);
        } else if (adminRecord && adminRecord.status === 'pending') {
          // Do not sign out! Keep session alive so /auth/accept-invite can complete activation.
          setUser(null);
          setSessionUser(null);
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const refreshAdminSession = async (): Promise<Admin | null> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setUser(null);
        setSessionUser(null);
        return null;
      }

      let { data: adminRecord } = await supabase
        .from('admins')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!adminRecord && session.user.email) {
        const { data: byEmail } = await supabase
          .from('admins')
          .select('*')
          .ilike('email', session.user.email)
          .maybeSingle();

        if (byEmail) {
          adminRecord = byEmail;
        }
      }

      if (adminRecord && adminRecord.status === 'active') {
        setUser(adminRecord as Admin);
        setSessionUser(adminRecord as Admin);
        return adminRecord as Admin;
      }

      return null;
    } catch (err) {
      console.error('Error refreshing admin session:', err);
      return null;
    }
  };

  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    try {
      if (!email || !password) {
        return { success: false, error: 'Both email and password are required.' };
      }

      // 1. Authenticate strictly via Supabase Auth (validates credentials and establishes JWT session)
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      if (data?.user) {
        let { data: adminRecord } = await supabase
          .from('admins')
          .select('*')
          .eq('id', data.user.id)
          .maybeSingle();

        // Check if admin is matched by email and needs ID binding
        if (!adminRecord) {
          const { data: byEmail } = await supabase
            .from('admins')
            .select('*')
            .ilike('email', email.trim())
            .maybeSingle();

          if (byEmail) {
            await supabase
              .from('admins')
              .update({ id: data.user.id })
              .eq('email', byEmail.email);
            adminRecord = { ...byEmail, id: data.user.id };
          }
        }

        if (adminRecord) {
          // Self-heal: attempt activation if password sign-in succeeded
          if (adminRecord.status === 'pending') {
            try {
              const { data: actData } = await supabase.rpc('accept_admin_invitation');
              if (actData?.status === 'active') {
                adminRecord.status = 'active';
              }
            } catch {
              // RPC is optional if already activated
            }
          }

          if (adminRecord.status !== 'active') {
            await supabase.auth.signOut();
            return { success: false, error: `Account is ${adminRecord.status}. Access denied.` };
          }

          setUser(adminRecord as Admin);
          setSessionUser(adminRecord as Admin);
          return { success: true };
        }

        // User authenticated in auth.users, but no corresponding entry exists in public.admins
        await supabase.auth.signOut();
        return {
          success: false,
          error: 'No administrator profile found for this account in the system database.',
        };
      }

      return { success: false, error: 'Authentication failed. Please verify credentials.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Login failed.' };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore network errors on signout
    }
    setSessionUser(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user ? user.role : null,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshAdminSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
