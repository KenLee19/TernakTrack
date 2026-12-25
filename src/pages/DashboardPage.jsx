import React from "react";
import SuperAdminView from "../components/dashboard/SuperAdminView";
import { useFarmData } from "../context/FarmDataContext";

export default function DashboardPage() {
  const { farm, kandangs, logs, transactions, showToast, refresh } = useFarmData();

  return (
    <SuperAdminView
      farm={farm}
      kandangs={kandangs}
      logs={logs}
      transactions={transactions}
      showToast={showToast}
      onFarmUpdated={refresh}
    />
  );
}
