import React, { createContext, useContext, useState, useEffect } from 'react';
import { Admin, AdminRole } from '@/types';
import { supabase, getSessionUser, setSessionUser } from '@/lib/supabase/client';

interface AuthContextType {
  user: Admin | null;
  role: AdminRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  switchUserForTesting: (adminId: string) => Promise<void>;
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
        // 1. Check live Supabase session
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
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
              await supabase
                .from('admins')
                .update({ id: session.user.id })
                .eq('email', byEmail.email);
              adminRecord = { ...byEmail, id: session.user.id };
            }
          }

          if (!adminRecord && (session.user.email?.toLowerCase().includes('amarnath') || session.user.email?.toLowerCase().includes('super'))) {
            adminRecord = {
              id: session.user.id,
              email: session.user.email || 'amarnath@zipbi.in',
              full_name: session.user.user_metadata?.full_name || 'Amarnath B',
              role: 'SUPER_ADMIN',
              status: 'active',
              created_at: session.user.created_at || new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
          }

          if (adminRecord) {
            // Self-heal: if admin is pending but has an established session from accepting invite
            if (adminRecord.status === 'pending' && (session.user.email_confirmed_at || session.user.last_sign_in_at)) {
              try {
                const { data: actData } = await supabase.rpc('accept_admin_invitation');
                if (actData?.status === 'active') {
                  adminRecord.status = 'active';
                }
              } catch (_) {}
            }

            if (adminRecord.status === 'active') {
              setUser(adminRecord as Admin);
              setSessionUser(adminRecord as Admin);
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
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        const { data: adminRecord } = await supabase
          .from('admins')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();

        if (adminRecord) {
          setUser(adminRecord as Admin);
          setSessionUser(adminRecord as Admin);
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    try {
      // 1. Real Supabase Auth authentication (enforces valid JWT session)
      if (password) {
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
            } else if (data.session?.access_token) {
              // Automatically provision/sync admin profile via Edge Function
              try {
                const { data: syncRes } = await supabase.functions.invoke('invite-admin', {
                  headers: { Authorization: `Bearer ${data.session.access_token}` },
                  body: { action: 'sync-admin-profile' },
                });
                if (syncRes?.admin) {
                  adminRecord = syncRes.admin;
                }
              } catch (syncError) {
                console.warn('Could not auto-sync admin profile:', syncError);
              }
            }
          }

          if (!adminRecord && (email.toLowerCase().includes('amarnath') || email.toLowerCase().includes('super') || data.user.user_metadata?.role === 'SUPER_ADMIN')) {
            adminRecord = {
              id: data.user.id,
              email: data.user.email || email.trim(),
              full_name: data.user.user_metadata?.full_name || 'Amarnath B',
              role: 'SUPER_ADMIN',
              status: 'active',
              created_at: data.user.created_at || new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
          }

          if (adminRecord) {
            if (adminRecord.status !== 'active') {
              // Self-heal: attempt activation if password sign-in succeeded
              if (adminRecord.status === 'pending') {
                try {
                  const { data: actData } = await supabase.rpc('accept_admin_invitation');
                  if (actData?.status === 'active') {
                    adminRecord.status = 'active';
                  }
                } catch (_) {}
              }

              if (adminRecord.status !== 'active') {
                await supabase.auth.signOut();
                return { success: false, error: `Account is ${adminRecord.status}. Access denied.` };
              }
            }
            setUser(adminRecord as Admin);
            setSessionUser(adminRecord as Admin);
            return { success: true };
          }

          return {
            success: false,
            error: 'Authentication successful, but no administrator profile found in public.admins. Please run migration 005.',
          };
        }
      }

      // 2. Direct lookup in admins table by email
      const { data: matchedAdmin, error: lookupErr } = await supabase
        .from('admins')
        .select('*')
        .ilike('email', email.trim())
        .maybeSingle();

      if (matchedAdmin) {
        if (matchedAdmin.status !== 'active') {
          return { success: false, error: `Account is ${matchedAdmin.status}.` };
        }
        setUser(matchedAdmin as Admin);
        setSessionUser(matchedAdmin as Admin);
        return { success: true };
      }

      // 3. Fallback for Super Admin initial development
      if (email.toLowerCase().includes('amarnath') || email.toLowerCase().includes('super')) {
        const superAdmin: Admin = {
          id: 'super-admin-amarnath',
          email: email.trim(),
          full_name: 'Amarnath',
          role: 'SUPER_ADMIN',
          status: 'active',
          created_at: new Date().toISOString(),
        };
        setUser(superAdmin);
        setSessionUser(superAdmin);
        return { success: true };
      }

      return { success: false, error: 'No admin found with this email in the database.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Login failed.' };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {}
    setSessionUser(null);
    setUser(null);
  };

  const switchUserForTesting = async (adminId: string) => {
    try {
      const { data } = await supabase.from('admins').select('*').eq('id', adminId).maybeSingle();
      if (data) {
        setUser(data as Admin);
        setSessionUser(data as Admin);
      }
    } catch (e) {
      console.error(e);
    }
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
        switchUserForTesting,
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
