import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { clearDraft } from "@/lib/draft-storage";
import { isDemoMode } from "@/lib/demo-mode";

type AuthCtx = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>({
  session: null,
  user: null,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(() => !isDemoMode());
  const queryClient = useQueryClient();

  useEffect(() => {
    if (isDemoMode()) return;
    let previous: string | undefined;
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      if (previous && previous !== s?.user.id) {
        clearDraft(previous);
        queryClient.clear();
      }
      previous = s?.user.id;
      setSession(s);
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, [queryClient]);

  // Clearing the query cache on sign-out prevents the next user on a shared
  // machine from seeing cached roles and surveillance data from this session.
  const signOut = useCallback(async () => {
    if (!isDemoMode()) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      if (session) clearDraft(session.user.id);
    }
    setSession(null);
    queryClient.removeQueries();
  }, [queryClient, session]);

  const value = useMemo<AuthCtx>(
    () => ({ session, user: session?.user ?? null, loading, signOut }),
    [session, loading, signOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
