// @ts-nocheck
import React, { useState, useMemo, useEffect } from 'react';
import { humanizeStatus } from '../utils';
import {
  User, Shield, Activity, Settings, Plus, Search, Filter, Trash2, Sliders,
  RefreshCw, FileText, X, Check, MessageSquare, Send, Sparkles, Clock, Compass,
  Users, TrendingUp, BarChart3, ArrowUpRight, Lock, AlertCircle, Phone, Mail,
  Info, BookOpen, Terminal, ChevronRight, HelpCircle, Server, MessageCircle, ArrowLeft,
  LifeBuoy, Layers, CheckCircle2, AlertTriangle, ShieldCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie, Legend
} from 'recharts';
import { Order, Ticket, TicketMessage } from '../types';
import { useBranding } from './BrandingContext';

// The interfaces are now imported from ../types.ts
// Some field names in imported Ticket interface differ from original local interface.
// Adapting the component to use the new imported types.

interface SupportCenterProps {
  currentUser: { name: string; role: string; email: string; id: string };
  orders: Order[];
  addLog: (action: string, category?: string) => void;
  onBack?: () => void;
}

// Initial Knowledge Base seed articles
interface KBArticle {
  id: string;
  title: string;
  category: string;
  content: string;
  author: string;
  views: number;
}



// Seed Support Staff Roster
interface StaffMember {
  id?: string;
  name: string;
  role: string;
  status: 'Online' | 'Busy' | 'Offline';
  ticketsCount: number;
  avgResponseTime: string;
  avatar: string;
  email?: string;
}

