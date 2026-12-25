import React from 'react';

// A loose context used to pass the Dashboards component's state and handlers
// to the per-section components without changing behavior or the public API.
export const DashboardContext = React.createContext<any>(null);

export function DashboardProvider({ value, children }: { value: any; children: React.ReactNode }) {
  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard() {
  const ctx = React.useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}