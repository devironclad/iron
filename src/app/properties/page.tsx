"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import NextImage from "next/image";
import { formatPropId } from "@/lib/utils";
import {
  Plus, Search, Grid, List, MapPin, Calendar, ExternalLink,
  ArrowRight, Tag, Loader2, Navigation, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Filter, Layers, Maximize, Hash, CheckCircle2, Building2, UserCheck,
  Coins, DollarSign, TrendingUp, ImageOff, Gavel, Briefcase, ClipboardList,
  Copy, Check, HandCoins, X, Download, Info
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getPreviewPartner } from "@/lib/impersonation";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { getCurrentUserPermissions, hasPermission, Permission } from "@/lib/permissions";
import * as XLSX from "xlsx";
import "./properties.css";

export default function PropertiesPage() {
  const searchParams = useSearchParams();
  const source = searchParams.get('source') as 'ironclad' | 'broker' | 'partners' | 'all-partners' | 'demo' | 'sold_out' | null;
  const router = useRouter();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [userPermissions, setUserPermissions] = useState<Record<string, Permission> | null>(null);
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || "");
  const [totalCount, setTotalCount] = useState(0);
  const [recentCardId, setRecentCardId] = useState<number | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<{ title: string, desc: string } | null>(null);

  // Filters — initialized from URL so they survive navigation
  const [selectedState, setSelectedState] = useState(searchParams.get('state') || "all");
  const [selectedCounty, setSelectedCounty] = useState(searchParams.get('county') || "all");
  const [selectedPropertyType, setSelectedPropertyType] = useState(searchParams.get('propertyType') || "all");
  const [selectedPriority, setSelectedPriority] = useState(searchParams.get('priority') || "all");
  const [selectedOrigin, setSelectedOrigin] = useState(searchParams.get('origin') || "all");
  const [selectedAuctionType, setSelectedAuctionType] = useState(searchParams.get('auctionType') || "all");
  const [selectedAcquisitionDate, setSelectedAcquisitionDate] = useState(searchParams.get('acquisitionDate') || "");
  const [selectedAmenityCategory, setSelectedAmenityCategory] = useState(searchParams.get('amenityCategory') || "all");
  const [selectedAmenityType, setSelectedAmenityType] = useState(searchParams.get('amenityType') || "all");
  const [maxDistance, setMaxDistance] = useState(searchParams.get('maxDistance') || "");
  const [maxTime, setMaxTime] = useState(searchParams.get('maxTime') || "");
  const [selectedInvestor, setSelectedInvestor] = useState(searchParams.get('investor') || "all");
  const [showPartnerInterestOnly, setShowPartnerInterestOnly] = useState(searchParams.get('partnerInterest') === '1');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [counties, setCounties] = useState<any[]>([]);
  const [lookups, setLookups] = useState<{
    propertyTypes: any[],
    priorities: any[],
    origins: any[],
    auctionTypes: any[],
    amenityTypes: any[],
    amenityCategories: any[],
    investors: any[]
  }>({
    propertyTypes: [],
    priorities: [],
    origins: [],
    auctionTypes: [],
    amenityTypes: [],
    amenityCategories: [],
    investors: []
  });

  const [currentPage, setCurrentPage] = useState(Number(searchParams.get('page')) || 1);
  const [openRequestsMap, setOpenRequestsMap] = useState<Record<number, number>>({});
  const [partnerInterestMap, setPartnerInterestMap] = useState<Record<number, number>>({});
  const [partnerInterestDetails, setPartnerInterestDetails] = useState<Record<number, Array<{ id: string; partnerName: string; createdAt: string | null; requestId: number | null }>>>({});
  const [openInterestPopoverId, setOpenInterestPopoverId] = useState<number | null>(null);
  const [salesInfoProp, setSalesInfoProp] = useState<any | null>(null);

  // Refs to prevent effects from firing on first mount
  const filterSyncMounted  = useRef(false);
  const filterChangeMounted = useRef(false);
  const ITEMS_PER_PAGE = 24;

  const uniqueStates = Array.from(new Set(counties.map(c => c.state).filter(Boolean))).sort();

  useEffect(() => {
    const savedMode = localStorage.getItem("propertiesViewMode") as "grid" | "list";
    if (savedMode) setViewMode(savedMode);

    const preview = getPreviewPartner();
    if (preview) {
      setCurrentUserId(preview.id);
    } else {
      supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? null));
    }
    fetchCounties();
    fetchLookups();
    getCurrentUserPermissions().then(setUserPermissions);
  }, []);

  // Sync filters → URL (skip on first mount to preserve URL params from returnTo)
  useEffect(() => {
    if (!filterSyncMounted.current) { filterSyncMounted.current = true; return; }
    const p = new URLSearchParams();
    if (source)                                    p.set('source', source);
    if (searchTerm)                                p.set('q', searchTerm);
    if (selectedState !== 'all')                   p.set('state', selectedState);
    if (selectedCounty !== 'all')                  p.set('county', selectedCounty);
    if (selectedPropertyType !== 'all')            p.set('propertyType', selectedPropertyType);
    if (selectedPriority !== 'all')                p.set('priority', selectedPriority);
    if (selectedOrigin !== 'all')                  p.set('origin', selectedOrigin);
    if (selectedAuctionType !== 'all')             p.set('auctionType', selectedAuctionType);
    if (selectedAcquisitionDate)                   p.set('acquisitionDate', selectedAcquisitionDate);
    if (selectedAmenityCategory !== 'all')         p.set('amenityCategory', selectedAmenityCategory);
    if (selectedAmenityType !== 'all')             p.set('amenityType', selectedAmenityType);
    if (maxDistance)                               p.set('maxDistance', maxDistance);
    if (maxTime)                                   p.set('maxTime', maxTime);
    if (selectedInvestor !== 'all')                p.set('investor', selectedInvestor);
    if (showPartnerInterestOnly)                   p.set('partnerInterest', '1');
    p.set('page', String(currentPage));
    router.replace(`?${p.toString()}`, { scroll: false });
  }, [source, searchTerm, selectedState, selectedCounty, selectedPropertyType, selectedPriority,
      selectedOrigin, selectedAuctionType, selectedAcquisitionDate, selectedAmenityCategory,
      selectedAmenityType, maxDistance, maxTime, selectedInvestor, showPartnerInterestOnly, currentPage]);

  // Toast — reads window.location.search on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (!action) return;
    if (action === 'updated') {
      setToastMsg({ title: "Successfully Updated", desc: "The property record was successfully updated." });
    } else if (action === 'created') {
      setToastMsg({ title: "Successfully Created", desc: "A new property record was successfully registered." });
    }
    const timer = setTimeout(() => {
      setToastMsg(null);
      const clean = new URLSearchParams(window.location.search);
      clean.delete('action');
      clean.delete('highlight');
      const qs = clean.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  // Highlight: if page is already in URL trust it; otherwise locate via DB count
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const h = params.get('highlight');
    if (!h) return;
    if (params.get('page')) {
      setHighlightId(Number(h));
    } else {
      locateHighlight(Number(h));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Once the target record is present in the loaded page, trigger scroll
  useEffect(() => {
    if (!highlightId) return;
    if (properties.some((p: any) => p.id === highlightId)) {
      setRecentCardId(highlightId);
      setHighlightId(null);
    }
  }, [highlightId, properties]);

  // Auto-clear the highlight after 3s
  useEffect(() => {
    if (!recentCardId) return;
    const t = setTimeout(() => setRecentCardId(null), 3000);
    return () => clearTimeout(t);
  }, [recentCardId]);

  // Scroll to card when recentCardId is set. The heavy Property cards (charts,
  // KPIs) shift layout after first paint, so we retry to find the element and
  // then do a corrective second pass once the layout has settled.
  useEffect(() => {
    if (!recentCardId || loading) return;
    let attempts = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const doScroll = () => {
      const el = document.getElementById(`property-${recentCardId}`);
      if (!el) return false;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return true;
    };
    const tryScroll = () => {
      if (doScroll()) {
        // Corrective pass after layout (images/charts) settles
        timers.push(setTimeout(doScroll, 500));
        return;
      }
      if (attempts++ < 20) timers.push(setTimeout(tryScroll, 100));
    };
    timers.push(setTimeout(tryScroll, 150));
    return () => timers.forEach(clearTimeout);
  }, [recentCardId, loading]);

  useEffect(() => {
    if (source === 'partners' && currentUserId === null) return;
    fetchProperties();
  }, [source, currentUserId, selectedCounty, selectedState, selectedPropertyType, selectedPriority, selectedOrigin, selectedAuctionType, selectedAcquisitionDate, selectedAmenityCategory, selectedAmenityType, maxDistance, maxTime, selectedInvestor, showPartnerInterestOnly, currentPage, searchTerm, counties]);

  useEffect(() => {
    if (!filterChangeMounted.current) { filterChangeMounted.current = true; return; }
    setCurrentPage(1);
  }, [source, searchTerm, selectedCounty, selectedState, selectedPropertyType, selectedPriority, selectedOrigin, selectedAuctionType, selectedAcquisitionDate, selectedAmenityCategory, selectedAmenityType, maxDistance, maxTime, showPartnerInterestOnly]);

  // Close the partner-interest popover when clicking anywhere outside it.
  useEffect(() => {
    if (openInterestPopoverId === null) return;
    const handleClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-interest-popover]')) {
        setOpenInterestPopoverId(null);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [openInterestPopoverId]);

  async function fetchCounties() {
    const { data } = await supabase.from("ls_county").select("id, name, state").order("name");
    setCounties(data || []);
  }

  async function fetchLookups() {
    const [propertyTypes, priorities, origins, auctionTypes, amenityTypes, amenityCategories, investors] = await Promise.all([
      supabase.from("ls_property_type").select("id, name").order("name"),
      supabase.from("ls_priority").select("id, name").order("name"),
      supabase.from("ls_origem").select("id, name").order("name"),
      supabase.from("ls_auction_type").select("id, name").order("name"),
      supabase.from("ls_amenity_type").select(`
        id,
        name,
        category_id,
        ls_amenity_category ( name )
      `).order("name"),
      supabase.from("ls_amenity_category").select("id, name").order("name"),
      supabase.from("ls_users_metadata").select("id, full_name").eq("user_type", "partner").order("full_name"),
    ]);

    setLookups({
      propertyTypes: propertyTypes.data || [],
      priorities: priorities.data || [],
      origins: origins.data || [],
      auctionTypes: auctionTypes.data || [],
      amenityTypes: amenityTypes.data || [],
      amenityCategories: amenityCategories.data || [],
      investors: investors.data || []
    });
  }

  // Find which paginated page contains the target property (sort: id desc)
  // and navigate there so the card is rendered.
  async function locateHighlight(targetId: number) {
    if (!targetId || isNaN(targetId)) return;
    const { count } = await supabase
      .from("ls_assets")
      .select("id", { count: "exact", head: true })
      .eq("record_type", "PROPERTY")
      .gt("id", targetId);
    setCurrentPage(Math.floor((count || 0) / ITEMS_PER_PAGE) + 1);
    setHighlightId(targetId);
  }

  async function fetchProperties() {
    // Wait for counties to load before filtering by state
    if (selectedState !== 'all' && counties.length === 0) return;
    setLoading(true);
    try {
      const extraJoins: string[] = [];
      if (selectedAmenityType !== 'all') extraJoins.push('ls_asset_amenities!inner(*)');
      if (source === 'ironclad' && showPartnerInterestOnly) extraJoins.push('ls_asset_partner_interest!inner(id)');

      let query = supabase
        .from("ls_assets")
        .select(`
          *,
          ls_county(name, state),
          ls_status(name),
          ls_priority(name, color),
          ls_property_type(name),
          ls_origem(name),
          ls_auction_type(name),
          ls_wetlands!wetlands_id(name),
          ls_road_access!road_access_id(name),
          owner_partner:ls_users_metadata!owner_partner_id(full_name)
          ${extraJoins.length ? ', ' + extraJoins.join(', ') : ''}
        `, { count: "exact" })
        .eq("record_type", "PROPERTY");

      if (source === 'sold_out') {
        query = query.eq('sale_type', 'sold_out');
      } else {
        query = query.or('sale_type.is.null,sale_type.neq.sold_out');

        if (source === 'ironclad' || source === 'demo') {
          query = query.or('owner_type.is.null,owner_type.neq.partner');
        } else if (source === 'broker') {
          query = query.eq('owner_type', 'partner');
        } else if (source === 'partners') {
          query = query.eq('owner_type', 'partner').eq('owner_partner_id', currentUserId!);
        }
      }

      if (selectedCounty && selectedCounty !== "all") {
        query = query.eq("county_id", selectedCounty);
      }

      if (selectedPropertyType && selectedPropertyType !== "all") {
        query = query.eq("property_type_id", selectedPropertyType);
      }

      if (selectedPriority && selectedPriority !== "all") {
        query = query.eq("priority_id", selectedPriority);
      }

      if (selectedState && selectedState !== "all") {
        const countyIdsForState = counties
          .filter(c => c.state === selectedState)
          .map(c => c.id);
        if (countyIdsForState.length === 0) {
          // No counties found for this state — return nothing
          setProperties([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
        query = query.in("county_id", countyIdsForState);
      }

      if (selectedAmenityType && selectedAmenityType !== "all") {
        query = query.eq("ls_asset_amenities.amenity_type_id", selectedAmenityType);
        if (maxDistance) query = query.lte("ls_asset_amenities.distance_miles", parseFloat(maxDistance));
        if (maxTime) query = query.lte("ls_asset_amenities.time_minutes", parseInt(maxTime));
      } else if (selectedAmenityCategory && selectedAmenityCategory !== "all") {
        // If category selected but no specific type, filter by all types in that category
        const typesInCategory = lookups.amenityTypes
          .filter(t => t.category_id === selectedAmenityCategory)
          .map(t => t.id);
        
        if (typesInCategory.length > 0) {
          query = query.in("ls_asset_amenities.amenity_type_id", typesInCategory);
          if (maxDistance) query = query.lte("ls_asset_amenities.distance_miles", parseFloat(maxDistance));
          if (maxTime) query = query.lte("ls_asset_amenities.time_minutes", parseInt(maxTime));
        }
      }

      if (source === 'ironclad' && showPartnerInterestOnly) {
        // Only ACTIVE (unresolved) interest counts — once the linked
        // request closes, the DB trigger resolves it and it should drop
        // out of this filter automatically.
        query = query.is("ls_asset_partner_interest.resolved_at", null);
      }

      if (selectedOrigin && selectedOrigin !== "all") {
        query = query.eq("origem_id", selectedOrigin);
      }

      if (selectedAuctionType && selectedAuctionType !== "all") {
        query = query.eq("auction_type_id", selectedAuctionType);
      }

      if (selectedAcquisitionDate) {
        query = query.gte("acquisition_date", selectedAcquisitionDate);
      }

      if (selectedInvestor && selectedInvestor !== "all") {
        query = query.eq("owner_partner_id", selectedInvestor);
      }

      if (searchTerm) {
        // Handle PRP-XXXX format in search
        const prpMatch = searchTerm.match(/PRP-(\d+)/i);
        if (prpMatch) {
          const numericId = parseInt(prpMatch[1]);
          query = query.eq("ref_id", numericId);
        } else {
          // If it's a number, it could be ref_id or part of address/parcel
          const isOnlyNumber = /^\d+$/.test(searchTerm);
          if (isOnlyNumber) {
            query = query.or(`ref_id.eq.${searchTerm},parcel_number.ilike.%${searchTerm}%,address.ilike.%${searchTerm}%,case_number.ilike.%${searchTerm}%`);
          } else {
            const s = `%${searchTerm}%`;
            query = query.or(`parcel_number.ilike."${s}",address.ilike."${s}",case_number.ilike."${s}"`);
          }
        }
      }

      const from = (currentPage - 1) * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;

      const { data, error, count } = await query
        .order("ref_id", { ascending: false })
        .range(from, to);

      if (error) {
        if (error.message?.includes("range not satisfiable") || (error as any).code === "PGRST103") {
          setCurrentPage(1);
          return;
        }
        throw error;
      }
      setProperties(data || []);
      setTotalCount(count || 0);
      fetchOpenRequests((data || []).map((p: any) => p.id));
      if (source === 'ironclad') fetchPartnerInterestCounts((data || []).map((p: any) => p.id));
    } catch (err) {
      console.error("Error fetching properties:", err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchOpenRequests(ids: number[]) {
    if (ids.length === 0) return;
    const { data } = await supabase
      .from('ls_requests')
      .select('asset_id, status:ls_request_status!status_id(is_closed)')
      .in('asset_id', ids);
    if (!data) return;
    const map: Record<number, number> = {};
    for (const req of data) {
      if (!(req.status as any)?.is_closed) {
        map[req.asset_id] = (map[req.asset_id] || 0) + 1;
      }
    }
    setOpenRequestsMap(map);
  }

  async function fetchPartnerInterestCounts(ids: number[]) {
    if (ids.length === 0) { setPartnerInterestMap({}); setPartnerInterestDetails({}); return; }
    // Only active (unresolved) interest — once the linked request is closed,
    // the DB trigger stamps resolved_at and it drops out of this view
    // automatically (see rls_patch_6_auto_resolve_partner_interest.sql).
    const { data } = await supabase
      .from('ls_asset_partner_interest')
      .select('id, asset_id, request_id, created_at, partner:ls_users_metadata!partner_id(full_name)')
      .in('asset_id', ids)
      .is('resolved_at', null)
      .order('created_at', { ascending: false });
    if (!data) return;
    const map: Record<number, number> = {};
    const details: Record<number, Array<{ id: string; partnerName: string; createdAt: string | null; requestId: number | null }>> = {};
    for (const row of data as any[]) {
      map[row.asset_id] = (map[row.asset_id] || 0) + 1;
      (details[row.asset_id] ||= []).push({
        id: row.id,
        partnerName: row.partner?.full_name || 'Unknown Partner',
        createdAt: row.created_at,
        requestId: row.request_id,
      });
    }
    setPartnerInterestMap(map);
    setPartnerInterestDetails(details);
  }

  const handleViewModeChange = (mode: "grid" | "list") => {
    setViewMode(mode);
    localStorage.setItem("propertiesViewMode", mode);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'N/A';
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
  };

  const formatCurrency = (val: number | null) => {
    if (val === null) return '$ --';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
  };

  const truncateText = (text: string | null, limit: number) => {
    if (!text) return '';
    return text.length > limit ? text.substring(0, limit) + '...' : text;
  };

  const [copiedId, setCopiedId] = useState<number | null>(null);
  const canCopyProperty = hasPermission(userPermissions, 'action:copy_property');
  const canViewSalesInfo = hasPermission(userPermissions, 'action:sales_info');

  const copyProperty = (prop: any) => {
    const fmt = (v: number | null | undefined) =>
      v != null
        ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v)
        : 'N/A';
    const state = prop.ls_county?.state || '';
    const county = prop.ls_county?.name || '';
    const coords = prop.coordinates || '';
    const mapsUrl = coords
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords)}`
      : '';

    const lines = [
      `${state} - ${county}`,
      `📍 Address: ${prop.address || 'N/A'}`,
      `🏷️ Parcel: ${prop.parcel_number || 'N/A'}`,
      `🏞️ Property Type: ${prop.ls_property_type?.name || 'N/A'}`,
      `📐 Size: ${prop.size != null ? `${prop.size} acres` : 'N/A'}`,
      `📍 Coordinates: ${coords || 'N/A'}`,
      `💵 Open Bid: ${fmt(prop.open_bid)}`,
      ``,
      `📈 Appraisal:`,
      `* Appraisal Min: ${fmt(prop.appraisal_min)}`,
      `* Appraisal Avg: ${fmt(prop.appraisal_avg)}`,
      `* Appraisal Max: ${fmt(prop.appraisal_max)}`,
      ``,
    ];
    if (prop.link_regrid) lines.push(`🔗 Link Regrid: ${prop.link_regrid}`);
    if (mapsUrl) lines.push(`🗺️ Link Google Maps: ${mapsUrl}`);

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopiedId(prop.id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const canExportProperties = hasPermission(userPermissions, 'action:export_properties');

  const handleExportExcel = async () => {
    try {
      setLoading(true);
      const extraJoins: string[] = [];
      if (selectedAmenityType !== 'all') extraJoins.push('ls_asset_amenities!inner(*)');
      if (source === 'ironclad' && showPartnerInterestOnly) extraJoins.push('ls_asset_partner_interest!inner(id)');

      let query = supabase
        .from("ls_assets")
        .select(`
          *,
          ls_county(name, state),
          owner_partner:ls_users_metadata!owner_partner_id(full_name)
          ${extraJoins.length ? ', ' + extraJoins.join(', ') : ''}
        `)
        .eq("record_type", "PROPERTY");

      if (source === 'sold_out') {
        query = query.eq('sale_type', 'sold_out');
      } else {
        query = query.or('sale_type.is.null,sale_type.neq.sold_out');

        if (source === 'ironclad' || source === 'demo') {
          query = query.or('owner_type.is.null,owner_type.neq.partner');
        } else if (source === 'broker') {
          query = query.eq('owner_type', 'partner');
        } else if (source === 'partners') {
          query = query.eq('owner_type', 'partner').eq('owner_partner_id', currentUserId!);
        }
      }

      if (selectedCounty && selectedCounty !== "all") {
        query = query.eq("county_id", selectedCounty);
      }

      if (selectedPropertyType && selectedPropertyType !== "all") {
        query = query.eq("property_type_id", selectedPropertyType);
      }

      if (selectedPriority && selectedPriority !== "all") {
        query = query.eq("priority_id", selectedPriority);
      }

      if (selectedState && selectedState !== "all") {
        const countyIdsForState = counties
          .filter(c => c.state === selectedState)
          .map(c => c.id);
        if (countyIdsForState.length === 0) {
          setToastMsg({ title: "Export Complete", desc: "No properties match the current filters." });
          setLoading(false);
          return;
        }
        query = query.in("county_id", countyIdsForState);
      }

      if (selectedAmenityType && selectedAmenityType !== "all") {
        query = query.eq("ls_asset_amenities.amenity_type_id", selectedAmenityType);
        if (maxDistance) query = query.lte("ls_asset_amenities.distance_miles", parseFloat(maxDistance));
        if (maxTime) query = query.lte("ls_asset_amenities.time_minutes", parseInt(maxTime));
      } else if (selectedAmenityCategory && selectedAmenityCategory !== "all") {
        const typesInCategory = lookups.amenityTypes
          .filter(t => t.category_id === selectedAmenityCategory)
          .map(t => t.id);

        if (typesInCategory.length > 0) {
          query = query.in("ls_asset_amenities.amenity_type_id", typesInCategory);
          if (maxDistance) query = query.lte("ls_asset_amenities.distance_miles", parseFloat(maxDistance));
          if (maxTime) query = query.lte("ls_asset_amenities.time_minutes", parseInt(maxTime));
        }
      }

      if (source === 'ironclad' && showPartnerInterestOnly) {
        query = query.is("ls_asset_partner_interest.resolved_at", null);
      }

      if (selectedOrigin && selectedOrigin !== "all") {
        query = query.eq("origem_id", selectedOrigin);
      }

      if (selectedAuctionType && selectedAuctionType !== "all") {
        query = query.eq("auction_type_id", selectedAuctionType);
      }

      if (selectedAcquisitionDate) {
        query = query.gte("acquisition_date", selectedAcquisitionDate);
      }

      if (selectedInvestor && selectedInvestor !== "all") {
        query = query.eq("owner_partner_id", selectedInvestor);
      }

      if (searchTerm) {
        const prpMatch = searchTerm.match(/PRP-(\d+)/i);
        if (prpMatch) {
          query = query.eq("ref_id", parseInt(prpMatch[1]));
        } else {
          const isOnlyNumber = /^\d+$/.test(searchTerm);
          if (isOnlyNumber) {
            query = query.or(`ref_id.eq.${searchTerm},parcel_number.ilike.%${searchTerm}%,address.ilike.%${searchTerm}%,case_number.ilike.%${searchTerm}%`);
          } else {
            const s = `%${searchTerm}%`;
            query = query.or(`parcel_number.ilike."${s}",address.ilike."${s}",case_number.ilike."${s}"`);
          }
        }
      }

      const { data, error } = await query.order("ref_id", { ascending: false });

      if (error) throw error;

      const excelData = (data || []).map((item: any) => ({
        "Acquisition Date": (item.acquisition_date || item.auction_date) ? formatDate(item.acquisition_date || item.auction_date) : "",
        "ID": formatPropId(item.ref_id, item.id),
        "County": item.ls_county?.name || "",
        "Parcel No": item.parcel_number || "",
        "Regrid Link": item.link_regrid || "",
        "Size": item.size || 0,
        "Coordinates": item.coordinates || "",
        "Address": item.address || "",
        "Legal Description": item.legal_description || "",
        "Owner": item.owner_type === 'partner' ? (item.owner_partner?.full_name || "") : "Ironclad",
        "Paid Bid": item.paid_bid || 0,
        "Paid Bid Investor ($)": item.paid_bid_inv || 0,
        "Sale Price": item.sale_price || 0,
        "Appraisal Min ($)": item.appraisal_min || 0,
        "Appraisal Average ($)": item.appraisal_avg || 0,
        "Appraisal Max ($)": item.appraisal_max || 0,
        "Annual Tax ($)": item.annual_tax || 0,
        "Total Investment ($)": (isPartnerView ? item.investment_total_inv : item.investment_total) || 0,
        "Tax Deed Link": item.tax_deed || "",
        "Warranty Deed Link": item.warranty_deed || "",
        "Survey Link": item.survey || "",
        "Site Plan Link": item.site_plan || ""
      }));

      const worksheet = XLSX.utils.json_to_sheet(excelData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Properties");

      const wscols = [
        {wch: 16}, {wch: 12},
        {wch: 15}, {wch: 20}, {wch: 40}, {wch: 10}, {wch: 25}, {wch: 30},
        {wch: 40}, {wch: 20}, {wch: 15}, {wch: 18}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 18},
        {wch: 40}, {wch: 40}, {wch: 40}, {wch: 40}
      ];
      worksheet['!cols'] = wscols;

      XLSX.writeFile(workbook, `properties_export_${new Date().toISOString().split('T')[0]}.xlsx`);

      setToastMsg({ title: "Export Complete", desc: "Your property data has been exported to Excel." });
    } catch (err: any) {
      console.error("Export Error:", err);
      alert("Error exporting to Excel: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);


  // 'demo' shows the same investor-facing values as Marketing, restricted to Ironclad-owned assets
  const isPartnerView = source === 'partners' || source === 'all-partners' || source === 'demo';

  const pageTitle = source === 'ironclad'
    ? 'Ironclad Properties'
    : source === 'broker'
    ? 'Investor Properties'
    : source === 'partners'
    ? 'Partners Properties'
    : source === 'all-partners'
    ? 'Marketing Properties'
    : source === 'demo'
    ? 'Demo Properties'
    : source === 'sold_out'
    ? 'Sold Out Properties'
    : 'My Properties';

  const pageSubtitle = source === 'broker'
    ? 'Properties managed by partner Investors.'
    : source === 'partners'
    ? 'Properties managed in partnership.'
    : source === 'all-partners'
    ? 'All properties managed across all partners.'
    : source === 'demo'
    ? 'Properties owned by Ironclad Tech.'
    : source === 'sold_out'
    ? 'Properties marked as Sold Out, across all owners.'
    : 'Properties owned and managed by Ironclad Tech';

  const guardResources = source
    ? [`page:properties:${source}`]
    : ["page:properties:ironclad", "page:properties:broker", "page:properties:partners", "page:properties:all-partners"];

  return (
    <PermissionGuard anyOf={guardResources}>
      <div className="properties-container">
      {/* Header */}
      <div className="page-header">
        <div className="page-header-text">
          <h1 className="page-title">{pageTitle}<span className="dot">.</span></h1>
          <p className="page-subtitle">{pageSubtitle}</p>
        </div>
        {canExportProperties && (
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button onClick={handleExportExcel} className="btn-secondary" disabled={loading}>
              <Download className="w-5 h-5" />
              Export
            </button>
          </div>
        )}
      </div>

      {/* Search and Filter Bar */}
      <div className="search-filter-bar">
        <div className="search-wrapper">
          <Search className="search-icon" />
          <input 
            type="text" 
            placeholder="Search by ID (PRP-0001), Parcel No, Case, Address..."
            className="search-input" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="bar-actions">
          <div className="totalizer">
            <strong>{totalCount}</strong> assets
          </div>
          
          <div className="view-toggle">
            <button 
              className={`view-btn ${viewMode === "grid" ? "active" : ""}`}
              onClick={() => handleViewModeChange("grid")}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button 
              className={`view-btn ${viewMode === "list" ? "active" : ""}`}
              onClick={() => handleViewModeChange("list")}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          <button 
            className={`filter-toggle-btn ${showAdvanced ? 'active' : ''}`}
            onClick={() => setShowAdvanced(!showAdvanced)}
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
          </button>
        </div>

        {/* Advanced Filters Panel */}
        <div className={`prop-advanced-filters-panel ${showAdvanced ? 'show' : ''}`}>
          <div className="prop-filters-container">
            
            {/* ZONE 1: STANDARD FILTERS */}
            <div style={{ width: '100%', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>Standard Filters</span>
              <div style={{ flex: 1, height: '1px', backgroundColor: '#e2e8f0' }}></div>
            </div>

            <div className="prop-filter-item">
              <label>State</label>
              <select
                className="prop-filter-select"
                value={selectedState}
                onChange={(e) => {
                  setSelectedState(e.target.value);
                  setSelectedCounty("all");
                }}
              >
                <option value="all">All States</option>
                {uniqueStates.map(s => <option key={s as string} value={s as string}>{s as string}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>County</label>
              <select
                className="prop-filter-select"
                value={selectedCounty}
                onChange={(e) => setSelectedCounty(e.target.value)}
              >
                <option value="all">All Counties</option>
                {counties
                  .filter(c => selectedState === "all" || c.state === selectedState)
                  .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>Property Type</label>
              <select
                className="prop-filter-select"
                value={selectedPropertyType}
                onChange={(e) => setSelectedPropertyType(e.target.value)}
              >
                <option value="all">All Prop. Types</option>
                {lookups.propertyTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>Priority</label>
              <select
                className="prop-filter-select"
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value)}
              >
                <option value="all">All Priorities</option>
                {lookups.priorities.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>Origin</label>
              <select
                className="prop-filter-select"
                value={selectedOrigin}
                onChange={(e) => setSelectedOrigin(e.target.value)}
              >
                <option value="all">All Origins</option>
                {lookups.origins.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>Auction Type</label>
              <select
                className="prop-filter-select"
                value={selectedAuctionType}
                onChange={(e) => setSelectedAuctionType(e.target.value)}
              >
                <option value="all">All Types</option>
                {lookups.auctionTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>Acquisition Date (From)</label>
              <input 
                type="date"
                className="prop-filter-select"
                value={selectedAcquisitionDate}
                onChange={(e) => setSelectedAcquisitionDate(e.target.value)}
              />
            </div>

            {source !== 'demo' && (
              <div className="prop-filter-item">
                <label>Investor</label>
                <select
                  className="prop-filter-select"
                  value={selectedInvestor}
                  onChange={(e) => setSelectedInvestor(e.target.value)}
                >
                  <option value="all">All Investors</option>
                  {lookups.investors.map(i => <option key={i.id} value={i.id}>{i.full_name}</option>)}
                </select>
              </div>
            )}

            {source === 'ironclad' && (
              <div className="prop-filter-item">
                <label>Has Purchase Interest</label>
                <button
                  type="button"
                  onClick={() => setShowPartnerInterestOnly(v => !v)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                    height: '42px', padding: '0 0.75rem', borderRadius: '0.5rem',
                    border: `2px solid ${showPartnerInterestOnly ? '#0f172a' : '#e2e8f0'}`,
                    backgroundColor: showPartnerInterestOnly ? '#0f172a' : 'white',
                    color: showPartnerInterestOnly ? 'white' : '#64748b',
                    fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  <span style={{
                    width: '30px', height: '16px', borderRadius: '999px',
                    backgroundColor: showPartnerInterestOnly ? '#22c55e' : '#cbd5e1',
                    position: 'relative', transition: 'background 0.15s', flexShrink: 0,
                  }}>
                    <span style={{
                      position: 'absolute', top: '2px', left: '2px', width: '12px', height: '12px',
                      borderRadius: '50%', backgroundColor: 'white',
                      transform: showPartnerInterestOnly ? 'translateX(14px)' : 'translateX(0)',
                      transition: 'transform 0.15s',
                    }} />
                  </span>
                  {showPartnerInterestOnly ? 'Yes' : 'All'}
                </button>
              </div>
            )}

            <div className="prop-filter-item prop-actions-item"></div>

            {/* ZONE 2: AMENITY FILTERS */}
            <div style={{ width: '100%', margin: '0.75rem 0 0.5rem 0', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>Proximity Analysis</span>
              <div style={{ flex: 1, height: '1px', backgroundColor: 'rgba(16, 185, 129, 0.2)' }}></div>
            </div>

            <div className="prop-filter-item">
              <label>Amenity Category</label>
              <select
                className="prop-filter-select"
                value={selectedAmenityCategory}
                onChange={(e) => {
                  setSelectedAmenityCategory(e.target.value);
                  setSelectedAmenityType("all");
                }}
                style={{ borderColor: selectedAmenityCategory !== "all" ? "#10b981" : "#e2e8f0" }}
              >
                <option value="all">Select Category...</option>
                {lookups.amenityCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>Specific Amenity</label>
              <select
                className="prop-filter-select"
                value={selectedAmenityType}
                onChange={(e) => setSelectedAmenityType(e.target.value)}
                disabled={selectedAmenityCategory === "all"}
                style={{ 
                  borderColor: selectedAmenityType !== "all" ? "#10b981" : "#e2e8f0",
                  opacity: selectedAmenityCategory === "all" ? 0.6 : 1 
                }}
              >
                <option value="all">Any In Category</option>
                {lookups.amenityTypes
                  .filter(t => t.category_id === selectedAmenityCategory)
                  .map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>

            <div className="prop-filter-item">
              <label>Max Distance (mi)</label>
              <input 
                type="number"
                step="0.1"
                placeholder="Ex: 5.0"
                className="prop-filter-select"
                value={maxDistance}
                onChange={(e) => setMaxDistance(e.target.value)}
                style={{ borderColor: maxDistance ? "#10b981" : "#e2e8f0" }}
              />
            </div>

            <div className="prop-filter-item">
              <label>Max Time (min)</label>
              <input 
                type="number"
                placeholder="Ex: 10"
                className="prop-filter-select"
                value={maxTime}
                onChange={(e) => setMaxTime(e.target.value)}
                style={{ borderColor: maxTime ? "#10b981" : "#e2e8f0" }}
              />
            </div>
            
            <div className="prop-filter-item prop-actions-item">
              <button className="prop-clear-filters-link" onClick={() => {
                setSelectedState("all");
                setSelectedCounty("all");
                setSelectedPropertyType("all");
                setSelectedPriority("all");
                setSelectedOrigin("all");
                setSelectedAuctionType("all");
                setSelectedAcquisitionDate("");
                setSelectedAmenityCategory("all");
                setSelectedAmenityType("all");
                setMaxDistance("");
                setMaxTime("");
                setSelectedInvestor("all");
                setShowPartnerInterestOnly(false);
                setSearchTerm("");
              }}>
                Clear All
              </button>
            </div>
          </div>
        </div>
      </div>

      {salesInfoProp && (() => {
        const p = salesInfoProp;
        const dash = '—';
        const labelStyle = { fontSize: '0.62rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' as const, letterSpacing: '0.06em', marginBottom: '0.2rem' };
        const valueStyle = { fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', wordBreak: 'break-word' as const };
        const field = (label: string, value: string, icon?: React.ReactNode) => (
          <div style={{ minWidth: 0 }}>
            <div style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>{icon}{label}</div>
            <div style={valueStyle}>{value}</div>
          </div>
        );
        const mapsUrl = p.coordinates ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.coordinates)}` : '';
        const icon = { width: '11px', height: '11px' };
        return (
          <div
            onClick={() => setSalesInfoProp(null)}
            style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{ width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto', backgroundColor: 'white', borderRadius: '0.9rem', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)' }}
            >
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '1rem 1.25rem', backgroundColor: '#273548', borderRadius: '0.9rem 0.9rem 0 0', color: 'white' }}>
                <div>
                  <div style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#94a3b8' }}>Sales Info</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '0.1rem' }}>{formatPropId(p.ref_id, p.id)}</div>
                  <div style={{ fontSize: '0.8rem', color: '#cbd5e1', marginTop: '0.1rem' }}>
                    {p.ls_county?.name || 'Unknown County'}{p.ls_county?.state ? `, ${p.ls_county.state}` : ''}
                  </div>
                </div>
                <button onClick={() => setSalesInfoProp(null)} aria-label="Close" style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '6px', padding: '4px', cursor: 'pointer', color: 'white', display: 'flex' }}>
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div style={{ padding: '1.1rem 1.25rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Sale price */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.85rem 1rem', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '0.65rem' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '9px', backgroundColor: '#d1fae5', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <DollarSign className="w-5 h-5" style={{ color: '#059669' }} />
                  </div>
                  <div>
                    <div style={{ ...labelStyle, color: '#047857', marginBottom: 0 }}>Sale Price</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#064e3b', lineHeight: 1.2 }}>
                      {p.sale_price != null ? formatCurrency(p.sale_price) : dash}
                    </div>
                  </div>
                </div>

                {/* Location */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', paddingBottom: '1rem', borderBottom: '1px solid #f1f5f9' }}>
                  {field('Address', p.address || dash, <MapPin style={icon} />)}
                  {field('Parcel Number', p.parcel_number || dash, <Hash style={icon} />)}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem 1rem' }}>
                    {field('State', p.ls_county?.state || dash)}
                    {field('County', p.ls_county?.name || dash)}
                  </div>
                  <div>
                    {field('Coordinates', p.coordinates || dash, <Navigation style={icon} />)}
                    {mapsUrl && (
                      <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.3rem', fontSize: '0.72rem', fontWeight: 600, color: '#10b981', textDecoration: 'none' }}>
                        Open in Google Maps <ExternalLink style={icon} />
                      </a>
                    )}
                  </div>
                </div>

                {/* Land */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem 1rem' }}>
                  {field('Size', p.size ? `${p.size} AC` : dash, <Maximize style={icon} />)}
                  {field('Zoning', p.zoning || dash, <Layers style={icon} />)}
                  {field('Wetland', p.ls_wetlands?.name || dash)}
                  {field('Road Access', p.ls_road_access?.name || dash)}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Main Content */}
      {loading ? (
        <div className="empty-state">
          <Loader2 className="w-8 h-8 animate-spin" style={{ margin: '0 auto 1rem', color: '#10b981' }} />
          <span>Loading portfolio data...</span>
        </div>
      ) : totalCount === 0 ? (
        <div className="empty-state">
          <span>No properties found matching your criteria.</span>
          <span style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>Convert auctions to properties using the Buy option.</span>
        </div>
      ) : viewMode === "grid" ? (
        <div className="properties-grid">
          {properties.map((prop) => {
            const isHighlighted = recentCardId === prop.id;
            return (
              <div
                key={prop.id}
                id={`property-${prop.id}`}
                className="property-card"
                style={isHighlighted ? {
                  boxShadow: '0 0 25px 8px rgba(59, 130, 246, 0.4), 0 0 0 2px #3b82f6',
                  transform: 'translateY(-4px)',
                  transition: 'all 0.4s ease-out',
                  position: 'relative',
                  zIndex: 10
                } : { transition: 'all 0.3s ease-in-out' }}
              >
              {/* ── LAYOUT: foto lateral + conteúdo ── */}
              <div className="prop-card-layout" style={{ display: 'flex', gap: '1.25rem', margin: '-1.25rem', padding: '0' }}>

                {/* Foto lateral */}
                <div className="prop-card-photo" style={{ width: '160px', flexShrink: 0, overflow: 'hidden', borderRadius: '0.75rem 0 0 0.75rem', backgroundColor: '#f1f5f9', alignSelf: 'stretch', position: 'relative', minHeight: '180px' }}>
                  {prop.photo_url ? (
                    <NextImage
                      src={prop.photo_url}
                      alt="Property photo"
                      fill
                      quality={90}
                      style={{ objectFit: 'cover' }}
                      sizes="320px"
                    />
                  ) : (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#94a3b8' }}>
                      <ImageOff className="w-8 h-8" />
                      <span style={{ fontSize: '0.65rem', fontWeight: 600, textAlign: 'center', padding: '0 0.5rem' }}>No photo</span>
                    </div>
                  )}
                </div>

                {/* Conteúdo do card */}
                <div className="prop-card-content" style={{ flex: 1, padding: '1.25rem 1.25rem 1.25rem 0' }}>

              {/* ── HEADER ── */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{
                    fontSize: '0.78rem', fontWeight: 800, color: '#0f172a',
                    backgroundColor: '#f1f5f9', border: '1px solid #e2e8f0',
                    padding: '0.2rem 0.55rem', borderRadius: '6px', letterSpacing: '0.04em'
                  }}>
                    {formatPropId(prop.ref_id, prop.id)}
                  </span>
                  {canCopyProperty && (
                  <button
                    onClick={e => { e.stopPropagation(); copyProperty(prop); }}
                    title="Copy property info"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                      background: 'var(--bg-base)', border: '1px solid var(--border-subtle)',
                      borderRadius: '5px', padding: '2px 7px', cursor: 'pointer',
                      fontSize: '0.68rem', fontWeight: 600,
                      color: copiedId === prop.id ? '#10b981' : 'var(--text-muted)',
                      transition: 'color 0.15s',
                    }}
                  >
                    {copiedId === prop.id
                      ? <><Check style={{ width: '11px', height: '11px' }} /> Copied!</>
                      : <><Copy style={{ width: '11px', height: '11px' }} /> Copy</>
                    }
                  </button>
                  )}
                  {canViewSalesInfo && (
                  <button
                    onClick={e => { e.stopPropagation(); setSalesInfoProp(prop); }}
                    title="Quick sales info"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                      background: 'var(--bg-base)', border: '1px solid var(--border-subtle)',
                      borderRadius: '5px', padding: '2px 7px', cursor: 'pointer',
                      fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)',
                    }}
                  >
                    <Info style={{ width: '11px', height: '11px' }} /> Sales Info
                  </button>
                  )}
                  {prop.ls_origem?.name && (
                    <>
                      <span style={{ color: '#cbd5e1' }}>•</span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>{prop.ls_origem.name}</span>
                    </>
                  )}
                  {prop.ls_property_type?.name && (
                    <>
                      <span style={{ color: '#cbd5e1' }}>•</span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#94a3b8' }}>{prop.ls_property_type.name}</span>
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {openRequestsMap[prop.id] > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#273548', color: '#ffffff', border: '1px solid #273548', padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      <ClipboardList className="w-3 h-3" />
                      {openRequestsMap[prop.id]} {openRequestsMap[prop.id] === 1 ? 'Request' : 'Requests'}
                    </span>
                  )}
                  {source === 'ironclad' && partnerInterestMap[prop.id] > 0 && (
                    <div data-interest-popover style={{ position: 'relative', display: 'inline-block' }}>
                      <button
                        onClick={() => setOpenInterestPopoverId(id => id === prop.id ? null : prop.id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' }}
                      >
                        <HandCoins className="w-3 h-3" />
                        {partnerInterestMap[prop.id]} {partnerInterestMap[prop.id] === 1 ? 'Partner Interest' : 'Partner Interests'}
                      </button>
                      {openInterestPopoverId === prop.id && (
                        <div style={{
                          position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 50,
                          width: '260px', backgroundColor: 'white', border: '1px solid #e2e8f0',
                          borderRadius: '0.75rem', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.15)',
                          padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.25rem',
                        }}>
                          {(partnerInterestDetails[prop.id] || []).map((entry, i) => (
                            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', padding: '0.5rem 0.6rem', borderRadius: '0.5rem', backgroundColor: '#f8fafc' }}>
                              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a' }}>{entry.partnerName}</span>
                              <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>{formatDate(entry.createdAt)}</span>
                              {entry.requestId != null && (
                                <Link
                                  href={`/requests/${entry.requestId}`}
                                  style={{ fontSize: '0.7rem', fontWeight: 600, color: '#10b981', textDecoration: 'none', marginTop: '0.15rem' }}
                                >
                                  View Request →
                                </Link>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {prop.owner_type === 'partner' ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      <UserCheck className="w-3 h-3" />
                      {prop.owner_partner?.full_name || 'Partner'}
                    </span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      <Building2 className="w-3 h-3" />
                      IronClad
                    </span>
                  )}
                </div>
              </div>

              {/* ── MAIN BODY: 3 colunas ── */}
              <div className="prop-card-body" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1.4fr', gap: '1.75rem', alignItems: 'stretch' }}>

                {/* COLUNA 1 — Detalhes da propriedade */}
                <div>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#273548', lineHeight: 1.2 }}>
                      {prop.owner_type === 'partner'
                        ? (prop.owner_partner?.full_name || 'Partner')
                        : 'IronClad'}
                    </div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 400, color: '#475569', marginTop: '0.1rem' }}>
                      {prop.ls_county?.name || 'Unknown County'}{prop.ls_county?.state && `, ${prop.ls_county.state}`}
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem 1rem' }}>
                    <div className="detail-item">
                      <MapPin className="w-3.5 h-3.5 detail-icon flex-shrink-0" />
                      <span style={{ fontSize: '0.78rem' }} title={prop.address || '--'}>{truncateText(prop.address || '--', 28)}</span>
                    </div>
                    <div className="detail-item">
                      <Hash className="w-3.5 h-3.5 detail-icon flex-shrink-0" />
                      <span style={{ fontSize: '0.78rem' }} title={prop.parcel_number || '--'}>{truncateText(prop.parcel_number || '--', 28)}</span>
                    </div>
                    <div className="detail-item">
                      <Calendar className="w-3.5 h-3.5 detail-icon flex-shrink-0" />
                      <span style={{ fontSize: '0.78rem' }}>{formatDate(prop.acquisition_date || prop.auction_date)}</span>
                    </div>
                    <div className="detail-item">
                      <Gavel className="w-3.5 h-3.5 detail-icon flex-shrink-0" />
                      <span style={{ fontSize: '0.78rem' }}>{prop.ls_auction_type?.name || 'N/A'}</span>
                    </div>
                    <div className="detail-item">
                      <Maximize className="w-3.5 h-3.5 detail-icon flex-shrink-0" />
                      <span style={{ fontSize: '0.78rem' }}>{prop.size ? `${prop.size} AC` : 'No Size'}</span>
                    </div>
                    <div className="detail-item">
                      <Briefcase className="w-3.5 h-3.5 detail-icon flex-shrink-0" />
                      <span style={{ fontSize: '0.78rem' }} title={prop.case_number || '--'}>{prop.case_number || '--'}</span>
                    </div>
                  </div>
                </div>

                {/* COLUNA 2 — KPI Metrics */}
                <div style={{ borderLeft: '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', padding: '0 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem', justifyContent: 'flex-start' }}>

                  {/* Investment */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '9px', backgroundColor: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Coins className="w-4 h-4" style={{ color: '#d97706' }} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Investment</div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                        {isPartnerView
                          ? (prop.investment_total_inv != null ? formatCurrency(prop.investment_total_inv) : '—')
                          : (prop.investment_total != null ? formatCurrency(prop.investment_total) : '—')}
                      </div>
                    </div>
                  </div>

                  {/* Sales Price */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '9px', backgroundColor: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <DollarSign className="w-4 h-4" style={{ color: '#059669' }} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Sales Price</div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                        {prop.sale_price != null ? formatCurrency(prop.sale_price) : '—'}
                      </div>
                    </div>
                  </div>

                  {/* ROI */}
                  {(() => {
                    const inv = isPartnerView ? prop.investment_total_inv : prop.investment_total;
                    const sale = prop.sale_price;
                    const roi = inv != null && sale != null && inv > 0 ? (((sale - inv) / inv) * 100) : null;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ width: '36px', height: '36px', borderRadius: '9px', backgroundColor: '#ede9fe', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <TrendingUp className="w-4 h-4" style={{ color: '#7c3aed' }} />
                        </div>
                        <div>
                          <div style={{ fontSize: '0.6rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>ROI</div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 800, color: roi != null && roi >= 0 ? '#7c3aed' : '#dc2626', lineHeight: 1.2 }}>
                            {roi != null ? `${roi.toFixed(1)}%` : '—'}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                </div>

                {/* COLUNA 3 — Bar Chart + Ação */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>

                  {/* Chart */}
                  <div>
                    <div style={{ fontSize: '0.6rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.6rem' }}>
                      Profit Projection
                    </div>
                    {(() => {
                      const base = (isPartnerView ? prop.investment_total_inv : prop.investment_total) || 0;
                      const isAR = prop.ls_county?.state === 'AR';
                      const tiers = isPartnerView
                        ? (isAR ? [
                          { label: '+100%', roi: 1.0, fill: 25,  color: '#6ee7b7', textColor: '#065f46' },
                          { label: '+200%', roi: 2.0, fill: 50,  color: '#34d399', textColor: '#065f46' },
                          { label: '+300%', roi: 3.0, fill: 75,  color: '#10b981', textColor: '#ffffff' },
                          { label: '+400%', roi: 4.0, fill: 100, color: '#059669', textColor: '#ffffff' },
                        ] : [
                          { label: '+40%',  roi: 0.4, fill: 40,  color: '#6ee7b7', textColor: '#065f46' },
                          { label: '+60%',  roi: 0.6, fill: 60,  color: '#34d399', textColor: '#065f46' },
                          { label: '+80%',  roi: 0.8, fill: 80,  color: '#10b981', textColor: '#ffffff' },
                          { label: '+100%', roi: 1.0, fill: 100, color: '#059669', textColor: '#ffffff' },
                        ])
                        : (isAR ? [
                          { label: '+400%',  roi: 4.0,  fill: 25,  color: '#6ee7b7', textColor: '#065f46' },
                          { label: '+600%',  roi: 6.0,  fill: 50,  color: '#34d399', textColor: '#065f46' },
                          { label: '+800%',  roi: 8.0,  fill: 75,  color: '#10b981', textColor: '#ffffff' },
                          { label: '+1000%', roi: 10.0, fill: 100, color: '#059669', textColor: '#ffffff' },
                        ] : [
                          { label: '+40%',  roi: 0.4, fill: 40,  color: '#6ee7b7', textColor: '#065f46' },
                          { label: '+60%',  roi: 0.6, fill: 60,  color: '#34d399', textColor: '#065f46' },
                          { label: '+80%',  roi: 0.8, fill: 80,  color: '#10b981', textColor: '#ffffff' },
                          { label: '+100%', roi: 1.0, fill: 100, color: '#059669', textColor: '#ffffff' },
                        ]);
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          {tiers.map(t => {
                            const profit = base * t.roi;
                            return (
                              <div key={t.label} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <div style={{ width: '32px', fontSize: '0.58rem', fontWeight: 700, color: '#94a3b8', textAlign: 'right', flexShrink: 0 }}>{t.label}</div>
                                <div style={{ flex: 1, height: '18px', backgroundColor: '#f1f5f9', borderRadius: '4px', overflow: 'hidden', position: 'relative' }}>
                                  <div style={{
                                    width: `${t.fill}%`,
                                    height: '100%',
                                    backgroundColor: t.color,
                                    borderRadius: '4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'flex-end',
                                    paddingRight: '6px',
                                    transition: 'width 0.4s ease'
                                  }}>
                                    {base > 0 && (
                                      <span style={{ fontSize: '0.58rem', fontWeight: 700, color: t.textColor, whiteSpace: 'nowrap' }}>
                                        {formatCurrency(base + profit)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          {base > 0 && (
                            <div style={{ fontSize: '0.6rem', color: '#94a3b8', marginTop: '2px', paddingLeft: '40px', fontWeight: 500 }}>
                              Base ({isPartnerView ? 'Partner Investment' : 'Total Investment'}): {formatCurrency(base)}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Botão */}
                  <Link href={(() => { const cleanParams = new URLSearchParams(window.location.search); cleanParams.delete('action'); cleanParams.delete('highlight'); cleanParams.set('page', String(currentPage)); const returnTo = encodeURIComponent(`/properties?${cleanParams.toString()}`); return `/properties/${prop.id}?returnTo=${returnTo}${source ? `&source=${source}` : ''}`; })()} className="card-details-btn" style={{ textDecoration: 'none', marginTop: '1rem' }}>
                    Open Property
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>

                </div>
              </div>
            </div>
          ); })}
        </div>
      ) : (
        <table className="properties-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Parcel #</th>
              <th>County</th>
              <th>Owner</th>
              <th>Acquisition</th>
              <th>Type</th>
              <th>Mkt Value</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {properties.map((prop) => {
              const isHighlighted = recentCardId === prop.id;
              return (
                <tr 
                  key={prop.id}
                  style={isHighlighted ? {
                    backgroundColor: '#eff6ff',
                    boxShadow: 'inset 0 0 15px rgba(59, 130, 246, 0.3)',
                    transition: 'all 0.4s ease-out'
                  } : { transition: 'all 0.3s ease-in-out' }}
                >
                <td>{formatPropId(prop.ref_id, prop.id)}</td>
                <td style={{ fontWeight: 600 }}>{prop.parcel_number}</td>
                <td>{prop.ls_county?.name}</td>
                <td>
                  {prop.owner_type === 'partner' ? (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                      backgroundColor: '#fffbeb', color: '#b45309',
                      border: '1px solid #fde68a',
                      padding: '0.2rem 0.55rem', borderRadius: '999px',
                      fontSize: '0.7rem', fontWeight: 700
                    }}>
                      <UserCheck className="w-3 h-3" />
                      {prop.owner_partner?.full_name || 'Partner'}
                    </span>
                  ) : (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                      backgroundColor: '#eff6ff', color: '#1d4ed8',
                      border: '1px solid #bfdbfe',
                      padding: '0.2rem 0.55rem', borderRadius: '999px',
                      fontSize: '0.7rem', fontWeight: 700
                    }}>
                      <Building2 className="w-3 h-3" />
                      IronClad
                    </span>
                  )}
                </td>
                <td>{formatDate(prop.acquisition_date || prop.auction_date)}</td>
                <td>{prop.ls_property_type?.name || '--'}</td>
                <td style={{ fontWeight: 600 }}>{formatCurrency(prop.market_value)}</td>
                <td>
                  <Link href={(() => { const cleanParams = new URLSearchParams(window.location.search); cleanParams.delete('action'); cleanParams.delete('highlight'); cleanParams.set('page', String(currentPage)); const returnTo = encodeURIComponent(`/properties?${cleanParams.toString()}`); return `/properties/${prop.id}?returnTo=${returnTo}${source ? `&source=${source}` : ''}`; })()} className="primary-btn" style={{ padding: "0.3rem 0.75rem", fontSize: "0.75rem", textDecoration: 'none' }}>Open</Link>
                </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Pagination Controls */}
      {!loading && totalCount > 0 && totalPages > 1 && (
        <div className="pagination-container" style={{
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          gap: '1rem', 
          marginTop: '2rem',
          paddingBottom: '2rem'
        }}>
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            style={{
              padding: '0.5rem',
              borderRadius: '0.5rem',
              border: '1px solid #e2e8f0',
              backgroundColor: currentPage === 1 ? '#f8fafc' : 'white',
              color: currentPage === 1 ? '#cbd5e1' : '#475569',
              cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <ChevronsLeft className="w-5 h-5" />
          </button>

          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            style={{
              padding: '0.5rem',
              borderRadius: '0.5rem',
              border: '1px solid #e2e8f0',
              backgroundColor: currentPage === 1 ? '#f8fafc' : 'white',
              color: currentPage === 1 ? '#cbd5e1' : '#475569',
              cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <span style={{ fontSize: '0.875rem', color: '#64748b', fontWeight: 500 }}>
            Page <strong style={{ color: '#0f172a' }}>{currentPage}</strong> of <strong style={{ color: '#0f172a' }}>{totalPages}</strong>
          </span>

          <button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages}
            style={{
              padding: '0.5rem',
              borderRadius: '0.5rem',
              border: '1px solid #e2e8f0',
              backgroundColor: currentPage === totalPages ? '#f8fafc' : 'white',
              color: currentPage === totalPages ? '#cbd5e1' : '#475569',
              cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages}
            style={{
              padding: '0.5rem',
              borderRadius: '0.5rem',
              border: '1px solid #e2e8f0',
              backgroundColor: currentPage === totalPages ? '#f8fafc' : 'white',
              color: currentPage === totalPages ? '#cbd5e1' : '#475569',
              cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <ChevronsRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="app-toast" style={{
          position: 'fixed', bottom: '2rem', right: '2rem',
          backgroundColor: '#10b981', color: 'white',
          padding: '1rem 1.5rem', borderRadius: '0.75rem',
          boxShadow: '0 10px 25px -5px rgba(16, 185, 129, 0.5), 0 8px 10px -6px rgba(16, 185, 129, 0.1)',
          zIndex: 10000, display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
          animation: 'slideUpFade 0.3s ease-out forwards'
        }}>
          <CheckCircle2 className="w-6 h-6 flex-shrink-0" style={{ marginTop: '0.125rem' }} />
          <div>
            <h4 style={{ fontWeight: 700, margin: 0, fontSize: '1rem' }}>{toastMsg.title}</h4>
            <p style={{ margin: 0, fontSize: '0.875rem', opacity: 0.9, marginTop: '0.25rem' }}>{toastMsg.desc}</p>
          </div>
        </div>
      )}
      </div>
    </PermissionGuard>
  );
}
