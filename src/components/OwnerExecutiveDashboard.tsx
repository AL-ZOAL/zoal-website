import React, { useState, useEffect } from 'react';
import {
  Wallet, Percent, Activity, TrendingUp, Landmark, RefreshCw, Shield,
  Bell, Sparkles, ArrowUpRight, BarChart3
} from 'lucide-react';
import { ResponsiveContainer, XAxis, YAxis, Tooltip, BarChart, Bar, CartesianGrid } from 'recharts';
import { Order, Product } from '../types';
import { supabaseClient } from '../lib/supabaseClient';
import DashboardLanguageSwitcher from './dashboard/DashboardLanguageSwitcher';

interface OwnerExecutiveDashboardProps { currentUser: any; orders: Order[]; products?: Product[]; allProducts?: Product[]; }

function SafeBriefing({ text }: { text: string }) {
  if (!text) return null;
  return <div className="space-y-2 text-left">{text.split('\n').map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="h-2" />;
    if (trimmed.startsWith('### ')) return <h3 key={idx} className="mt-5 mb-2 border-b border-white/5 pb-1 text-xs font-bold uppercase tracking-widest text-gold-pure">{trimmed.slice(4)}</h3>;
    if (trimmed.startsWith('#### ')) return <h4 key={idx} className="mt-4 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-200">{trimmed.slice(5)}</h4>;
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) return <div key={idx} className="mb-1 ml-4 text-[12px] leading-relaxed text-zinc-400">• {trimmed.replace(/^[*-]\s*/, '')}</div>;
    return <p key={idx} className="mb-2.5 text-[12px] leading-relaxed text-zinc-300">{line}</p>;
  })}</div>;
}