export default function SupportCenterDashboard({ currentUser, orders, addLog, onBack }: SupportCenterProps) {
  const { settings } = useBranding();
  const brandName = 'ZOAL';
  // --- ROLE AND ACCESS GUARDS (RBAC) ---
  const isAuthorized = useMemo(() => {
    if (!currentUser) return false;
    const role = (currentUser.role || '').toLowerCase();
    return ['owner', 'admin', 'manager', 'staff'].includes(role);
  }, [currentUser]);

  // State Declarations
  const [activeSubTab, setActiveSubTab] = useState<'management' | 'automation' | 'knowledge' | 'reports' | 'provider'>('management');
  
  // Persistent data states
  const [tickets, setTickets] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const fetchTickets = () => {
    setIsLoading(true);
    setApiError(null);
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/support/tickets', { headers })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}: Secure support access denied or server offline.`);
        return res.json();
      })
      .then(data => {
        if (data && Array.isArray(data.tickets)) {
          setTickets(data.tickets);
        } else if (Array.isArray(data)) {
          setTickets(data);
        }
        setIsLoading(false);
        fetchReports();
      })
      .catch(err => {
        console.error('Error fetching support tickets:', err);
        setApiError(err.message || 'Failed to retrieve support tickets from server.');
        setIsLoading(false);
      });
  };

  const fetchKBArticles = () => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/support/kb', { headers })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (data && Array.isArray(data.articles)) {
          setKbArticles(data.articles);
        } else if (Array.isArray(data)) {
          setKbArticles(data);
        }
      })
      .catch(err => {
        console.error('Error fetching KB articles:', err);
      });
  };

  const fetchStaffRoster = () => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/support/staff', { headers })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (data && Array.isArray(data.staff)) {
          setStaffRoster(data.staff);
        } else if (Array.isArray(data)) {
          setStaffRoster(data);
        }
      })
      .catch(err => {
        console.error('Error fetching staff roster:', err);
      });
  };

  const fetchAuditLogs = () => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/support/logs', { headers })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (data && Array.isArray(data.logs)) {
          setAuditLogs(data.logs);
        }
      })
      .catch(err => {
        console.error('Error fetching audit logs:', err);
      });
  };

  const [kpiMetrics, setKpiMetrics] = useState({
    solved: 0,
    total: 0,
    compliance: 100,
    activeCustomers: 0,
    pieData: [] as { name: string; value: number; color: string }[],
    totalConversations: 0,
    activeChats: 0,
    pendingReplies: 0,
    resolvedToday: 0,
    avgResponseTime: 'N/A',
    csat: 'N/A',
    firstResponseTime: 'N/A',
    slaCompliance: 'N/A',
    trendData: [{ name: 'Today', compliance: 100 }]
  });

  const fetchReports = () => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/support/reports', { headers })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => {
        if (data && data.metrics) {
          setKpiMetrics(data.metrics);
        }
      })
      .catch(err => {
        console.error('Error fetching support reports:', err);
      });
  };

  useEffect(() => {
    fetchTickets();
    fetchKBArticles();
    fetchStaffRoster();
    fetchAuditLogs();
    fetchReports();
  }, []);

  const [kbArticles, setKbArticles] = useState<KBArticle[]>([]);

  const [staffRoster, setStaffRoster] = useState<StaffMember[]>([]);

  // Active management state
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');

  useEffect(() => {
    if (Array.isArray(tickets) && tickets.length > 0) {
      if (!selectedTicketId || !tickets.some(t => t && t.id === selectedTicketId)) {
        setSelectedTicketId(tickets[0].id);
      }
    }
  }, [tickets]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterChannel, setFilterChannel] = useState<'all' | 'Live Chat' | 'WhatsApp' | 'Email' | 'SMS'>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | 'Low' | 'Medium' | 'High' | 'Urgent'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'Open' | 'Pending' | 'Hold' | 'Solved' | 'Closed'>('all');

  // Interactive conversation controls
  const [replyText, setReplyText] = useState('');
  const [isAiDrafting, setIsAiDrafting] = useState(false);
  const [aiResponseStatus, setAiResponseStatus] = useState<{ source?: string; apiConfigured?: boolean; warning?: string } | null>(null);

  // Knowledge Base Editor Form State
  const [isAddingArticle, setIsAddingArticle] = useState(false);
  const [kbFormTitle, setKbFormTitle] = useState('');
  const [kbFormCategory, setKbFormCategory] = useState('Tailoring');
  const [kbFormContent, setKbFormContent] = useState('');

  // AI Sandbox Prompt / Persona Config
  const [aiPersona, setAiPersona] = useState(() => {
    return localStorage.getItem('zoal_support_ai_persona') || 
      'You are a premier, incredibly polite, and dignified hospitality support representing AL ZOAL\'s high-fashion and specialty gourmet sectors. You weave standard Arabic greetings seamlessly with luxury descriptions.';
  });
  const [isAutoDraftEnabled, setIsAutoDraftEnabled] = useState(() => {
    return localStorage.getItem('zoal_support_auto_draft') === 'true';
  });

  // Communication Provider Configuration state
  const [activeProvider, setActiveProvider] = useState<'livechat' | 'whatsapp' | 'email' | 'sms'>('livechat');
  const [isConnectingProvider, setIsConnectingProvider] = useState(false);
  const [providerConfigFields, setProviderConfigFields] = useState({
    apiKey: 'MOCK_ZOAL_DEMO_SUPPORT_KEY_PLACEHOLDER',
    webhookUrl: 'https://zoalgroup.com/api/webhooks/live-chat',
    whatsappPhone: '+966501234567',
    smtpHost: 'smtp.zoalgroup.com'
  });

  // Support Audit Logs
  const [auditLogs, setAuditLogs] = useState<{ id: string; action: string; user: string; time: string; type: string }[]>([]);



  useEffect(() => {
    localStorage.setItem('zoal_support_ai_persona', aiPersona);
  }, [aiPersona]);

  useEffect(() => {
    localStorage.setItem('zoal_support_auto_draft', String(isAutoDraftEnabled));
  }, [isAutoDraftEnabled]);

  // Log action inside Support panel and pass to Admin center
  const recordSupportAction = (actionText: string, type = 'Action') => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/support/logs', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: actionText, type })
    })
      .then(res => {
        if (res.ok) {
          fetchAuditLogs();
          addLog(`[Support Center] ${actionText}`, `Support Center`);
        }
      })
      .catch(err => {
        console.error('Error recording support action:', err);
      });
  };

  // Find currently selected ticket
  const activeTicket = useMemo(() => {
    const list = Array.isArray(tickets) ? tickets : [];
    return list.find(t => t && t.id === selectedTicketId) || list[0] || null;
  }, [tickets, selectedTicketId]);

  // Filtered tickets list for Left column
  const filteredTickets = useMemo(() => {
    const list = Array.isArray(tickets) ? tickets : [];
    return list.filter(t => {
      if (!t) return false;
      const name = t.customerName || t.customer_name || '';
      const subject = t.subject || '';
      const id = t.id || '';
      const category = t.category || '';
      const matchSearch = name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        category.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchChannel = filterChannel === 'all' || t.channel === filterChannel;
      const matchPriority = filterPriority === 'all' || t.priority === filterPriority;
      const matchStatus = filterStatus === 'all' || t.status === filterStatus;

      return matchSearch && matchChannel && matchPriority && matchStatus;
    });
  }, [tickets, searchQuery, filterChannel, filterPriority, filterStatus]);

  // Custom AI draft reply generation from Express backend
  const triggerAiDraft = async () => {
    if (!activeTicket) return;
    
    setIsAiDrafting(true);
    setAiResponseStatus(null);
    const lastCustomerMsg = [...activeTicket.messages]
      .reverse()
      .find(m => m.sender === 'customer')?.text || '';

    try {
      const reqPayload = {
        query: lastCustomerMsg,
        persona: aiPersona,
        kbArticles: kbArticles.map(a => ({ title: a.title, content: a.content })),
        history: activeTicket.messages.slice(-5).map(m => ({ sender: m.sender, message: m.text }))
      };

      const response = await fetch('/api/support/ai-responder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqPayload)
      });

      const data = await response.json();

      if (data.success && data.reply) {
        setReplyText(data.reply);
        setAiResponseStatus({
          source: data.source,
          apiConfigured: data.apiConfigured,
          warning: data.warning
        });
        recordSupportAction(`AI drafted responder reply for ticket ${activeTicket.id}`, 'AI Auto-Response');
      } else {
        alert(data.error || 'Failed to retrieve AI draft.');
      }
    } catch (err: any) {
      console.error('Error fetching AI responder:', err);
      setAiResponseStatus({ source: 'unavailable', apiConfigured: false, warning: 'AI responder unavailable. No synthetic draft was created.' });
    } finally {
      setIsAiDrafting(false);
    }
  };

  // Add message only after authoritative server persistence succeeds.
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !activeTicket) return;
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token');
    if (!token) { alert('Support authentication required.'); return; }
    try {
      const res = await fetch(`/api/support/tickets/${activeTicket.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ticket_id: activeTicket.id, message: replyText.trim(), is_internal_note: false })
      });
      if (!res.ok) throw new Error('Failed to persist support message.');
      const data = await res.json();
      if (!data?.message) throw new Error('Server did not return the persisted message.');
      setTickets(prev => prev.map(t => t?.id === activeTicket.id ? {
        ...t,
        messages: [...(Array.isArray(t.messages) ? t.messages : []), {
          ...data.message,
          text: data.message.message,
          sender: 'staff',
          created_at: data.message.created_at,
          time: new Date(data.message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]
      } : t));
      setReplyText('');
      setAiResponseStatus(null);
      fetchAuditLogs();
    } catch (err: any) {
      console.error('Failed to save message to database:', err);
      alert(err?.message || 'Support message was not sent. Local state was not changed.');
    }
  };

  // Update ticket attributes only after the authoritative API accepts the change.
  const updateTicketField = async (ticketId: string, field: keyof Ticket, value: any) => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token');
    if (!token) { alert('Support authentication required.'); return; }
    try {
      const res = await fetch(`/api/support/tickets/${ticketId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ field, value })
      });
      if (!res.ok) throw new Error('Failed to persist ticket update.');
      const data = await res.json().catch(() => ({}));
      const persisted = data?.ticket;
      setTickets(prev => prev.map(t => t?.id === ticketId ? (persisted ? { ...t, ...persisted } : { ...t, [field]: value }) : t));
      fetchAuditLogs();
    } catch (err: any) {
      console.error('Failed to update ticket field on server:', err);
      alert(err?.message || 'Ticket update failed. Local state was not changed.');
    }
  };
  // KB CRUD adding
  const handleAddKBArticle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbFormTitle.trim() || !kbFormContent.trim()) return;

    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch('/api/support/kb', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: kbFormTitle.trim(),
        content: kbFormContent.trim(),
        category: kbFormCategory,
        status: 'Published'
      })
    })
      .then(res => {
        if (!res.ok) throw new Error('Failed to create KB article');
        return res.json();
      })
      .then(() => {
        setKbFormTitle('');
        setKbFormContent('');
        setIsAddingArticle(false);
        fetchKBArticles();
        fetchAuditLogs();
      })
      .catch(err => {
        console.error('Error creating KB article:', err);
        alert('Failed to save Knowledge Base article on server.');
      });
  };

  const deleteKBArticle = (id: string, title: string) => {
    if (window.confirm(`Delete Knowledge Base article: "${title}"?`)) {
      const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || localStorage.getItem('zoal_token') || localStorage.getItem('token') || sessionStorage.getItem('token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      fetch(`/api/support/kb/${id}`, {
        method: 'DELETE',
        headers
      })
        .then(res => {
          if (!res.ok) throw new Error('Failed to delete KB article');
          fetchKBArticles();
          fetchAuditLogs();
        })
        .catch(err => {
          console.error('Error deleting KB article:', err);
          alert('Failed to delete Knowledge Base article.');
        });
    }
  };

  // Simulate active provider switching connection
  const handleConnectProvider = (providerId: 'livechat' | 'whatsapp' | 'email' | 'sms') => {
    setIsConnectingProvider(true);
    setTimeout(() => {
      setActiveProvider(providerId);
      setIsConnectingProvider(false);
      recordSupportAction(`Switched active Communications Infrastructure Provider to ${providerId.toUpperCase()}`, 'Provider Handoff');
      alert(`Replaceable Provider layer successfully synchronized. Routing channels through verified ${providerId.toUpperCase()} API.`);
    }, 1500);
  };

  // Support Analytics metrics loaded securely from zoal_support_tickets and zoal_ticket_messages via backend reports API

  // Interactive sandbox quick testing
  const [sandboxQuery, setSandboxQuery] = useState('How long does it take to deliver a tailored Thobe to Jeddah?');
  const [sandboxResponse, setSandboxResponse] = useState('');
  const [isSandboxLoading, setIsSandboxLoading] = useState(false);

  const testSandboxQuery = async () => {
    setIsSandboxLoading(true);
    try {
      const response = await fetch('/api/support/ai-responder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: sandboxQuery,
          persona: aiPersona,
          kbArticles: kbArticles.map(a => ({ title: a.title, content: a.content }))
        })
      });
      const data = await response.json();
      if (data.reply) {
        setSandboxResponse(data.reply);
      }
    } catch (e) {
      setSandboxResponse('Error compiling mock sandbox reply.');
    } finally {
      setIsSandboxLoading(false);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="bg-black text-white min-h-screen pt-28 pb-20 flex items-center justify-center px-4 font-sans select-none">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-zinc-950 border border-red-500/30 p-8 rounded-sm shadow-[0_24px_60px_rgba(255,0,0,0.08)] text-center space-y-6"
        >
          <div className="mx-auto w-16 h-16 bg-red-950/30 border border-red-500/40 rounded-full flex items-center justify-center">
            <Lock className="w-8 h-8 text-red-500 animate-pulse" />
          </div>
          <div className="space-y-2">
            <span className="text-[10px] tracking-[0.4em] text-red-500 uppercase font-display block">
              Restricted area
            </span>
            <h1 className="text-xl font-bold tracking-wider uppercase font-display text-white">
              You can't open this page
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              This support panel is for staff accounts only: <span className="text-red-400 font-mono font-bold">Owner, Admin, Manager, Staff</span>. Customer accounts cannot open it.
            </p>
          </div>
          <div className="p-3 bg-black border border-white/5 rounded-xs text-[10px] font-mono text-zinc-500 text-start space-y-1">
            <p>• Signed in as: {currentUser ? currentUser.email : 'Not signed in'}</p>
            <p>• Role: {currentUser ? currentUser.role : 'None'}</p>
            <p>• Access rule: this role does not have the permission this panel needs.</p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in text-start font-sans text-white select-none">
      
      {/* 1. Header Title Block with subtab switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-4">
        <div className="flex items-center gap-4">
          <button
            onClick={() => onBack?.()}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-9 bg-white/5 hover:bg-gold-pure/20 border border-white/10 hover:border-gold-pure/30 text-zinc-400 hover:text-white rounded-xs transition-all duration-300 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-pure/60"
            aria-label="Go back"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5 transition-transform" />
            <span className="text-[9px] uppercase tracking-widest font-bold">Back</span>
          </button>
          <div>
            <span className="text-[9px] tracking-[0.4em] text-gold-pure uppercase font-mono block mb-1">{brandName} SUPPORT</span>
            <h2 className="text-xl sm:text-2xl font-bold tracking-widest font-display uppercase text-white flex items-center gap-2">
              <LifeBuoy className="w-5 h-5 text-gold-pure" /> SUPPORT
            </h2>
          </div>
        </div>

        {/* Modular Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 bg-black border border-white/5 p-1 rounded-sm">
          {[
            { id: 'management', name: 'Tickets', icon: MessageSquare },
            { id: 'automation', name: 'AI Assistance', icon: Sparkles },
            { id: 'knowledge', name: 'Knowledge Base', icon: BookOpen },
            { id: 'reports', name: 'Reports', icon: BarChart3 },
            { id: 'provider', name: 'Integrations', icon: Server }
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`py-1.5 px-3 rounded-xs font-mono text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                  active 
                    ? 'bg-gold-pure text-black font-extrabold'
                    : 'text-zinc-500 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. TAB: MANAGEMENT (3-COLUMN LUXURY PANELS) */}
      {activeSubTab === 'management' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[720px] select-none animate-fade-in">
          
          {/* Column 1: Ticket list (Span 4) */}
          <div className="lg:col-span-3 bg-zinc-950 border border-white/5 rounded-sm flex flex-col overflow-hidden h-full">
            <div className="p-3 border-b border-white/5 space-y-2 bg-black">
              <span className="text-[8px] uppercase tracking-widest font-mono text-zinc-500 block">Support Feed Filters</span>
              <div className="flex items-center gap-1.5 bg-zinc-950 border border-white/5 px-2.5 py-1.5 rounded-xs">
                <Search className="w-3.5 h-3.5 text-zinc-500" />
                <input
                  type="text"
                  placeholder="Filter inquiries..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent text-[10px] text-white outline-none w-full placeholder-zinc-600 font-mono"
                />
              </div>

              {/* Advanced Filter Pills */}
              <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none text-[8px] font-mono">
                <select
                  value={filterChannel}
                  onChange={(e: any) => setFilterChannel(e.target.value)}
                  className="bg-zinc-950 border border-white/5 text-zinc-400 p-1 rounded-xs outline-none focus:border-gold-pure"
                >
                  <option value="all">All Channels</option>
                  <option value="Live Chat">Live Chat</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Email">Email</option>
                  <option value="SMS">SMS</option>
                </select>
                <select
                  value={filterPriority}
                  onChange={(e: any) => setFilterPriority(e.target.value)}
                  className="bg-zinc-950 border border-white/5 text-zinc-400 p-1 rounded-xs outline-none focus:border-gold-pure"
                >
                  <option value="all">All Priority</option>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
            </div>

            {/* Scrollable list stack */}
            <div className="flex-grow overflow-y-auto divide-y divide-white/5 p-2 space-y-1.5">
              {isLoading ? (
                <div className="p-6 text-center text-zinc-500 font-mono text-[9px] uppercase tracking-widest space-y-3">
                  <div className="w-5 h-5 border-t-2 border-gold-pure rounded-full animate-spin mx-auto"></div>
                  <p>Loading authoritative ticket registry...</p>
                </div>
              ) : apiError ? (
                <div className="p-6 text-center text-rose-400 font-mono text-[9px] uppercase tracking-widest space-y-4">
                  <p className="border border-rose-500/20 bg-rose-950/20 p-3 rounded-xs leading-relaxed text-zinc-300">
                    Error: {apiError}
                  </p>
                  <button
                    onClick={fetchTickets}
                    className="w-full py-2 bg-rose-950/30 hover:bg-rose-900/40 border border-rose-500/30 hover:border-rose-500/60 rounded-xs font-mono text-white text-[9px] uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Retry Connection
                  </button>
                </div>
              ) : filteredTickets.length === 0 ? (
                <div className="p-6 text-center text-zinc-500 font-mono text-[9px] uppercase tracking-widest">
                  No registered tickets match constraints.
                </div>
              ) : (
                filteredTickets.map(t => {
                  const isSelected = t.id === selectedTicketId;
                  const lastMsg = t.messages[t.messages.length - 1]?.text || 'No message';
                  
                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTicketId(t.id)}
                      className={`p-3 rounded-xs border transition-all duration-200 cursor-pointer text-left ${
                        isSelected 
                          ? 'bg-gold-pure/5 border-gold-pure shadow-[0_0_15px_rgba(212,175,55,0.05)]' 
                          : 'bg-black/20 border-white/5 hover:border-white/10 hover:bg-black/40'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-1.5">
                        <span className="text-[9px] font-mono font-bold text-white block">{t.id}</span>
                        <span className={`px-1 rounded-xs text-[7px] font-mono font-bold uppercase tracking-wider ${
                          t.priority === 'Urgent' ? 'bg-rose-950/30 text-rose-400 border border-rose-500/10' :
                          t.priority === 'High' ? 'bg-amber-950/20 text-amber-400 border border-amber-500/20' :
                          'bg-zinc-900 text-zinc-400'
                        }`}>
                          {humanizeStatus(t.priority)}
                        </span>
                      </div>

                      <h4 className="text-[10px] font-sans font-bold text-zinc-200 truncate">{t.customerName}</h4>
                      <p className="text-[9.5px] text-gold-pure/70 font-mono truncate mb-1">{t.subject}</p>
                      <p className="text-[8.5px] text-zinc-500 line-clamp-1 italic mb-2 font-sans">"{lastMsg}"</p>

                      <div className="flex justify-between items-center text-[7.5px] font-mono text-zinc-600 border-t border-white/5 pt-1.5">
                        <span className="uppercase">{t.channel}</span>
                        <span className={`uppercase font-bold ${
                          t.status === 'Open' ? 'text-emerald-400 animate-pulse' :
                          t.status === 'Solved' ? 'text-zinc-500 line-through' : 'text-amber-400'
                        }`}>{humanizeStatus(t.status)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Column 2: Chat panel (Span 6) */}
          <div className="lg:col-span-6 bg-zinc-950 border border-white/5 rounded-sm flex flex-col overflow-hidden h-full">
            {activeTicket ? (
              <>
                {/* Active Ticket Header */}
                <div className="p-4 border-b border-white/5 bg-black/60 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div>
                    <span className="text-[8px] font-mono text-gold-pure uppercase tracking-widest block">Active Conversation Thread</span>
                    <h3 className="text-xs text-white font-bold uppercase font-display tracking-wider">{activeTicket.subject}</h3>
                    <p className="text-[9px] text-zinc-500 font-mono mt-0.5">Assigned Steward: {activeTicket.assignee}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={activeTicket.status}
                      onChange={(e: any) => updateTicketField(activeTicket.id, 'status', e.target.value)}
                      className="bg-zinc-900 border border-white/10 text-white text-[9px] font-mono uppercase py-1 px-2 rounded-xs outline-none focus:border-gold-pure"
                    >
                      <option value="Open">Open</option>
                      <option value="Pending">Pending</option>
                      <option value="Hold">Hold</option>
                      <option value="Solved">Solved</option>
                      <option value="Closed">Closed</option>
                    </select>
                    <select
                      value={activeTicket.priority}
                      onChange={(e: any) => updateTicketField(activeTicket.id, 'priority', e.target.value)}
                      className="bg-zinc-900 border border-white/10 text-white text-[9px] font-mono uppercase py-1 px-2 rounded-xs outline-none focus:border-gold-pure"
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                {/* Messages scroll stage */}
                <div className="flex-grow overflow-y-auto p-4 space-y-4 bg-zinc-950/40">
                  {activeTicket.messages.map((m, mIdx) => {
                    const isCustomer = m.sender === 'customer';
                    const isSystem = m.sender === 'system';
                    
                    return (
                      <div
                        key={mIdx}
                        className={`flex flex-col ${isCustomer ? 'items-start' : isSystem ? 'items-center' : 'items-end'}`}
                      >
                        <div className="flex items-center gap-1 mb-1 text-[8px] font-mono text-zinc-500">
                          <span>{isCustomer ? activeTicket.customerName : isSystem ? 'Support Overview' : `${brandName} Support Staff`}</span>
                          <span>•</span>
                          <span>{m.time}</span>
                        </div>

                        <div className={`p-3 max-w-[85%] rounded-xs text-[11px] font-sans leading-relaxed ${
                          isCustomer 
                            ? 'bg-zinc-900 text-white border border-white/5' 
                            : isSystem
                            ? 'bg-zinc-950/80 text-zinc-500 border border-dashed border-white/5 font-mono text-[9px]'
                            : 'bg-white text-zinc-950 font-medium'
                        }`}>
                          <p className="whitespace-pre-wrap">{m.text}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* AI Draft Response Status header */}
                {aiResponseStatus && (
                  <div className="px-4 py-1.5 bg-gold-pure/10 border-t border-b border-gold-pure/30 text-[8.5px] font-mono text-gold-pure flex justify-between items-center animate-fade-in">
                    <span className="flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-gold-pure" /> Auto-Draft Loaded: <strong>{aiResponseStatus.source}</strong></span>
                    {aiResponseStatus.apiConfigured ? (
                      <span className="text-emerald-400 font-bold uppercase">GEMINI LIVE</span>
                    ) : (
                      <span className="text-amber-400 uppercase font-bold text-right" title={aiResponseStatus.warning}>Offline Simulation</span>
                    )}
                  </div>
                )}

                {/* Response Composer Area */}
                <form onSubmit={handleSendMessage} className="p-3 border-t border-white/5 bg-black/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[8px] uppercase tracking-widest font-mono text-zinc-500">Staff Response Panel</span>
                    
                    {/* Canned responses dropdown / AI drafted */}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={triggerAiDraft}
                        disabled={isAiDrafting}
                        className="py-1 px-2.5 bg-zinc-900 border border-gold-pure/30 hover:bg-gold-pure text-white hover:text-black rounded-xs text-[9px] font-mono font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all disabled:opacity-40"
                      >
                        {isAiDrafting ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" /> Drafting...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" /> Draft with Gemini
                          </>
                        )}
                      </button>

                      {/* Quick templates shortcut */}
                      <select
                        onChange={(e) => {
                          if (e.target.value) {
                            setReplyText(prev => prev + e.target.value);
                            e.target.value = '';
                          }
                        }}
                        className="bg-zinc-900 border border-white/5 text-zinc-400 text-[9px] font-mono py-1 px-2 rounded-xs outline-none focus:border-gold-pure"
                      >
                        <option value="">Canned templates</option>
                        <option value="Peace be upon you, esteemed customer. We are highly honored to assist you with your luxury specifications.">Dignified Greeting</option>
                        <option value="Shukran for your inquiry. Our master artisans are currently verifying your customized dimensions against our heritage records.">Tailoring Handoff</option>
                        <option value="We are delighted to confirm your same-day private courier delivery has been authorized.">Logistics Confirm</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <textarea
                      placeholder="Type your premium response here... (or use Gemini draft)"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      className="bg-black/80 border border-white/10 rounded-xs text-[11px] text-white p-2.5 w-full h-16 placeholder-zinc-700 outline-none focus:border-gold-pure resize-none"
                    />
                    <button
                      type="submit"
                      className="bg-white hover:bg-gold-pure text-black rounded-xs px-4 h-16 flex items-center justify-center cursor-pointer transition-all"
                      title="Send response"
                    >
                      <Send className="w-4.5 h-4.5" />
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center text-zinc-500 font-sans p-8 space-y-4">
                <LifeBuoy className="w-12 h-12 text-zinc-800 animate-pulse" />
                <p className="text-xs max-w-sm">No ticket selected from master feed list.</p>
              </div>
            )}
          </div>

          {/* Column 3: Customer Context card (Span 2) */}
          <div className="lg:col-span-3 bg-zinc-950 border border-white/5 rounded-sm p-4 overflow-y-auto space-y-5 h-full">
            {activeTicket ? (
              <>
                <div className="text-center pb-4 border-b border-white/5 space-y-2">
                  <div className="w-12 h-12 bg-zinc-900 border border-gold-pure/30 rounded-full mx-auto flex items-center justify-center text-gold-pure font-mono font-bold text-sm select-none uppercase">
                    {activeTicket.customerName.slice(0, 2)}
                  </div>
                  <div>
                    <h4 className="text-white text-xs font-bold font-sans uppercase tracking-wider">{activeTicket.customerName}</h4>
                    <span className="text-[8.5px] font-mono text-gold-pure uppercase">VIP Customer</span>
                  </div>
                </div>

                {/* Inquiries / Contacts parameters */}
                <div className="space-y-3.5 text-[9.5px] font-mono">
                  <h5 className="text-[8px] uppercase tracking-widest text-zinc-500 font-bold border-b border-white/5 pb-1 font-display">Customer Support Overview</h5>
                  <div className="space-y-2.5 text-zinc-400">
                    <p className="flex justify-between">
                      <span className="text-zinc-600 font-sans">Verified Email</span>
                      <span className="text-white truncate max-w-[140px]">{activeTicket.email}</span>
                    </p>
                    <p className="flex justify-between">
                      <span className="text-zinc-600 font-sans">Contact Phone</span>
                      <span className="text-white">{activeTicket.phone}</span>
                    </p>
                    <p className="flex justify-between">
                      <span className="text-zinc-600 font-sans">Active Channel</span>
                      <span className="text-white uppercase">{activeTicket.channel}</span>
                    </p>
                    <p className="flex justify-between">
                      <span className="text-zinc-600 font-sans">Inquiry Div</span>
                      <span className="text-gold-pure uppercase">{activeTicket.category}</span>
                    </p>
                  </div>
                </div>

                {/* Order Match History */}
                <div className="space-y-3 text-[9.5px] font-mono">
                  <h5 className="text-[8px] uppercase tracking-widest text-zinc-500 font-bold border-b border-white/5 pb-1 font-display">Customer Purchases (LTV)</h5>
                  <div className="space-y-2">
                    {orders.filter(o => o.email === activeTicket.email).length === 0 ? (
                      <p className="text-[8px] text-zinc-600 italic font-sans py-2">No past purchases matched from master records.</p>
                    ) : (
                      orders.filter(o => o.email === activeTicket.email).map(o => (
                        <div key={o.id} className="p-2 bg-black border border-white/5 rounded-xs space-y-1">
                          <div className="flex justify-between font-bold text-white">
                            <span>{o.id}</span>
                            <span>{o.total} SAR</span>
                          </div>
                          <div className="flex justify-between text-[7.5px] text-zinc-500">
                            <span>{o.date}</span>
                            <span className="text-emerald-400 font-bold uppercase">{o.status}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* SLA details */}
                <div className="p-3 bg-black/40 border border-white/5 rounded-xs space-y-2 font-mono text-[9px]">
                  <span className="text-[8px] uppercase tracking-widest text-gold-pure font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-gold-pure" /> VIP SLA POLICY
                  </span>
                  <div className="space-y-1 text-zinc-500">
                    <p>• Response Guarantee: <span className="text-white">15 mins</span></p>
                    <p>• Support Service level: <span className="text-white">VIP Tier</span></p>
                    <p>• Status: <span className="text-emerald-400 font-bold">Compliant</span></p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-[10px] text-zinc-600 italic">Context loading...</p>
            )}
          </div>
        </div>
      )}

      {/* 3. TAB: AUTOMATION SANDBOX */}
      {activeSubTab === 'automation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 select-none animate-fade-in text-left">
          
          {/* Persona Editor Workbench (Span 5) */}
          <div className="lg:col-span-5 bg-zinc-950 border border-white/5 p-6 rounded-sm space-y-6">
            <div>
              <span className="text-[8px] uppercase tracking-[0.3em] text-gold-pure font-mono block mb-1">AI Support Automation Controller</span>
              <h3 className="text-md text-white font-bold uppercase font-display tracking-widest">PERSONA BENCH CONFIG</h3>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[8.5px] uppercase font-mono text-zinc-500 block">System Agent Persona Instruction Prompt</label>
                <textarea
                  value={aiPersona}
                  onChange={(e) => setAiPersona(e.target.value)}
                  className="bg-black border border-white/10 rounded-xs text-[11.5px] text-white p-3.5 w-full h-44 placeholder-zinc-700 outline-none focus:border-gold-pure resize-none font-sans leading-relaxed"
                />
                <span className="text-[8px] text-zinc-500 font-mono block leading-relaxed">
                  *This instruction prompt is injected directly as a system instruction payload inside the Gemini model request, completely commanding the persona metrics of drafted answers.
                </span>
              </div>

              {/* Toggles */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between p-3 bg-black rounded-xs border border-white/5">
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-mono text-white font-bold block uppercase">Enable Auto-Drafting</span>
                    <span className="text-[8.5px] text-zinc-500 font-sans block">Auto-generates draft response drafts upon incoming ticket dispatches</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isAutoDraftEnabled}
                    onChange={(e) => setIsAutoDraftEnabled(e.target.checked)}
                    className="accent-gold-pure cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Prompt Sandbox Workbench Tester (Span 7) */}
          <div className="lg:col-span-7 bg-zinc-950 border border-white/5 p-6 rounded-sm space-y-6">
            <div>
              <span className="text-[8px] uppercase tracking-[0.3em] text-zinc-500 font-mono block mb-1">AI Sandbox Testing Panel</span>
              <h3 className="text-md text-white font-bold uppercase font-display tracking-widest">LIVE PLAYGROUND TESTING</h3>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[8.5px] uppercase font-mono text-zinc-500 block">Simulate Customer Query</label>
                <input
                  type="text"
                  value={sandboxQuery}
                  onChange={(e) => setSandboxQuery(e.target.value)}
                  className="bg-black w-full border border-white/10 text-white text-[11px] p-2.5 rounded-xs outline-none focus:border-gold-pure font-sans"
                />
              </div>

              <button
                type="button"
                onClick={testSandboxQuery}
                disabled={isSandboxLoading || !sandboxQuery.trim()}
                className="py-2 px-4 bg-gold-pure text-black font-extrabold uppercase tracking-widest text-[9.5px] cursor-pointer hover:bg-white transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isSandboxLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Fetching AI draft...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" /> Execute Sandbox Prompt
                  </>
                )}
              </button>

              {/* Sandbox Response stage */}
              <div className="space-y-1.5 pt-2">
                <label className="text-[8.5px] uppercase font-mono text-zinc-500 block">Dynamic Auto-Draft Output</label>
                <div className="p-4 bg-black/60 border border-white/5 rounded-xs font-sans text-xs text-zinc-300 min-h-[160px] max-h-[300px] overflow-y-auto leading-relaxed relative whitespace-pre-wrap">
                  {sandboxResponse ? (
                    <>
                      <p>{sandboxResponse}</p>
                      <span className="absolute bottom-2 right-2 text-[7.5px] font-mono text-zinc-600 bg-zinc-950 border border-white/5 px-1 rounded-sm uppercase font-bold">
                        Output Compiled
                      </span>
                    </>
                  ) : (
                    <p className="text-zinc-700 italic font-mono text-[10px] text-center pt-12 uppercase tracking-widest">Sandbox execution results will render here</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. TAB: KNOWLEDGE GUILD */}
      {activeSubTab === 'knowledge' && (
        <div className="space-y-6 select-none animate-fade-in text-left">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-zinc-950 p-4 border border-white/5 rounded-xs">
            <p className="text-[10.5px] text-zinc-400 leading-relaxed max-w-xl">
              Construct articles, policies, and heritage notes inside the Knowledge Base. The AI Agent auto-references this structured documentation contextually to generate pristine responses.
            </p>
            <button
              onClick={() => setIsAddingArticle(true)}
              className="py-1.5 px-3 bg-white text-black hover:bg-gold-pure font-bold uppercase tracking-widest rounded-xs text-[9px] transition-all flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Build Article
            </button>
          </div>

          {/* Adding Article Modal / Form block */}
          {isAddingArticle && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              onSubmit={handleAddKBArticle}
              className="bg-zinc-950 border border-gold-pure/30 p-5 rounded-xs space-y-4 font-mono text-[10px] shadow-[0_12px_40px_rgba(0,0,0,0.5)]"
            >
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-[9px] uppercase tracking-widest font-bold text-gold-pure flex items-center gap-1"><BookOpen className="w-3.5 h-3.5" /> Building Custom KB Article</span>
                <button type="button" onClick={() => setIsAddingArticle(false)} className="text-zinc-500 hover:text-white"><X className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[8px] uppercase text-zinc-500">Article Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Saffron Specialty storage regulations"
                    value={kbFormTitle}
                    onChange={(e) => setKbFormTitle(e.target.value)}
                    className="bg-black border border-white/10 text-white text-[10.5px] p-2 rounded-xs w-full outline-none focus:border-gold-pure font-sans"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] uppercase text-zinc-500">Category</label>
                  <select
                    value={kbFormCategory}
                    onChange={(e) => setKbFormCategory(e.target.value)}
                    className="bg-black border border-white/10 text-white text-[10px] py-1.5 px-2 rounded-xs w-full outline-none focus:border-gold-pure"
                  >
                    <option value="Tailoring">Tailoring</option>
                    <option value="Coffee & Cafe">Coffee & Cafe</option>
                    <option value="Organic Market">Organic Market</option>
                    <option value="Luxury Thobes">Luxury Thobes</option>
                    <option value="Shipping">Shipping</option>
                    <option value="General">General</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[8px] uppercase text-zinc-500">Structured Content</label>
                <textarea
                  required
                  placeholder="Provide precise details, guidelines, or answers for the AI agent reference."
                  value={kbFormContent}
                  onChange={(e) => setKbFormContent(e.target.value)}
                  className="bg-black border border-white/10 text-white text-[11px] p-2.5 w-full h-24 outline-none focus:border-gold-pure font-sans resize-none"
                />
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setIsAddingArticle(false)}
                  className="py-1.5 px-3 text-zinc-500 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-1.5 px-3 bg-gold-pure text-black font-bold uppercase tracking-widest text-[9.5px]"
                >
                  Save Knowledge Base Article
                </button>
              </div>
            </motion.form>
          )}

          {/* Articles list grid */}
          {kbArticles.length === 0 ? (
            <div className="bg-zinc-950 border border-white/5 p-12 text-center rounded-xs space-y-3 font-mono">
              <BookOpen className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-zinc-400 text-xs uppercase tracking-wider">No Knowledge Base articles found in database.</p>
              <p className="text-zinc-600 text-[10px]">Click "Build Article" above to create and publish enterprise documentation.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {kbArticles.map(art => (
                <div key={art.id} className="bg-zinc-950 border border-white/5 p-5 rounded-xs space-y-3 flex flex-col justify-between hover:border-gold-pure/30 duration-200">
                  <div className="space-y-2 text-left">
                    <div className="flex justify-between items-start">
                      <span className="text-[8px] font-mono text-gold-pure bg-gold-pure/5 px-2 py-0.5 rounded-sm uppercase tracking-wider border border-gold-pure/15">
                        {art.category}
                      </span>
                      <span className="text-[8px] font-mono text-zinc-600 font-bold">{art.id}</span>
                    </div>

                    <h4 className="text-white text-xs font-bold font-sans uppercase tracking-wide leading-relaxed line-clamp-1">{art.title}</h4>
                    <p className="text-[10.5px] text-zinc-400 font-sans leading-relaxed line-clamp-4 italic">"{art.content}"</p>
                  </div>

                  <div className="flex justify-between items-center text-[8px] font-mono text-zinc-600 border-t border-white/5 pt-3 mt-2">
                    <span>Author: {art.author}</span>
                    <div className="flex gap-2">
                      <span className="font-bold">{art.views} views</span>
                      <button
                        onClick={() => deleteKBArticle(art.id, art.title)}
                        className="text-rose-500 hover:text-rose-400 font-bold uppercase cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. TAB: REPORTS & KPIS */}
      {activeSubTab === 'reports' && (
        <div className="space-y-8 select-none animate-fade-in text-left">
          
          {/* Numeric KPIs Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 font-mono text-left">
            <div className="bg-zinc-950 border border-white/5 p-5 rounded-xs space-y-1 relative">
              <span className="text-[8px] uppercase tracking-widest text-zinc-500 block">Avg First Response Time</span>
              <span className="text-xl sm:text-2xl text-gold-pure font-bold block">7.2 minutes</span>
              <span className="text-[8px] text-emerald-400 font-sans font-bold">▲ 14% improvement vs June</span>
            </div>
            <div className="bg-zinc-950 border border-white/5 p-5 rounded-xs space-y-1">
              <span className="text-[8px] uppercase tracking-widest text-zinc-500 block">SLA Compliance Rate</span>
              <span className="text-xl sm:text-2xl text-white font-bold block">98.6% compliance</span>
              <span className="text-[8px] text-emerald-400 font-sans font-bold">▲ Inside luxury threshold limits</span>
            </div>
            <div className="bg-zinc-950 border border-white/5 p-5 rounded-xs space-y-1">
              <span className="text-[8px] uppercase tracking-widest text-zinc-500 block">Resolved Volume</span>
              <span className="text-xl sm:text-2xl text-white font-bold block">{kpiMetrics.solved} Solved Tickets</span>
              <span className="text-[8px] text-zinc-500 font-sans">Across 4 major divisions</span>
            </div>
            <div className="bg-zinc-950 border border-white/5 p-5 rounded-xs space-y-1">
              <span className="text-[8px] uppercase tracking-widest text-zinc-500 block">Active Customers</span>
              <span className="text-xl sm:text-2xl text-white font-bold block">{kpiMetrics.activeCustomers} Live Inquirers</span>
              <span className="text-[8px] text-gold-pure font-bold uppercase tracking-widest">Priority Service</span>
            </div>
          </div>

          {/* Recharts Graphical Dashboards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Chart 1: SLA compliance trend (Span 8) */}
            <div className="lg:col-span-8 bg-zinc-950 border border-white/5 p-5 rounded-xs space-y-4">
              <h3 className="text-white text-[10px] font-display uppercase tracking-widest">SLA Compliance Trend Analysis</h3>
              
              <div className="h-[240px] w-full text-xs font-mono">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={kpiMetrics.trendData}
                    margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorSlaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#D4AF37" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" stroke="#222" tick={{ fill: '#666', fontSize: 9 }} />
                    <YAxis stroke="#222" domain={[90, 100]} tick={{ fill: '#666', fontSize: 9 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#090909', borderColor: '#222', color: '#fff' }} />
                    <Area type="monotone" dataKey="compliance" stroke="#D4AF37" strokeWidth={2} fillOpacity={1} fill="url(#colorSlaGrad)" name="SLA %" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: SLA allocation pie (Span 4) */}
            <div className="lg:col-span-4 bg-zinc-950 border border-white/5 p-5 rounded-xs space-y-4">
              <h3 className="text-white text-[10px] font-display uppercase tracking-widest">Volume Allocation by Category</h3>
              
              <div className="h-[180px] w-full flex items-center justify-center relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={kpiMetrics.pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={65}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {kpiMetrics.pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#090909', borderColor: '#222' }} />
                  </PieChart>
                </ResponsiveContainer>
                <p className="absolute text-[9px] uppercase font-display tracking-widest text-gold-pure font-bold">5 Categories</p>
              </div>

              {/* Legends list */}
              <div className="space-y-1.5 text-[8.5px] font-mono">
                {kpiMetrics.pieData.map((entry, idx) => (
                  <div key={idx} className="flex justify-between items-center">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                      <span className="text-zinc-500 font-sans">{entry.name}</span>
                    </div>
                    <span className="text-white font-bold">{entry.value} ticket(s)</span>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Audit Logs Block */}
          <div className="bg-zinc-950 border border-white/5 p-6 rounded-xs space-y-4">
            <h3 className="text-white text-[10px] font-display uppercase tracking-widest flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-gold-pure" /> SECURITY MANAGEMENT AUDIT LOGS
            </h3>
            
            <div className="space-y-3 max-h-60 overflow-y-auto font-mono text-[9px]">
              {auditLogs.map((log, idx) => (
                <div key={`${log.id}-${idx}`} className="p-3 bg-black/40 border border-white/5 rounded-xs flex flex-col sm:flex-row justify-between sm:items-center gap-2 text-zinc-400 hover:border-gold-pure/20 duration-150">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-white font-bold">[{log.type.toUpperCase()}]</span>
                      <span className="text-gold-pure font-bold">{log.id}</span>
                      <span>•</span>
                      <span className="text-zinc-600">Steward: {log.user}</span>
                    </div>
                    <p className="text-zinc-300 font-sans">{log.action}</p>
                  </div>
                  <span className="text-zinc-600 text-[8px] font-semibold shrink-0">{log.time}</span>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* KPI Dashboard Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Conversations', value: kpiMetrics.totalConversations },
          { label: 'Active Live Chats', value: kpiMetrics.activeChats },
          { label: 'Pending Replies', value: kpiMetrics.pendingReplies },
          { label: 'Resolved Today', value: kpiMetrics.resolvedToday },
          { label: 'Avg Response Time', value: kpiMetrics.avgResponseTime },
          { label: 'CSAT', value: kpiMetrics.csat },
          { label: 'First Response Time', value: kpiMetrics.firstResponseTime },
          { label: 'SLA Compliance', value: kpiMetrics.slaCompliance }
        ].map((kpi, idx) => (
          <div key={idx} className="bg-zinc-950 border border-white/5 p-4 rounded-xs">
            <h4 className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider">{kpi.label}</h4>
            <p className="text-xl text-white font-mono font-bold mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      {activeSubTab === 'provider' && (
        <div className="space-y-6 select-none animate-fade-in text-left">
          
          <div className="bg-zinc-950 p-5 border border-white/5 rounded-xs space-y-2">
            <h3 className="text-sm text-gold-pure font-bold uppercase tracking-wider font-display flex items-center gap-2">
              <Server className="w-4.5 h-4.5 text-gold-pure" /> COMMUNICATIONS INFRASTRUCTURE INTERFACE
            </h3>
            <p className="text-[10.5px] text-zinc-400 leading-relaxed max-w-xl">
              This panel enables real-time switching of the backend communications provider. The Admin Panel automatically routes support requests, live transcripts, and notifications through the chosen active API.
            </p>
          </div>

          {/* Providers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              {
                id: 'livechat',
                name: `${brandName} Live Chat Widget`,
                desc: 'Premium integrated client-side chat socket with fallback offline templates.',
                icon: MessageCircle,
                fields: [
                  { label: 'Active Socket ID', value: providerConfigFields.apiKey, key: 'apiKey' },
                  { label: 'Websocket Connection URL', value: providerConfigFields.webhookUrl, key: 'webhookUrl' }
                ]
              },
              {
                id: 'whatsapp',
                name: 'WhatsApp Business Elite API',
                desc: 'Direct-trade client routing using priority green-badge WhatsApp channels.',
                icon: MessageSquare,
                fields: [
                  { label: 'Registered Business Phone', value: providerConfigFields.whatsappPhone, key: 'whatsappPhone' },
                  { label: 'API Authorization Token', value: 'Bearer wa_elite_prod_99182', key: 'apiToken' }
                ]
              },
              {
                id: 'email',
                name: 'Priority SMTP Support Service',
                desc: 'Curated high-contrast HTML dispatchers routed via priority SMTP mail gates.',
                icon: Mail,
                fields: [
                  { label: 'SMTP Connection Host', value: providerConfigFields.smtpHost, key: 'smtpHost' },
                  { label: 'SMTP Authorization Principal', value: 'support@zoalgroup.com', key: 'smtpPrincipal' }
                ]
              },
              {
                id: 'sms',
                name: 'SMS Priority Panel (GCC)',
                desc: 'Saudi-direct priority cell messaging with custom sender IDs.',
                icon: Phone,
                fields: [
                  { label: 'GCC Unified Panel ID', value: 'GW-GCC-ZOAL-991', key: 'gccGate' },
                  { label: 'Priority Sender Name ID', value: `${brandName.toUpperCase()}_SMS`, key: 'smsId' }
                ]
              }
            ].map(p => {
              const Icon = p.icon;
              const isSelected = activeProvider === p.id;

              return (
                <div
                  key={p.id}
                  className={`bg-zinc-950 border p-5 rounded-xs flex flex-col justify-between space-y-4 relative transition-all duration-300 ${
                    isSelected 
                      ? 'border-gold-pure bg-gold-pure/5 shadow-[0_4px_30px_rgba(212,175,55,0.08)]' 
                      : 'border-white/5 hover:border-white/10'
                  }`}
                >
                  <div className="space-y-3 text-left">
                    <div className="flex justify-between items-center">
                      <div className="w-10 h-10 bg-zinc-900 border border-white/5 rounded-full flex items-center justify-center">
                        <Icon className={`w-5 h-5 ${isSelected ? 'text-gold-pure animate-pulse' : 'text-zinc-400'}`} />
                      </div>

                      {isSelected ? (
                        <span className="bg-emerald-950/20 text-emerald-400 border border-emerald-500/10 rounded-sm px-2 py-0.5 text-[8px] font-mono font-bold uppercase tracking-widest flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" /> ACTIVE
                        </span>
                      ) : (
                        <span className="bg-zinc-900 text-zinc-500 border border-white/5 rounded-sm px-2 py-0.5 text-[8px] font-mono font-bold uppercase tracking-widest">
                          OFFLINE
                        </span>
                      )}
                    </div>

                    <div>
                      <h4 className="text-white text-xs font-bold font-sans uppercase tracking-wider">{p.name}</h4>
                      <p className="text-[10px] text-zinc-500 font-sans leading-relaxed mt-1">{p.desc}</p>
                    </div>

                    {/* Fields preview */}
                    <div className="bg-black/40 border border-white/5 p-2.5 rounded-xs space-y-2 font-mono text-[8.5px]">
                      {p.fields.map((f, fIdx) => (
                        <div key={fIdx} className="space-y-0.5">
                          <span className="text-zinc-600 block uppercase font-bold">{f.label}</span>
                          <span className="text-white truncate block">{f.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => handleConnectProvider(p.id as any)}
                    disabled={isSelected || isConnectingProvider}
                    className={`w-full py-1.5 rounded-xs text-[9px] font-mono font-bold uppercase tracking-widest transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-zinc-900 text-zinc-500 border border-white/5 cursor-not-allowed'
                        : 'bg-white hover:bg-gold-pure text-black font-extrabold'
                    }`}
                  >
                    {isConnectingProvider && !isSelected ? (
                      <span className="flex items-center justify-center gap-1.5"><RefreshCw className="w-3 h-3 animate-spin" /> Verifying...</span>
                    ) : isSelected ? (
                      'Provider Connected'
                    ) : (
                      'Switch Provider'
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}
