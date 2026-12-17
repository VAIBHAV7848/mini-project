'use client';

import React, { useState, useEffect, useCallback, useTransition } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Dialog } from '@/components/ui/Dialog';
import { useRole } from '@/components/layout/RoleContext';
import {
  Layers,
  Loader2,
  FolderOpen,
  ExternalLink,
  Star,
  Plus,
  ShoppingCart,
  CheckCircle2,
  AlertCircle,
  Clock,
  Search,
  ChevronLeft,
  ChevronRight,
  Package,
  RefreshCw,
  Check,
  Tag,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';

interface GigTier {
  name: string;
  price: number;
  deliveryDays: number;
  description: string;
}

interface Gig {
  id: string;
  title: string;
  description: string;
  category: string;
  tiers?: string | GigTier[];
  freelancer: { id?: string; name: string; devScore: number };
  _count: { orders: number };
  semanticScore?: number;
  matchedTokens?: string[];
}

interface Order {
  id: string;
  gigId: string;
  clientId: string;
  tierName: string;
  amount: number;
  status: string;
  createdAt: string;
  gig: {
    id: string;
    title: string;
    category: string;
    freelancer: { id: string; name: string };
  };
  client: {
    id: string;
    name: string;
    email: string;
  };
}

const CATEGORIES = [
  { id: 'all', label: 'All Services' },
  { id: 'WEB_DEV', label: 'Web Development' },
  { id: 'SECURITY', label: 'Security & Audit' },
  { id: 'SYSTEMS', label: 'Systems & OS' },
  { id: 'DATABASE', label: 'Database & Ledger' },
  { id: 'AI_INTEGRATION', label: 'AI & Automation' },
];

export default function GigsPage() {
  const { role, currentPersona } = useRole();
  const [activeTab, setActiveTab] = useState<'marketplace' | 'orders'>('marketplace');

  // Marketplace State
  const [gigs, setGigs] = useState<Gig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search, Category, and Pagination state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [semanticMode, setSemanticMode] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Orders State
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Modal states
  const [selectedGig, setSelectedGig] = useState<Gig | null>(null);
  const [selectedTierIndex, setSelectedTierIndex] = useState<number>(0);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Create gig form state — Custom tiers
  const [gigTitle, setGigTitle] = useState('');
  const [gigDescription, setGigDescription] = useState('');
  const [gigCategory, setGigCategory] = useState('WEB_DEV');

  // Tier 1: Basic
  const [basicName, setBasicName] = useState('Basic');
  const [basicPrice, setBasicPrice] = useState('250');
  const [basicDays, setBasicDays] = useState('3');
  const [basicDesc, setBasicDesc] = useState('Starter tier with core implementation deliverables.');

  // Tier 2: Standard
  const [standardName, setStandardName] = useState('Standard');
  const [standardPrice, setStandardPrice] = useState('750');
  const [standardDays, setStandardDays] = useState('7');
  const [standardDesc, setStandardDesc] = useState('Complete production-grade feature slice with tests.');

  // Tier 3: Premium
  const [premiumName, setPremiumName] = useState('Premium');
  const [premiumPrice, setPremiumPrice] = useState('1500');
  const [premiumDays, setPremiumDays] = useState('14');
  const [premiumDesc, setPremiumDesc] = useState('Full stack architecture with CI/CD deployment.');

  // Order & form status
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1); // reset to page 1 on search change
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchGigs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedCategory && selectedCategory !== 'all') {
        params.set('category', selectedCategory);
      }
      if (debouncedSearch) {
        params.set('search', debouncedSearch);
        if (semanticMode) {
          params.set('mode', 'semantic');
        }
      }
      params.set('page', page.toString());
      params.set('limit', '8');

      const res = await fetch(`/api/gigs?${params.toString()}`, {
        headers: { 'x-user-id': currentPersona.id },
      });
      const data = await res.json();
      if (data.success && data.data) {
        setGigs(data.data.items || []);
        if (data.data.pagination) {
          setTotalPages(data.data.pagination.totalPages || 1);
          setTotalCount(data.data.pagination.total || 0);
        }
      } else {
        setError(data.error?.message || 'Failed to load marketplace gigs.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setLoading(false);
    }
  }, [currentPersona.id, selectedCategory, debouncedSearch, semanticMode, page]);

  const fetchOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const res = await fetch('/api/orders', {
        headers: { 'x-user-id': currentPersona.id },
      });
      const data = await res.json();
      if (data.success) {
        setOrders(data.data || []);
      } else {
        setOrdersError(data.error?.message || 'Failed to load orders.');
      }
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setOrdersLoading(false);
    }
  }, [currentPersona.id]);

  useEffect(() => {
    if (activeTab === 'marketplace') {
      fetchGigs();
    } else {
      fetchOrders();
    }
  }, [activeTab, fetchGigs, fetchOrders]);

  const parseTiers = (rawTiers?: string | GigTier[]): GigTier[] => {
    if (!rawTiers) return [];
    if (Array.isArray(rawTiers)) return rawTiers;
    try {
      const parsed = JSON.parse(rawTiers);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const handleOpenGig = (gig: Gig) => {
    setSelectedGig(gig);
    setSelectedTierIndex(0);
    setActionError(null);
    setActionSuccess(null);
    setIsViewModalOpen(true);
  };

  // Place Order (CLIENT / ADMIN)
  const handlePlaceOrder = async () => {
    if (!selectedGig) return;
    const tiers = parseTiers(selectedGig.tiers);
    const chosenTier = tiers[selectedTierIndex] || {
      name: 'Standard',
      price: 500,
      deliveryDays: 7,
      description: 'Standard delivery',
    };

    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentPersona.id,
        },
        body: JSON.stringify({
          gigId: selectedGig.id,
          tierName: chosenTier.name,
          amount: chosenTier.price,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setActionSuccess(`Order placed for ${chosenTier.name} tier! Escrow terms established.`);
        fetchGigs();
        setTimeout(() => {
          setIsViewModalOpen(false);
          setActionSuccess(null);
          // Switch to Orders tab so user sees their new order
          setActiveTab('orders');
        }, 1200);
      } else {
        setActionError(data.error?.message || 'Failed to place order.');
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Network error occurred.');
    } finally {
      setActionLoading(false);
    }
  };

  // Create Gig (FREELANCER / ADMIN)
  const handleCreateGig = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    if (gigTitle.trim().length < 5) {
      setActionError('Gig title must be at least 5 characters.');
      return;
    }
    if (gigDescription.trim().length < 20) {
      setActionError('Gig description must be at least 20 characters.');
      return;
    }

    const bPrice = parseFloat(basicPrice);
    const sPrice = parseFloat(standardPrice);
    const pPrice = parseFloat(premiumPrice);

    if (isNaN(bPrice) || bPrice <= 0 || isNaN(sPrice) || sPrice <= 0 || isNaN(pPrice) || pPrice <= 0) {
      setActionError('All tier prices must be valid positive numbers.');
      return;
    }

    const bDays = parseInt(basicDays, 10);
    const sDays = parseInt(standardDays, 10);
    const pDays = parseInt(premiumDays, 10);

    if (isNaN(bDays) || bDays < 1 || isNaN(sDays) || sDays < 1 || isNaN(pDays) || pDays < 1) {
      setActionError('All delivery turnaround times must be at least 1 day.');
      return;
    }

    const tiers: GigTier[] = [
      {
        name: basicName.trim() || 'Basic',
        price: bPrice,
        deliveryDays: bDays,
        description: basicDesc.trim() || 'Starter tier with core deliverables.',
      },
      {
        name: standardName.trim() || 'Standard',
        price: sPrice,
        deliveryDays: sDays,
        description: standardDesc.trim() || 'Complete feature slice with tests.',
      },
      {
        name: premiumName.trim() || 'Premium',
        price: pPrice,
        deliveryDays: pDays,
        description: premiumDesc.trim() || 'Full architecture with CI/CD deployment.',
      },
    ];

    setActionLoading(true);
    try {
      const res = await fetch('/api/gigs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentPersona.id,
        },
        body: JSON.stringify({
          title: gigTitle.trim(),
          description: gigDescription.trim(),
          category: gigCategory,
          tiers,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setActionSuccess('Gig created successfully and published to marketplace!');
        setGigTitle('');
        setGigDescription('');
        fetchGigs();
        setTimeout(() => {
          setIsCreateModalOpen(false);
          setActionSuccess(null);
        }, 1200);
      } else {
        setActionError(data.error?.message || 'Failed to create gig.');
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Network error occurred.');
    } finally {
      setActionLoading(false);
    }
  };

  const getOrderStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <span className="badge badge-warning">Pending Acceptance</span>;
      case 'IN_PROGRESS':
        return <span className="badge badge-brand">In Progress</span>;
      case 'COMPLETED':
        return <span className="badge badge-success">Completed</span>;
      case 'CANCELLED':
        return <span className="badge badge-danger">Cancelled</span>;
      default:
        return <span className="badge badge-default">{status}</span>;
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="border-b border-line pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">Service Marketplace</p>
            <h1 className="font-display text-2xl font-bold text-paper tracking-tight flex items-center gap-2">
              <Layers className="w-5 h-5 text-brand-dark dark:text-brand-light" aria-hidden="true" />
              Freelance Gigs & Orders
            </h1>
            <p className="text-sm text-paper-muted mt-1 font-medium">
              Browse packaged services offered by verified freelancers with milestone escrow guarantees.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {(role === 'FREELANCER' || role === 'ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setActionSuccess(null);
                  setIsCreateModalOpen(true);
                }}
                className="btn btn-sm btn-primary cursor-pointer"
              >
                <Plus className="w-4 h-4 mr-1.5" aria-hidden="true" /> Create Gig
              </button>
            )}
          </div>
        </div>

        {/* Tab Controls: Marketplace Gigs vs My Orders */}
        <div className="flex border-b border-line gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('marketplace')}
            className={`pb-3 px-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'marketplace'
                ? 'border-brand-base text-paper'
                : 'border-transparent text-paper-muted hover:text-paper'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Marketplace Gigs</span>
            {totalCount > 0 && (
              <span className="badge badge-default text-[10px] tabular-nums">{totalCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`pb-3 px-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'orders'
                ? 'border-brand-base text-paper'
                : 'border-transparent text-paper-muted hover:text-paper'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>My Orders</span>
            {orders.length > 0 && (
              <span className="badge badge-brand text-[10px] tabular-nums">{orders.length}</span>
            )}
          </button>
        </div>

        {activeTab === 'marketplace' ? (
          /* ================================================================
             TAB 1: Marketplace Gigs
             ================================================================ */
          <div className="space-y-5">
            {/* Filter Bar: Keyword / Semantic RAG Search + Category Pills */}
            <div className="bg-surface rounded-panel border border-line p-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-paper-faint absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      semanticMode
                        ? 'Describe what you need in natural language (RAG semantic search)...'
                        : 'Search gigs by title or description...'
                    }
                    className="w-full pl-9 pr-4 py-2 bg-surface-elevated border border-line rounded-lg text-sm text-paper placeholder:text-paper-faint focus:outline-none focus:border-brand-base"
                  />
                </div>
                <button
                  type="button"
                  aria-pressed={semanticMode}
                  onClick={() => {
                    setSemanticMode((prev) => !prev);
                    setPage(1);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-mono2 font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer shrink-0 ${
                    semanticMode
                      ? 'bg-brand-tint border-brand-base/50 text-brand-dark dark:text-brand-light'
                      : 'bg-surface-elevated border-line text-paper-muted hover:text-paper'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-brand-base" aria-hidden="true" />
                  <span>Semantic AI Search</span>
                </button>
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono2 transition-all whitespace-nowrap cursor-pointer border ${
                      selectedCategory === cat.id
                        ? 'bg-brand-tint border-brand-base/40 text-brand-dark dark:text-brand-light font-bold'
                        : 'bg-surface-elevated border-line text-paper-muted hover:text-paper'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Listings Table / Cards */}
            <div aria-live="polite" aria-atomic="true">
              {loading ? (
                /* Structural Loading Skeletons */
                <div className="card overflow-hidden p-0 border border-line bg-surface">
                  <div className="p-4 border-b border-line bg-surface-elevated">
                    <div className="h-4 w-40 bg-surface-highlight rounded animate-pulse" />
                  </div>
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="p-4 border-b border-line flex items-center gap-4">
                      <div className="h-4 w-48 bg-surface-highlight rounded animate-pulse flex-1" />
                      <div className="h-4 w-24 bg-surface-highlight rounded animate-pulse" />
                      <div className="h-4 w-16 bg-surface-highlight rounded animate-pulse" />
                      <div className="h-8 w-20 bg-surface-highlight rounded-lg animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : error ? (
                /* Retryable Error State */
                <div className="flex items-center gap-4 p-5 rounded-panel bg-danger-tint border border-danger/30">
                  <AlertCircle className="w-5 h-5 text-danger dark:text-danger-light shrink-0" />
                  <div className="flex-1">
                    <h3 className="font-display text-sm font-bold text-paper">Failed to load marketplace gigs</h3>
                    <p className="text-xs text-paper-muted mt-0.5">{error}</p>
                  </div>
                  <button type="button" onClick={() => fetchGigs()} className="btn btn-sm btn-secondary">
                    <RefreshCw className="w-3.5 h-3.5" /> Retry
                  </button>
                </div>
              ) : gigs.length === 0 ? (
                /* Crisp Empty State */
                <div className="py-20 flex flex-col items-center justify-center border border-dashed border-line rounded-panel bg-surface text-center">
                  <div className="w-12 h-12 rounded-xl bg-surface-elevated border border-line flex items-center justify-center mx-auto mb-3">
                    <FolderOpen className="w-6 h-6 text-paper-faint" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-bold text-paper">No Gigs Found</h3>
                  <p className="text-xs text-paper-muted mt-1 max-w-sm">
                    {debouncedSearch || selectedCategory !== 'all'
                      ? 'No services match your active search and category filters. Try clearing filters.'
                      : 'There are currently no active gigs published in the marketplace.'}
                  </p>
                  {(debouncedSearch || selectedCategory !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('all');
                        setPage(1);
                      }}
                      className="btn btn-sm btn-secondary mt-4"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="card overflow-hidden p-0 border border-line bg-surface">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse" aria-label="Available marketplace gigs">
                        <thead>
                          <tr className="border-b border-line bg-surface-elevated text-paper-faint">
                            <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold">Gig Details</th>
                            <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold">Category</th>
                            <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold">Freelancer</th>
                            <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold text-right">DevScore</th>
                            <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold text-right">Pricing</th>
                            <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {gigs.map((gig) => {
                            const tiers = parseTiers(gig.tiers);
                            const minPrice = tiers.length > 0 ? Math.min(...tiers.map((t) => t.price)) : 0;
                            return (
                              <tr key={gig.id} className="group hover:bg-surface-elevated/50 transition-colors relative">
                                <td className="py-4 px-4 align-top">
                                  <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-brand-base opacity-0 group-hover:opacity-100 transition-opacity" />
                                  <div className="flex flex-col gap-1 max-w-xl">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-display font-bold text-paper group-hover:text-brand-dark dark:group-hover:text-brand-light transition-colors">
                                        {gig.title}
                                      </span>
                                      {typeof gig.semanticScore === 'number' && gig.semanticScore > 0 && (
                                        <span className="badge badge-brand text-[10px]! py-0! px-2!">
                                          {Math.round(gig.semanticScore * 100)}% semantic fit
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-xs text-paper-muted line-clamp-2 leading-relaxed">
                                      {gig.description}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-4 px-4 align-top">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono2 text-paper-muted bg-surface-elevated border border-line">
                                    {gig.category}
                                  </span>
                                </td>
                                <td className="py-4 px-4 align-top text-xs font-medium text-paper">
                                  {gig.freelancer?.name}
                                </td>
                                <td className="py-4 px-4 align-top text-right">
                                  <span className="inline-flex items-center gap-1 font-mono2 font-bold text-brand-dark dark:text-brand-light tabular-nums">
                                    <Star className="w-3.5 h-3.5 fill-brand-base text-brand-base" aria-hidden="true" />
                                    {gig.freelancer?.devScore.toFixed(0)}
                                  </span>
                                </td>
                                <td className="py-4 px-4 align-top text-right">
                                  <span className="font-mono2 text-xs text-paper-muted">
                                    From <span className="font-bold text-paper tabular-nums">₹{minPrice.toFixed(2)}</span>
                                  </span>
                                </td>
                                <td className="py-4 px-4 align-top text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenGig(gig)}
                                    aria-label={`View details for ${gig.title}`}
                                    className="btn btn-sm btn-secondary"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" /> View
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Pagination Controls */}
                  <div className="flex items-center justify-between px-2 pt-2 text-xs text-paper-muted font-mono2">
                    <span className="tabular-nums">
                      Showing {gigs.length} of {totalCount} gigs · Page {page} of {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="btn btn-sm btn-secondary disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => p + 1)}
                        className="btn btn-sm btn-secondary disabled:opacity-40"
                      >
                        Next <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ================================================================
             TAB 2: My Orders Tracking
             ================================================================ */
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-paper">Active & Historical Orders</h3>
                <p className="text-xs text-paper-muted">Track deliverables and escrow releases for services ordered through gigs.</p>
              </div>
              <button
                type="button"
                onClick={() => fetchOrders()}
                disabled={ordersLoading}
                className="btn btn-sm btn-secondary"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {ordersLoading ? (
              <div className="card overflow-hidden p-0 border border-line bg-surface">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="p-4 border-b border-line flex items-center gap-4">
                    <div className="h-4 w-32 bg-surface-highlight rounded animate-pulse" />
                    <div className="h-4 w-48 bg-surface-highlight rounded animate-pulse flex-1" />
                    <div className="h-4 w-20 bg-surface-highlight rounded animate-pulse" />
                  </div>
                ))}
              </div>
            ) : ordersError ? (
              <div className="flex items-center gap-4 p-5 rounded-panel bg-danger-tint border border-danger/30">
                <AlertCircle className="w-5 h-5 text-danger dark:text-danger-light shrink-0" />
                <div className="flex-1">
                  <h3 className="font-display text-sm font-bold text-paper">Failed to load orders</h3>
                  <p className="text-xs text-paper-muted mt-0.5">{ordersError}</p>
                </div>
                <button type="button" onClick={() => fetchOrders()} className="btn btn-sm btn-secondary">
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="py-16 flex flex-col items-center justify-center border border-dashed border-line rounded-panel bg-surface text-center">
                <div className="w-12 h-12 rounded-xl bg-surface-elevated border border-line flex items-center justify-center mx-auto mb-3">
                  <ShoppingBag className="w-6 h-6 text-paper-faint" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base font-bold text-paper">No Orders Placed Yet</h3>
                <p className="text-xs text-paper-muted mt-1 max-w-sm">
                  Explore available gigs on the marketplace tab and select a package tier to place your first escrow order.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('marketplace')}
                  className="btn btn-sm btn-primary mt-4"
                >
                  Browse Marketplace
                </button>
              </div>
            ) : (
              <div className="card overflow-hidden p-0 border border-line bg-surface">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse" aria-label="My Orders">
                    <thead>
                      <tr className="border-b border-line bg-surface-elevated text-paper-faint">
                        <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold">Order ID</th>
                        <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold">Service / Gig</th>
                        <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold">Tier</th>
                        <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold">Parties</th>
                        <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold text-right">Amount</th>
                        <th scope="col" className="py-3 px-4 font-mono2 text-[11px] uppercase tracking-wider font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-xs">
                      {orders.map((o) => (
                        <tr key={o.id} className="hover:bg-surface-elevated/50 transition-colors">
                          <td className="py-3.5 px-4 font-mono2 text-paper-muted">
                            #{o.id.slice(0, 8)}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-paper">
                            {o.gig?.title || 'Custom Service Order'}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="badge badge-default uppercase text-[10px]">{o.tierName}</span>
                          </td>
                          <td className="py-3.5 px-4 text-paper-muted font-mono2">
                            <span>Client: {o.client?.name}</span>
                            {o.gig?.freelancer && (
                              <span className="block text-paper-faint">Dev: {o.gig.freelancer.name}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono2 font-bold text-paper tabular-nums">
                            ₹{o.amount.toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {getOrderStatusBadge(o.status)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* View Gig & Order Dialog */}
      <Dialog
        isOpen={isViewModalOpen}
        onClose={() => !actionLoading && setIsViewModalOpen(false)}
        title={selectedGig?.title || 'Service Details'}
        description="Select a tier and place an order. Escrow protection automatically secures funds upon order acceptance."
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setIsViewModalOpen(false)}
              className="btn btn-md btn-ghost"
            >
              Close
            </button>
            {(role === 'CLIENT' || role === 'ADMIN') && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handlePlaceOrder}
                className="btn btn-md btn-primary"
              >
                {actionLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> Ordering...
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4 mr-1.5" /> Order Selected Tier
                  </>
                )}
              </button>
            )}
          </div>
        }
      >
        {selectedGig && (
          <div className="space-y-5 text-sm py-2">
            {actionError && (
              <div className="p-3 bg-danger-tint border border-danger/40 rounded-xl text-xs text-danger dark:text-danger-light flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
            {actionSuccess && (
              <div className="p-3 bg-success-tint border border-success/40 rounded-xl text-xs text-success dark:text-success-light flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{actionSuccess}</span>
              </div>
            )}

            <div className="p-4 rounded-xl bg-surface-elevated border border-line flex items-center justify-between">
              <div>
                <span className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint block">Freelancer</span>
                <span className="text-paper font-bold">{selectedGig.freelancer?.name}</span>
              </div>
              <div className="text-right">
                <span className="text-[11px] font-mono2 uppercase tracking-wider text-paper-faint block">DevScore</span>
                <span className="inline-flex items-center gap-1 font-mono2 font-bold text-brand-dark dark:text-brand-light tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-brand-base text-brand-base" />
                  {selectedGig.freelancer?.devScore.toFixed(0)} / 100
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-mono2 uppercase tracking-wider text-paper-faint mb-1.5">Description</h4>
              <p className="text-paper-muted leading-relaxed text-xs">{selectedGig.description}</p>
            </div>

            {/* Package Tiers Selector */}
            <div>
              <h4 className="text-xs font-mono2 uppercase tracking-wider text-paper-faint mb-2">Service Package Tiers</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {parseTiers(selectedGig.tiers).map((tier, idx) => {
                  const isSelected = selectedTierIndex === idx;
                  return (
                    <div
                      key={tier.name}
                      onClick={() => setSelectedTierIndex(idx)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-brand-tint border-brand-base ring-1 ring-brand-base'
                          : 'bg-surface-elevated border-line hover:border-brand-base/40'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-paper text-xs uppercase tracking-wider">{tier.name}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-brand-base" />}
                      </div>
                      <div className="font-display text-lg font-bold text-brand-dark dark:text-brand-light mb-1 tabular-nums">
                        ₹{tier.price.toFixed(2)}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] font-mono2 text-paper-muted mb-2 tabular-nums">
                        <Clock className="w-3 h-3 text-paper-faint" />
                        <span>{tier.deliveryDays} days delivery</span>
                      </div>
                      <p className="text-xs text-paper-muted line-clamp-2 leading-snug">{tier.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* Create Gig Modal (FREELANCER / ADMIN) with fully editable custom tiers */}
      <Dialog
        isOpen={isCreateModalOpen}
        onClose={() => !actionLoading && setIsCreateModalOpen(false)}
        title="Create New Service Gig"
        description="Define your freelance service offering across Basic, Standard, and Premium tiers with custom pricing and delivery terms."
        footer={
          <>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setIsCreateModalOpen(false)}
              className="btn btn-md btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-gig-form"
              disabled={actionLoading}
              className="btn btn-md btn-primary"
            >
              {actionLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> Publishing...
                </>
              ) : (
                'Publish Gig'
              )}
            </button>
          </>
        }
      >
        <form id="create-gig-form" onSubmit={handleCreateGig} className="space-y-4 py-2 text-xs">
          {actionError && (
            <div className="p-3 bg-danger-tint border border-danger/40 rounded-xl text-xs text-danger dark:text-danger-light flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
          {actionSuccess && (
            <div className="p-3 bg-success-tint border border-success/40 rounded-xl text-xs text-success dark:text-success-light flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{actionSuccess}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-paper mb-1">Gig Title (min 5 chars)</label>
            <input
              type="text"
              required
              value={gigTitle}
              onChange={(e) => setGigTitle(e.target.value)}
              placeholder="e.g. Smart Contract Security Audit & Formal Verification"
              className="w-full bg-surface-elevated border border-line rounded-xl px-3 py-2 text-sm text-paper focus:outline-none focus:border-brand-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-paper mb-1">Category</label>
              <select
                value={gigCategory}
                onChange={(e) => setGigCategory(e.target.value)}
                className="w-full bg-surface-elevated border border-line rounded-xl px-3 py-2 text-xs text-paper focus:outline-none focus:border-brand-base cursor-pointer"
              >
                <option value="WEB_DEV">Web Development</option>
                <option value="SECURITY">Security & Audit</option>
                <option value="SYSTEMS">Systems Architecture</option>
                <option value="DATABASE">Database & Ledger</option>
                <option value="AI_INTEGRATION">AI & Automation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-paper mb-1">Target Persona</label>
              <div className="w-full bg-surface-elevated border border-line rounded-xl px-3 py-2 text-xs text-paper-muted font-mono2">
                {currentPersona.name} ({role})
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-paper mb-1">Description (min 20 characters)</label>
            <textarea
              required
              rows={3}
              value={gigDescription}
              onChange={(e) => setGigDescription(e.target.value)}
              placeholder="Detail what is included, your methodology, and delivery milestones..."
              className="w-full bg-surface-elevated border border-line rounded-xl p-3 text-xs text-paper focus:outline-none focus:border-brand-base resize-none"
            />
          </div>

          {/* Fully Custom Tier Configuration */}
          <div className="space-y-3 pt-2 border-t border-line">
            <span className="font-bold text-paper uppercase text-[10px] tracking-wider block">
              Configurable Package Tiers (Basic / Standard / Premium)
            </span>

            {/* Basic Tier Row */}
            <div className="p-3 bg-surface-elevated border border-line rounded-xl space-y-2">
              <span className="font-bold text-paper text-xs">Tier 1: Starter / Basic</span>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-paper-faint block">Name</label>
                  <input
                    type="text"
                    required
                    value={basicName}
                    onChange={(e) => setBasicName(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-paper-faint block">Price (₹)</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={basicPrice}
                    onChange={(e) => setBasicPrice(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-paper-faint block">Days</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={basicDays}
                    onChange={(e) => setBasicDays(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2 tabular-nums"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Tier description"
                value={basicDesc}
                onChange={(e) => setBasicDesc(e.target.value)}
                className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper-muted"
              />
            </div>

            {/* Standard Tier Row */}
            <div className="p-3 bg-surface-elevated border border-line rounded-xl space-y-2">
              <span className="font-bold text-paper text-xs">Tier 2: Production / Standard</span>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-paper-faint block">Name</label>
                  <input
                    type="text"
                    required
                    value={standardName}
                    onChange={(e) => setStandardName(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-paper-faint block">Price (₹)</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={standardPrice}
                    onChange={(e) => setStandardPrice(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-paper-faint block">Days</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={standardDays}
                    onChange={(e) => setStandardDays(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2 tabular-nums"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Tier description"
                value={standardDesc}
                onChange={(e) => setStandardDesc(e.target.value)}
                className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper-muted"
              />
            </div>

            {/* Premium Tier Row */}
            <div className="p-3 bg-surface-elevated border border-line rounded-xl space-y-2">
              <span className="font-bold text-paper text-xs">Tier 3: Enterprise / Premium</span>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-paper-faint block">Name</label>
                  <input
                    type="text"
                    required
                    value={premiumName}
                    onChange={(e) => setPremiumName(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-paper-faint block">Price (₹)</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={premiumPrice}
                    onChange={(e) => setPremiumPrice(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-paper-faint block">Days</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={premiumDays}
                    onChange={(e) => setPremiumDays(e.target.value)}
                    className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper font-mono2 tabular-nums"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Tier description"
                value={premiumDesc}
                onChange={(e) => setPremiumDesc(e.target.value)}
                className="w-full bg-surface border border-line rounded-lg px-2 py-1 text-xs text-paper-muted"
              />
            </div>
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
