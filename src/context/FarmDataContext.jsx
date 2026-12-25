import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { supabase, isSupabaseConfigured } from "../lib/api/supabase";

const FarmDataContext = createContext(null);

export function FarmDataProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState(null);
  const [farm, setFarm] = useState(null);
  const [kandangs, setKandangs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const loadFarmData = useCallback(async (userId, { silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const { data: memberData, error: mErr } = await supabase
        .from("farm_members")
        .select("*, farms(*)")
        .eq("user_id", userId)
        .limit(1)
        .single();

      if (mErr || !memberData) {
        setMember(null);
        setFarm(null);
        return;
      }

      setMember(memberData);
      setFarm(memberData.farms);

      const farmId = memberData.farm_id;
      const [kRes, lRes, tRes] = await Promise.all([
        supabase
          .from("kandangs")
          .select("*")
          .eq("farm_id", farmId)
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("daily_logs")
          .select("*")
          .eq("farm_id", farmId)
          .order("log_date", { ascending: true })
          .limit(300),
        supabase
          .from("financial_transactions")
          .select("*")
          .eq("farm_id", farmId)
          .order("trx_date", { ascending: true })
          .limit(300)
      ]);

      setKandangs(kRes.data || []);
      setLogs(lRes.data || []);
      setTransactions(tRes.data || []);
    } finally {
      if (silent) setRefreshing(false);
      else setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!session?.user?.id) return;
    try {
      await loadFarmData(session.user.id, { silent: true });
    } catch (err) {
      showToast(err.message || "Gagal memuat data terbaru.", "error");
    }
  }, [session, loadFarmData, showToast]);

  const signOut = useCallback(() => {
    if (supabase) supabase.auth.signOut();
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) {
        loadFarmData(data.session.user.id);
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        loadFarmData(newSession.user.id);
      } else {
        setMember(null);
        setFarm(null);
        setKandangs([]);
        setLogs([]);
        setTransactions([]);
        setLoading(false);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [loadFarmData]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const value = useMemo(
    () => ({
      session,
      loading,
      member,
      farm,
      kandangs,
      logs,
      transactions,
      refreshing,
      toast,
      showToast,
      refresh,
      signOut
    }),
    [
      session,
      loading,
      member,
      farm,
      kandangs,
      logs,
      transactions,
      refreshing,
      toast,
      showToast,
      refresh,
      signOut
    ]
  );

  return <FarmDataContext.Provider value={value}>{children}</FarmDataContext.Provider>;
}

export function useFarmData() {
  const ctx = useContext(FarmDataContext);
  if (!ctx) throw new Error("useFarmData harus dipakai di dalam FarmDataProvider");
  return ctx;
}