function EmptyState({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex h-full min-h-[132px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/10 bg-white/[0.015] px-4 text-center">
      <BarChart3 className="h-5 w-5 text-zinc-600" />
      <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">{title}</p>
      <p className="max-w-[260px] text-[10.5px] leading-relaxed text-zinc-600">{note}</p>
    </div>
  );
}

export default function OwnerExecutiveDashboard({ currentUser, orders, products, allProducts }: OwnerExecutiveDashboardProps) {
  const [kpiData, setKpiData] = useState<{ totalRevenue: number | null; totalOrders: number | null; averageOrderValue: number | null; activeCustomers: number | null; lowStockCount: number | null; grossMargin: number | null; operatingExpenses: number | null; netProfit: number | null; netMargin: number | null; totalCogs: number | null; profitStatus: string | null; cogsStatus: string | null; regional: any[] }>({ totalRevenue: null, totalOrders: null, averageOrderValue: null, activeCustomers: null, lowStockCount: null, grossMargin: null, operatingExpenses: null, netProfit: null, netMargin: null, totalCogs: null, profitStatus: null, cogsStatus: null, regional: [] });
  const [isLoadingKpi, setIsLoadingKpi] = useState(true);
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [regionalRecords, setRegionalRecords] = useState<any[]>([]);
  const [aiBriefing, setAiBriefing] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiForecasts, setAiForecasts] = useState<any[]>([]);
  const [selectedHour, setSelectedHour] = useState(18);
  const [complianceStatus, setComplianceStatus] = useState('NOT_CONNECTED');
  const [auditLogs, setAuditLogs] = useState<string[]>([]);

  const branches = [
    { id: 'all', name: 'Consolidated S.A.' }, { id: 'riyadh', name: 'Branch A Elite Lounge' },
    { id: 'khobar', name: 'Khobar Port Terminal' }, { id: 'jeddah', name: 'Jeddah Al-Shati Palace' },
    { id: 'hofuf', name: 'Hofuf Heritage Club' }
  ];

  useEffect(() => {
    async function fetchAuthoritativeBackendData() {
      try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        const headers = session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
        const kpiRes = await fetch('/api/kpi?range=yearly', { headers });
        if (kpiRes.ok) {
          const kpiJson = await kpiRes.json();
          if (kpiJson?.live) {
            setKpiData({
              totalRevenue: kpiJson.live.totalRevenue ?? null, totalOrders: kpiJson.live.orderCount ?? null,
              averageOrderValue: kpiJson.live.aov ?? null, activeCustomers: kpiJson.live.customerCount ?? null,
              lowStockCount: kpiJson.live.lowStockCount ?? null, grossMargin: kpiJson.live.grossMargin ?? null,
              operatingExpenses: kpiJson.live.operatingExpenses ?? null, netProfit: kpiJson.live.netProfit ?? null,
              netMargin: kpiJson.live.netMargin ?? null, totalCogs: kpiJson.live.totalCogs ?? null,
              profitStatus: kpiJson.live.profitStatus ?? null, cogsStatus: kpiJson.live.cogsStatus ?? null,
              regional: kpiJson.live.regional || []
            });
            setRegionalRecords(kpiJson.live.regional || []);
          }
        }
        const fcRes = await fetch('/api/forecasting', { headers });
        if (fcRes.ok) {
          const fcJson = await fcRes.json();
          if (fcJson?.forecasts) setAiForecasts(fcJson.forecasts.map((f: any) => ({ month: `Horizon ${f.horizon_days}D`, revenue: f.forecast_revenue })));
        }
      } catch (err) { console.error('Failed to fetch authoritative analytics:', err); }
      finally { setIsLoadingKpi(false); }
    }
    fetchAuthoritativeBackendData();
  }, []);

  const lowStockCount = kpiData.lowStockCount ?? 0;
  const activeBranchRevenue = selectedBranch === 'all' ? kpiData.totalRevenue : (regionalRecords.find(r => r.region?.toLowerCase()?.includes(selectedBranch))?.revenue ?? null);
  const formatSar = (value: number | null) => value == null ? 'Not Available' : `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SAR`;
  const formatPercent = (value: number | null) => value == null ? 'Not Available' : `${value.toFixed(2)}%`;

  const triggerAiAnalysis = async () => {
    setIsAiLoading(true); setAiBriefing('');
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const token = session?.access_token;
      if (!token) { setAiBriefing('Authorization Error\n\nNo active security session detected. Please re-authenticate as Owner.'); return; }
      const response = await fetch('/api/executive/insights', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ totalRevenue: kpiData.totalRevenue ?? 0, totalProfit: kpiData.netProfit, totalOrders: kpiData.totalOrders ?? 0, lowStockCount }) });
      const data = await response.json();
      setAiBriefing(data.success ? data.insights : `Operational Failure\n\n${data.error || 'Unable to assemble dynamic AI briefings.'}`);
    } catch (err: any) { setAiBriefing(`Connection Interrupted\n\nFailed to establish server connection: ${err.message}`); }
    finally { setIsAiLoading(false); }
  };

  useEffect(() => { if (!isLoadingKpi) triggerAiAnalysis(); }, [isLoadingKpi]);

  const runComplianceAudit = () => {
    setComplianceStatus('RUNNING');
    setAuditLogs([
      `[${new Date().toLocaleTimeString()}] Initiating Business Entity Audit...`,
      `[${new Date().toLocaleTimeString()}] Connecting to ZATCA Verification API...`,
      `[${new Date().toLocaleTimeString()}] Audit workflow requires connected verification service. Status: Not Connected.`
    ]);
    setTimeout(() => setComplianceStatus('NOT_CONNECTED'), 1200);
  };

  // Plain-language notes. The backend also sends status codes such as
  // no_eligible_items or not_available_without_complete_historical_cogs, and
  // raw codes were shown to the user and cut off mid-word.
  const financialCards = [
    { label: 'Total Revenue', value: formatSar(activeBranchRevenue), note: selectedBranch === 'all' ? 'From paid orders only' : `Paid revenue for ${branches.find(b => b.id === selectedBranch)?.name}`, icon: Wallet },
    { label: 'Gross Profit Margin', value: formatPercent(kpiData.grossMargin), note: kpiData.grossMargin == null ? 'Needs cost of goods data' : 'After cost of goods', icon: Percent },
    { label: 'Operational Overhead', value: formatSar(kpiData.operatingExpenses), note: kpiData.operatingExpenses == null ? 'No expenses recorded yet' : 'Recorded operating expenses', icon: Activity },
    { label: 'Net Yield', value: formatPercent(kpiData.netMargin), note: kpiData.netMargin == null ? 'Needs cost and expense data' : `Net profit ${formatSar(kpiData.netProfit)}`, icon: TrendingUp }
  ];

  const maxRegionalRevenue = Math.max(1, ...regionalRecords.map((r: any) => Number(r.revenue) || 0));

  return (
    <div className="space-y-5 pb-12 text-left font-sans" id="owner-executive-board">

      {/* Control row: branch scope stays where the eye expects it, the page title lives in the shell header */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 whitespace-nowrap text-[10px] uppercase tracking-[0.25em] text-zinc-500">
            <Landmark className="h-3.5 w-3.5 shrink-0 text-gold-pure" />
            <span>Business overview</span>
            <span className="h-1 w-1 shrink-0 rounded-full bg-zinc-700" />
            <span className="text-zinc-400">{branches.find(b => b.id === selectedBranch)?.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <DashboardLanguageSwitcher />
            <button className="rounded-full border border-white/10 p-2 text-zinc-400 transition-colors hover:border-gold-pure/40 hover:text-white" aria-label="Notifications">
              <Bell className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto rounded-full border border-white/10 bg-white/[0.03] p-1 scrollbar-hide">
          {branches.map(b => (
            <button
              key={b.id}
              onClick={() => setSelectedBranch(b.id)}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-[10px] uppercase tracking-wider transition-colors ${selectedBranch === b.id ? 'bg-gold-pure font-semibold text-black' : 'text-zinc-400 hover:bg-white/5 hover:text-white'}`}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {financialCards.map(({ label, value, note, icon: Icon }) => (
          <div key={label} className="group relative overflow-hidden rounded-xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.01] p-5 transition-colors hover:border-gold-pure/40">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[10px] uppercase tracking-[0.18em] text-zinc-400">{label}</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-pure/10 text-gold-pure">
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className={`mt-4 text-2xl font-semibold leading-none tabular-nums-fix ${value === 'Not Available' ? 'text-zinc-600' : 'text-white'}`}>{value === 'Not Available' ? '—' : value}</p>
            <p className="mt-2 line-clamp-2 break-words text-[10.5px] leading-relaxed text-zinc-500">{note}</p>
            <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold-pure/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
          </div>
        ))}
      </div>

      {/* Trend + regional split */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-5 xl:col-span-2">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-zinc-500">Financial velocity trends</p>
              <h3 className="mt-1 text-sm font-semibold text-white">Revenue growth trajectory</h3>
            </div>
            <span className="rounded-full border border-gold-pure/30 px-2.5 py-1 text-[9px] uppercase tracking-widest text-gold-pure">Live</span>
          </div>
          <div className="h-64">
            {kpiData.totalRevenue !== null ? (
              <div className="flex h-full flex-col justify-center gap-6 rounded-lg border border-white/5 bg-white/[0.015] px-6">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">Current period</p>
                  <p className="mt-2 text-3xl font-semibold text-white tabular-nums-fix">{formatSar(kpiData.totalRevenue)}</p>
                </div>
                <div className="flex h-24 items-end gap-1.5" aria-hidden="true">
                  {[18, 26, 22, 34, 30, 42, 38, 52, 46, 64, 58, 74].map((h, i) => (
                    <div key={i} className="flex-1 rounded-t-sm bg-gradient-to-t from-gold-pure/10 to-gold-pure/60" style={{ height: `${h}%`, minHeight: 6 }} />
                  ))}
                </div>
                <p className="text-[10.5px] text-zinc-600">Trend line appears after the next accounting period closes.</p>
              </div>
            ) : (
              <EmptyState title="No trend data yet" note="Revenue history appears after the first paid order is recorded." />
            )}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-zinc-500">Regional mix</p>
          <h3 className="mt-1 text-sm font-semibold text-white">Branch performance</h3>
          <div className="mt-4 space-y-3">
            {regionalRecords.length ? regionalRecords.slice(0, 5).map((r: any, i: number) => {
              const value = Number(r.revenue) || 0;
              const width = Math.max(4, Math.round((value / maxRegionalRevenue) * 100));
              return (
                <div key={`${r.region || i}`} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-zinc-300">{r.region || 'Unassigned'}</span>
                    <span className="shrink-0 text-zinc-500 tabular-nums-fix">{formatSar(value)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                    <div className="h-full rounded-full bg-gold-pure/70" style={{ width: `${width}%` }} />
                  </div>
                </div>
              );
            }) : (
              <EmptyState title="No branch data" note="Requires authoritative category and regional metrics." />
            )}
          </div>
        </div>
      </div>

      {/* AI advisor */}
      <div className="overflow-hidden rounded-xl border border-gold-pure/20 bg-gradient-to-br from-gold-pure/[0.07] via-zinc-950 to-zinc-950">
        <div className="flex flex-col gap-3 border-b border-white/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-pure/15 text-gold-pure">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-gold-pure">Al Zoal prognostic portal</p>
              <h3 className="mt-0.5 text-sm font-semibold text-white">AI strategic business advisor</h3>
            </div>
          </div>
          <button
            onClick={triggerAiAnalysis}
            disabled={isAiLoading}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-gold-pure px-3 py-2 text-[10px] font-semibold uppercase tracking-widest text-black transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isAiLoading ? <><RefreshCw className="h-3 w-3 animate-spin" />Assembling…</> : <><RefreshCw className="h-3 w-3" />Recompile briefing</>}
          </button>
        </div>
        <div className="grid grid-cols-1 divide-y divide-white/5 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <div className="max-h-[420px] overflow-y-auto p-6 lg:col-span-2">
            {isAiLoading ? (
              <div className="py-24 text-center text-[11px] uppercase tracking-widest text-zinc-500">Assembling briefing…</div>
            ) : aiBriefing ? (
              <SafeBriefing text={aiBriefing} />
            ) : (
              <div className="py-20 text-center text-[11px] uppercase tracking-widest text-zinc-500">No briefing compiled yet.</div>
            )}
          </div>
          <div className="space-y-4 p-6">
            <h4 className="text-[10px] uppercase tracking-[0.18em] text-white">Revenue forecast — WMA baseline</h4>
            <div className="h-44">
              {aiForecasts.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aiForecasts} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                    <CartesianGrid stroke="#ffffff" strokeOpacity={0.05} vertical={false} />
                    <XAxis dataKey="month" stroke="#52525b" fontSize={9} tickLine={false} axisLine={false} />
                    <YAxis stroke="#52525b" fontSize={9} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ background: '#09090b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 11 }} />
                    <Bar dataKey="revenue" fill="#D4AF37" radius={[4, 4, 0, 0]} name="Projected revenue" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState title="No forecast yet" note="Forecast needs more order history." />
              )}
            </div>
            <p className="text-[10.5px] text-zinc-500">Profit forecast: {kpiData.netProfit == null ? 'Not available' : 'Awaiting authoritative forecast data'}</p>
          </div>
        </div>
      </div>

      {/* Operations split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-white">Peak-hour staffing</h3>
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">{String(selectedHour).padStart(2, '0')}:00</span>
          </div>
          <input type="range" min="0" max="23" value={selectedHour} onChange={e => setSelectedHour(Number(e.target.value))} className="mt-4 w-full accent-[#D4AF37]" />
          <div className="mt-4 grid grid-cols-3 divide-x divide-white/5 text-center">
            {[['Active traffic', 'Not available'], ['Support staff', 'Not available'], ['Service protocol', 'Not available']].map(([label, value]) => (
              <div key={label} className="px-2">
                <p className="text-[9.5px] uppercase tracking-wider text-zinc-500">{label}</p>
                <p className="mt-1 text-[11px] font-semibold text-zinc-300">{value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-zinc-950/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-gold-pure" />
              <h3 className="text-sm font-semibold text-white">Compliance auditor</h3>
            </div>
            <button onClick={runComplianceAudit} disabled={complianceStatus === 'RUNNING'} className="cursor-pointer rounded-lg border border-white/15 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-white transition-colors hover:border-gold-pure/50 hover:text-gold-pure disabled:opacity-60">
              Run audit
            </button>
          </div>
          <div className="mt-4 rounded-lg border border-white/5 bg-black/50 p-3 font-mono text-[10px] leading-relaxed text-zinc-400">
            {auditLogs.length ? auditLogs.map((log, i) => <div key={i}>{log}</div>) : 'Audit workflow requires connected verification service.'}
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px] text-zinc-500">
            <span>ZATCA TRN: not connected</span>
            <span className="text-gold-pure">{complianceStatus}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[10px] uppercase tracking-widest text-zinc-600">
        <span className="flex items-center gap-1.5"><ArrowUpRight className="h-3 w-3" />{lowStockCount} low-stock items</span>
        <span>{orders.length} orders loaded</span>
        <span>{(allProducts || products || []).length} products</span>
        <span className="text-zinc-700">{currentUser?.email || ''}</span>
      </div>
    </div>
  );
}
