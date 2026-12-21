import React from "react";
import SuperAdminView from "../components/SuperAdminView";
import { useFarmData } from "../context/FarmDataContext";

export default function DashboardPage() {
  const { farm, kandangs, logs, transactions } = useFarmData();

  return (
    <SuperAdminView
      farm={farm}
      kandangs={kandangs}
      logs={logs}
      transactions={transactions}
    />
  );
}
