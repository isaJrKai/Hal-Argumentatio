import { apiFetch } from '../lib/apiClient';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Lead, LeadEvent } from '../types';
import { motion } from 'motion/react';
import LeadMap, { OsmTradeCandidate } from './LeadMap';
import WhiteLabelReportModal from './WhiteLabelReportModal';
import { useBusinessContext } from '../context/BusinessContext';
import { openHalAssistantWithContext, redactAssistantContactDetails } from '../lib/halAssistantContext';
import { getCityCoordinates, CITIES_CONFIG } from '../config/cities';
import { 
  Plus, 
  Search, 
  MapPin, 
  Phone, 
  Mail, 
  User, 
  DollarSign, 
  CheckCircle, 
  AlertCircle,
  AlertTriangle,
  MessageSquare,
  Sparkles,
  ChevronRight,
  Globe,
  ShieldCheck,
  Star,
  Smile,
  Compass,
  Cpu,
  Layers,
  Download,
  Upload,
  Clipboard,
  X,
  FileText,
  Printer,
  Send,
  Radio,
  Loader2,
  Share2,
  Check,
  FileCheck2
} from 'lucide-react';
import ContractModal from './ContractModal';

interface LeadsPanelProps {
  leads: Lead[];
  token: string;
  onRefresh: () => void;
  onCreateLandingPage?: (lead: Lead) => void;
  onPrepareOutreach?: (lead: Lead) => void;
}

export default function LeadsPanel({ leads, token, onRefresh, onCreateLandingPage, onPrepareOutreach }: LeadsPanelProps) {
  const { activeCity, activeNiche, activeIndustry, supportedNiches, supportedCities, addCustomCity } = useBusinessContext();

  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [events, setEvents] = useState<LeadEvent[]>([]);
  const [newEventNotes, setNewEventNotes] = useState('');
  const [newEventType, setNewEventType] = useState('comment');
  const detailsRef = useRef<HTMLDivElement | null>(null);

  // White-Label Pitch Deck / Audit Modal State
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportLeadTarget, setReportLeadTarget] = useState<Lead | null>(null);
  const [copiedAuditId, setCopiedAuditId] = useState<string | null>(null);
  const [showContractModal, setShowContractModal] = useState(false);
  const [pendingStageChange, setPendingStageChange] = useState<{ lead: Lead; status: Lead['status'] } | null>(null);
  const [stageEvidenceNote, setStageEvidenceNote] = useState('');
  const [stageChangeError, setStageChangeError] = useState<string | null>(null);
  const [stageChangeSaving, setStageChangeSaving] = useState(false);

  // Phase 2: Sourced Real Business Intelligence State
  const [harvestCity, setHarvestCity] = useState(activeCity);
  const [harvestNiche, setHarvestNiche] = useState(activeNiche);
  const [customCityInput, setCustomCityInput] = useState('');

  // Update harvest parameters when active context shifts
  useEffect(() => {
    setHarvestCity(activeCity);
    setHarvestNiche(activeNiche);
  }, [activeCity, activeNiche]);
  const [harvesting, setHarvesting] = useState(false);
  const [harvestError, setHarvestError] = useState<string | null>(null);
  const [harvestLimit, setHarvestLimit] = useState(10);
  const [customCityMode, setCustomCityMode] = useState(false);
  const [harvestedLeads, setHarvestedLeads] = useState<any[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [ingesting, setIngesting] = useState(false);
  const [ingestFeedback, setIngestFeedback] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [showHarvester, setShowHarvester] = useState(false);

  const handleHarvest = async () => {
    const targetCity = customCityMode && customCityInput.trim() ? customCityInput.trim() : harvestCity;
    if (customCityMode && customCityInput.trim() && addCustomCity) {
      addCustomCity(customCityInput.trim());
    }

    setHarvesting(true);
    setHarvestError(null);
    setHarvestedLeads([]);
    setSelectedIndices(new Set());
    try {
      const res = await apiFetch('/api/leads/harvest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          city: targetCity,
          niche: harvestNiche,
          limit: harvestLimit
        })
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        if (data.length === 0) {
          setHarvestError(`No operating businesses could be confirmed for "${harvestNiche}" in "${targetCity}". Try another nearby city or broadening the trade term.`);
        } else {
          setHarvestedLeads(data);
          // Default select all discovered leads
          setSelectedIndices(new Set(data.map((_, i) => i)));
        }
      } else {
        const errorMsg = data.error || (Array.isArray(data) ? null : 'Failed to harvest business records');
        setHarvestError(errorMsg || `Discovery service returned code ${res.status}. Please try again.`);
      }
    } catch (err: any) {
      console.error(err);
      setHarvestError(err?.message || 'Network error communicating with live harvest engine.');
    } finally {
      setHarvesting(false);
    }
  };

  const handleImportOsmPlace = useCallback(async (candidate: OsmTradeCandidate) => {
    const res = await apiFetch('/api/leads/ingest', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        leads: [{
          businessName: candidate.name,
          city: candidate.city,
          serviceType: candidate.craft,
          phone: candidate.phone,
          email: candidate.email,
          websiteUrl: candidate.websiteUrl,
          sourceType: 'openstreetmap_poi',
          verificationStatus: 'UNVERIFIED_STAGING',
          dnsVerified: false,
          isSynthetic: false,
          notes: 'Imported from an OpenStreetMap community-mapped trade POI. This does not establish current operation or contact validity. Human review is required before outreach.',
          groundingEvidence: {
            source: 'openstreetmap',
            osmType: candidate.osmType,
            osmId: candidate.osmId,
            latitude: candidate.latitude,
            longitude: candidate.longitude,
            attribution: '© OpenStreetMap contributors',
            verificationNote: 'Community-mapped POI; business operation and contact details are not independently verified.'
          }
        }]
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Could not add this mapped place to CRM review.');
    setIngestFeedback(data.count
      ? `Added ${candidate.name} to the CRM and created a human review task. Verify before outreach.`
      : `${candidate.name} was already in the CRM or was skipped as a duplicate.`);
    onRefresh();
  }, [token, onRefresh]);

  const handleIngestSelected = async () => {
    const leadsToIngest = harvestedLeads.filter((_, i) => selectedIndices.has(i));
    if (leadsToIngest.length === 0) return;
    setIngesting(true);
    setIngestFeedback(null);
    try {
      const res = await apiFetch('/api/leads/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ leads: leadsToIngest })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || `Ingestion failed (HTTP ${res.status}).`);
      setIngestFeedback(`Imported ${data.count} prospects and created ${data.queuedTasks ?? 0} human review tasks in Work Queue.`);
      setHarvestedLeads([]);
      setSelectedIndices(new Set());
      onRefresh();
    } catch (err: any) {
      console.error('[HAL lead ingestion]', err);
      setIngestFeedback(err?.message || 'Could not import the selected prospects.');
    } finally {
      setIngesting(false);
    }
  };

  const handlePurgeAndReplace = async () => {
    if (harvestedLeads.length === 0) return;
    setReplacing(true);
    setIngestFeedback(null);
    try {
      const res = await apiFetch('/api/leads/purge-and-replace', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ leads: harvestedLeads })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || `Replacement failed (HTTP ${res.status}).`);
      setIngestFeedback(`Removed ${data.removedSeedCount ?? 0} mock seeds; imported ${data.count ?? 0} prospects and created ${data.queuedTasks ?? 0} review tasks. Skipped ${data.skippedCount ?? 0} duplicates or invalid records.`);
      setHarvestedLeads([]);
      setSelectedIndices(new Set());
      setShowHarvester(false);
      setSelectedLead(null);
      onRefresh();
    } catch (err: any) {
      console.error('[HAL lead replacement]', err);
      setIngestFeedback(err?.message || 'Could not replace mock seeds with the selected prospects.');
    } finally {
      setReplacing(false);
    }
  };

  // Fail-Closed & Network Grounding Verification State
  const [probingGroundingId, setProbingGroundingId] = useState<string | null>(null);
  const [verifyingAllGrounding, setVerifyingAllGrounding] = useState(false);
  const [groundingFeedback, setGroundingFeedback] = useState<string | null>(null);
  const [identitySourceUrl, setIdentitySourceUrl] = useState('');
  const [identityReviewNotes, setIdentityReviewNotes] = useState('');
  const [confirmingIdentityId, setConfirmingIdentityId] = useState<string | null>(null);

  useEffect(() => {
    setIdentitySourceUrl('');
    setIdentityReviewNotes('');
    setGroundingFeedback(null);
  }, [selectedLead?.id]);

  const handleProbeGrounding = async (leadId: string) => {
    setProbingGroundingId(leadId);
    setGroundingFeedback(null);
    try {
      const res = await apiFetch(`/api/leads/${leadId}/verify-grounding`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setGroundingFeedback(`Network probe finished: ${data.verificationStatus}. DNS: ${data.dnsVerified ? 'Resolved' : 'Failed'}`);
        if (selectedLead && selectedLead.id === leadId) {
          setSelectedLead({
            ...selectedLead,
            verificationStatus: data.verificationStatus,
            dnsVerified: data.dnsVerified,
            businessIdentityConfirmed: data.businessIdentityConfirmed === true,
            groundingEvidence: data.evidence
          });
        }
        onRefresh();
      } else {
        setGroundingFeedback(data.error || 'Failed to probe network grounding');
      }
    } catch (err: any) {
      setGroundingFeedback(err.message || 'Error probing network grounding');
    } finally {
      setProbingGroundingId(null);
    }
  };

  const handleConfirmIdentity = async () => {
    if (!selectedLead) return;
    setConfirmingIdentityId(selectedLead.id);
    setGroundingFeedback(null);
    try {
      const res = await apiFetch(`/api/leads/${selectedLead.id}/confirm-identity`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          confirmed: true,
          sourceUrl: identitySourceUrl.trim(),
          notes: identityReviewNotes.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSelectedLead({
          ...selectedLead,
          verificationStatus: 'VERIFIED',
          businessIdentityConfirmed: true,
          groundingEvidence: {
            ...(selectedLead.groundingEvidence || {}),
            businessIdentityConfirmed: true,
            identityConfirmation: data.identityConfirmation
          }
        });
        setGroundingFeedback('Human identity confirmation recorded. Outreach and lead-grounded publishing can now pass the identity gate.');
        setIdentityReviewNotes('');
        onRefresh();
      } else {
        setGroundingFeedback(data.error || 'Business identity confirmation was not recorded.');
      }
    } catch (err: any) {
      setGroundingFeedback(err?.message || 'Could not record business identity confirmation.');
    } finally {
      setConfirmingIdentityId(null);
    }
  };

  const handleVerifyAllGrounding = async () => {
    setVerifyingAllGrounding(true);
    setGroundingFeedback(null);
    try {
      const res = await apiFetch('/api/leads/verify-all', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setGroundingFeedback(`Network verification complete: ${data.verified} verified, ${data.staging} staging, ${data.quarantined} quarantined.`);
        onRefresh();
      } else {
        setGroundingFeedback(data.error || 'Error running verification');
      }
    } catch (err: any) {
      setGroundingFeedback(err.message || 'Verification failed');
    } finally {
      setVerifyingAllGrounding(false);
    }
  };
  
  // Create lead form state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [notes, setNotes] = useState('');

  // Spreadsheet Bulk Import & Export State
  const [showImportExport, setShowImportExport] = useState(false);
  const [importMethod, setImportMethod] = useState<'paste' | 'file'>('paste');
  const [pastedText, setPastedText] = useState('');
  const [parsedLeads, setParsedLeads] = useState<any[]>([]);
  const [importingLeads, setImportingLeads] = useState(false);
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  
  // Daily Export State
  const [exportDateFilter, setExportDateFilter] = useState<'today' | 'yesterday' | 'week' | 'all'>('today');
  const [exportDataType, setExportDataType] = useState<'leads' | 'events' | 'revenue'>('leads');
  const [exporting, setExporting] = useState(false);
  
  // Record revenue conversion form state
  const [showRevenueModal, setShowRevenueModal] = useState(false);
  const [revenueAmount, setRevenueAmount] = useState('');
  const [revenueError, setRevenueError] = useState<string | null>(null);
  const [revenueSource, setRevenueSource] = useState('manual_entry');

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  const filteredLeads = useMemo(() => {
    return leads.filter(l => {
      const matchesSearch = l.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            l.serviceType.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (l.ownerName && l.ownerName.toLowerCase().includes(searchQuery.toLowerCase()));
      
      const matchesCity = cityFilter === 'all' || l.city === cityFilter;
      const matchesStatus = statusFilter === 'all' || l.status === statusFilter;

      return matchesSearch && matchesCity && matchesStatus;
    });
  }, [leads, searchQuery, cityFilter, statusFilter]);

  const mappedLeadsForMap = useMemo(() => {
    return filteredLeads.map(lead => ({
      id: lead.id,
      businessName: lead.businessName,
      ownerName: lead.ownerName,
      phone: lead.phone,
      email: lead.email,
      city: lead.city,
      serviceType: lead.serviceType,
      googleRating: lead.googleRating,
      reviewCount: lead.reviewCount,
      seoScore: lead.seoScore,
      performanceScore: lead.performanceScore,
      sslStatus: lead.sslStatus,
      urgencyScore: lead.urgencyScore,
      predictedLtvUsd: lead.predictedLtvUsd,
      status: lead.status,
      coords: typeof lead.latitude === 'number' && typeof lead.longitude === 'number'
        ? { lat: lead.latitude, lng: lead.longitude }
        : typeof lead.groundingEvidence?.latitude === 'number' && typeof lead.groundingEvidence?.longitude === 'number'
          ? { lat: lead.groundingEvidence.latitude, lng: lead.groundingEvidence.longitude }
          : null
    }));
  }, [filteredLeads]);

  const mapCenter = useMemo(() => {
    if (cityFilter !== 'all') {
      return getCityCoordinates(cityFilter);
    }
    if (filteredLeads.length > 0) {
      return getCityCoordinates(filteredLeads[0].city);
    }
    return getCityCoordinates(activeCity);
  }, [cityFilter, filteredLeads, activeCity]);

  const cities = Array.from(new Set(leads.map(l => l.city)));

  useEffect(() => {
    if (selectedLead) {
      fetchLeadEvents(selectedLead.id);
    }
  }, [selectedLead]);

  useEffect(() => {
    const effectiveToken = token || (typeof window !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('halbiz_auth_token')) : '');
    if (!effectiveToken) return;

    apiFetch('/api/system/audit-logs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${effectiveToken}`
      },
      body: JSON.stringify({
        action: 'LEADS_VIEW_CHANGED',
        details: `Switched lead directory workspace view to: ${viewMode.toUpperCase()}`
      })
    }).catch(err => console.warn('Deferred leads view audit log:', err?.message || err));
  }, [viewMode, token]);

  const fetchLeadEvents = async (leadId: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/events`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setEvents(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/leads', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          businessName, ownerName, email, phone, city, serviceType, notes
        })
      });

      if (res.ok) {
        setShowCreateModal(false);
        // Reset
        setBusinessName('');
        setOwnerName('');
        setEmail('');
        setPhone('');
        setCity('');
        setServiceType('');
        setNotes('');
        onRefresh();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !newEventNotes.trim()) return;

    try {
      const res = await apiFetch(`/api/leads/${selectedLead.id}/events`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          type: newEventType,
          notes: newEventNotes
        })
      });

      if (res.ok) {
        setNewEventNotes('');
        fetchLeadEvents(selectedLead.id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRecordRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !revenueAmount) return;
    setRevenueError(null);
    try {
      const res = await apiFetch('/api/revenues', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          leadId: selectedLead.id,
          amountUsd: Number(revenueAmount),
          source: revenueSource
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Revenue conversion failed (HTTP ${res.status}).`);

      setShowRevenueModal(false);
      setRevenueAmount('');
      setRevenueError(null);
      setSelectedLead({ ...selectedLead, status: 'closed_won' });
      await fetchLeadEvents(selectedLead.id);
      onRefresh();
    } catch (err: any) {
      console.error('[HAL revenue conversion]', err);
      setRevenueError(err?.message || 'Revenue could not be recorded. No lead status change was applied.');
    }
  };

  const requestLeadStatusChange = (lead: Lead, status: Lead['status']) => {
    setStageEvidenceNote('');
    setStageChangeError(null);
    setPendingStageChange({ lead, status });
  };

  const updateLeadStatus = async (lead: Lead, status: Lead['status'], evidenceNote: string) => {
    setStageChangeSaving(true);
    setStageChangeError(null);
    try {
      const res = await apiFetch(`/api/leads/${lead.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status, evidenceNote })
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || `Lead status could not be updated (HTTP ${res.status}).`);

      const updated = { ...lead, status };
      if (selectedLead && selectedLead.id === lead.id) setSelectedLead(updated);
      setPendingStageChange(null);
      setStageEvidenceNote('');
      onRefresh();
    } catch (err) {
      setStageChangeError(err instanceof Error ? err.message : 'Lead status could not be updated.');
    } finally {
      setStageChangeSaving(false);
    }
  };

  const handleStageChangeSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!pendingStageChange || stageEvidenceNote.trim().length < 16) {
      setStageChangeError('Add a factual note of at least 16 characters before saving this transition.');
      return;
    }
    void updateLeadStatus(pendingStageChange.lead, pendingStageChange.status, stageEvidenceNote.trim());
  };

  // Spreadsheet Clipboard / CSV Parsers
  const parseClipboardOrCSV = (text: string) => {
    if (!text || !text.trim()) return;
    
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 0);
    if (lines.length === 0) return;

    // Determine delimiter (tabs for Excel paste, commas for typical CSV)
    const firstLine = lines[0];
    const hasTabs = firstLine.includes('\t');
    const delimiter = hasTabs ? '\t' : ',';

    const splitRow = (rowText: string) => {
      if (delimiter === '\t') {
        return rowText.split('\t');
      }
      // Simple quote-aware CSV split
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < rowText.length; i++) {
        const char = rowText[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          result.push(current.trim().replace(/^"|"$/g, ''));
          current = '';
        } else {
          current += char;
        }
      }
      result.push(current.trim().replace(/^"|"$/g, ''));
      return result;
    };

    const rawRows = lines.map(line => splitRow(line));
    if (rawRows.length === 0) return;

    // Header Detection Index
    let headerRowIndex = -1;
    let colMap: Record<string, number> = {
      businessName: 0,
      city: 1,
      serviceType: 2,
      ownerName: 3,
      email: 4,
      phone: 5,
      notes: 6
    };

    const firstRowLower = rawRows[0].map(cell => cell.toLowerCase().replace(/[^a-z]/g, ''));
    const hasCompanyHeader = firstRowLower.some(cell => cell.includes('company') || cell.includes('business') || cell.includes('entity') || (cell === 'name' && !firstRowLower.includes('owner')));

    if (hasCompanyHeader) {
      headerRowIndex = 0;
      rawRows[0].forEach((cell, idx) => {
        const c = cell.toLowerCase().trim();
        if (c.includes('company') || c.includes('business') || c.includes('entity') || (c === 'name' && !firstRowLower.includes('owner'))) {
          colMap.businessName = idx;
        } else if (c.includes('city') || c.includes('location') || c.includes('town')) {
          colMap.city = idx;
        } else if (c.includes('service') || c.includes('type') || c.includes('niche') || c.includes('vertical')) {
          colMap.serviceType = idx;
        } else if (c.includes('owner') || c.includes('contact') || c.includes('person') || c.includes('name')) {
          colMap.ownerName = idx;
        } else if (c.includes('email') || c.includes('mail')) {
          colMap.email = idx;
        } else if (c.includes('phone') || c.includes('tel') || c.includes('cell')) {
          colMap.phone = idx;
        } else if (c.includes('note') || c.includes('desc') || c.includes('comment') || c.includes('about')) {
          colMap.notes = idx;
        }
      });
    }

    const startIdx = headerRowIndex === -1 ? 0 : 1;
    const parsed = [];

    for (let i = startIdx; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (row.length === 0 || (row.length === 1 && row[0] === '')) continue;

      const getValue = (field: string, defaultVal: string = '') => {
        const idx = colMap[field];
        if (idx !== undefined && idx < row.length) {
          return row[idx].trim();
        }
        return defaultVal;
      };

      const businessName = getValue('businessName');
      const cityVal = getValue('city') || 'Winnipeg';
      const serviceTypeVal = getValue('serviceType') || 'plumbing';
      const ownerNameVal = getValue('ownerName');
      const emailVal = getValue('email');
      const phoneVal = getValue('phone');
      const notesVal = getValue('notes');

      const isValid = businessName.length > 0;

      parsed.push({
        businessName,
        city: cityVal,
        serviceType: serviceTypeVal,
        ownerName: ownerNameVal,
        email: emailVal,
        phone: phoneVal,
        notes: notesVal,
        isValid
      });
    }

    setParsedLeads(parsed);
    setImportMessage({
      type: 'info',
      text: `Successfully parsed ${parsed.length} row(s) from spreadsheet. ${parsed.filter(r => r.isValid).length} are valid to ingest.`
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        parseClipboardOrCSV(text);
      }
    };
    reader.onerror = () => {
      setImportMessage({ type: 'error', text: 'Error reading selected CSV spreadsheet file.' });
    };
    reader.readAsText(file);
  };

  const handleBulkImportSubmit = async () => {
    const validLeads = parsedLeads.filter(l => l.isValid);
    if (validLeads.length === 0) {
      setImportMessage({ type: 'error', text: 'No valid prospect records mapped to ingest.' });
      return;
    }

    setImportingLeads(true);
    try {
      const res = await apiFetch('/api/leads/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ leads: validLeads })
      });

      const data = await res.json();
      if (res.ok) {
        setImportMessage({
          type: 'success',
          text: `Secured Ledger successfully written: Ingested ${data.importedCount} prospects from spreadsheet!`
        });
        setParsedLeads([]);
        setPastedText('');
        onRefresh();
      } else {
        setImportMessage({
          type: 'error',
          text: data.error || 'Failed to bulk-import prospects.'
        });
      }
    } catch (err: any) {
      setImportMessage({ type: 'error', text: 'Secured endpoint timeout or connection failure.' });
      console.error(err);
    } finally {
      setImportingLeads(false);
    }
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      let dataToExport: any[] = [];
      let headers: string[] = [];
      let filename = `hal_report_${exportDataType}_${new Date().toISOString().split('T')[0]}.csv`;

      const isDateMatched = (dateStr?: string) => {
        if (!dateStr) return false;
        const recordDate = new Date(dateStr);
        const today = new Date();
        
        if (exportDateFilter === 'all') return true;

        if (exportDateFilter === 'today') {
          return recordDate.toDateString() === today.toDateString();
        }

        if (exportDateFilter === 'yesterday') {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          return recordDate.toDateString() === yesterday.toDateString();
        }

        if (exportDateFilter === 'week') {
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
          return recordDate >= sevenDaysAgo;
        }

        return false;
      };

      if (exportDataType === 'leads') {
        const matchingLeads = leads.filter(l => isDateMatched(l.createdAt));
        headers = ['ID', 'Business Name', 'Owner Name', 'City', 'Service Type', 'Email', 'Phone', 'Status', 'Urgency Score', 'Predicted LTV ($)', 'Notes', 'Created At'];
        dataToExport = matchingLeads.map(l => [
          l.id,
          l.businessName,
          l.ownerName || '',
          l.city,
          l.serviceType,
          l.email || '',
          l.phone || '',
          l.status.toUpperCase(),
          l.urgencyScore,
          l.predictedLtvUsd,
          l.notes || '',
          l.createdAt
        ]);
      } else if (exportDataType === 'events') {
        const res = await apiFetch('/api/leads-events/all', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to fetch events log');
        const allEvents: any[] = await res.json();
        
        const matchingEvents = allEvents.filter(e => isDateMatched(e.createdAt));
        headers = ['Event ID', 'Lead ID', 'Business Name', 'City', 'Event Type', 'Notes', 'Recorded At'];
        dataToExport = matchingEvents.map(e => [
          e.id,
          e.leadId,
          e.businessName,
          e.city,
          e.type.toUpperCase(),
          e.notes || '',
          e.createdAt
        ]);
      } else if (exportDataType === 'revenue') {
        const res = await apiFetch('/api/revenues', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to fetch revenues');
        const revenues: any[] = await res.json();

        const leadsMap = new Map(leads.map(l => [l.id, l]));
        const matchingRevenues = revenues.filter(r => isDateMatched(r.recordedAt));
        
        headers = ['Revenue ID', 'Lead ID', 'Business Name', 'City', 'Source', 'Amount USD', 'Recorded At'];
        dataToExport = matchingRevenues.map(r => {
          const lead = leadsMap.get(r.leadId);
          return [
            r.id,
            r.leadId,
            lead ? lead.businessName : 'Unknown Entity',
            lead ? lead.city : '',
            r.source.toUpperCase(),
            r.amountUsd,
            r.recordedAt
          ];
        });
      }

      const csvContent = [
        headers.join(','),
        ...dataToExport.map(row => 
          row.map(cell => {
            const cellStr = cell === null || cell === undefined ? '' : String(cell);
            if (cellStr.includes(',') || cellStr.includes('\n') || cellStr.includes('"')) {
              return `"${cellStr.replace(/"/g, '""')}"`;
            }
            return cellStr;
          }).join(',')
        )
      ].join('\n');

      const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

    } catch (err: any) {
      console.error(err);
      alert('Error compiling CSV export report.');
    } finally {
      setExporting(false);
    }
  };



  const selectedIdentityConfirmed = selectedLead?.businessIdentityConfirmed === true;
  const selectedNetworkEvidence = selectedLead?.groundingEvidence?.network || selectedLead?.groundingEvidence;
  const networkVerifiedAt = Date.parse(String(selectedNetworkEvidence?.verifiedAt || ''));
  const networkEvidenceCurrent = Number.isFinite(networkVerifiedAt) &&
    Date.now() - networkVerifiedAt >= -5 * 60_000 &&
    Date.now() - networkVerifiedAt <= 30 * 24 * 60 * 60_000;
  const canConfirmSelectedIdentity = Boolean(
    selectedLead &&
    !selectedLead.isSynthetic &&
    selectedLead.dnsVerified === true &&
    selectedNetworkEvidence?.dnsResolved === true &&
    selectedNetworkEvidence?.httpReachable === true &&
    selectedNetworkEvidence?.phoneValid === true &&
    networkEvidenceCurrent
  );

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      
      {/* PAGE CONTEXT BRIEFING */}
      <div className="border-b border-border-dim/60 pb-5 space-y-2">

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-text-primary">Prospects</h2>
            <p className="text-xs text-text-secondary max-w-2xl mt-0.5 leading-relaxed">
              Manage prospect details, contact history and conversion status in one place.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono shrink-0">
            <div className="min-w-[88px] text-left">
              <span className="block text-[10px] text-text-secondary uppercase">Total Records</span>
              <span className="text-sm font-semibold text-text-primary mt-0.5 block">{leads.length}</span>
            </div>
            <div className="min-w-[88px] text-left">
              <span className="block text-[10px] text-text-secondary uppercase">Converted</span>
              <span className="text-sm font-semibold text-positive mt-0.5 block">{leads.filter(l => l.status === 'converted' || l.status === 'closed_won').length}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      {/* List Panel */}
      <div className="xl:col-span-2 space-y-4">
        {/* Phase 2 Intelligent Lead Harvester */}
        <div className="space-y-3 py-3 border-b border-border-dark/60">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-brand animate-pulse" />
              <h3 className="text-xs font-mono font-bold text-text-primary tracking-wider uppercase">
                Find new prospects
              </h3>
            </div>
            <button
              onClick={() => setShowHarvester(!showHarvester)}
              className="text-xs font-semibold text-brand hover:text-text-primary underline-offset-4 hover:underline transition-colors"
            >
              {showHarvester ? 'Close' : 'Find prospects'}
            </button>
          </div>

          {showHarvester && (
            <div className="space-y-4 pt-2 border-t border-border-dark/60">
              <p className="text-[11px] text-text-secondary leading-relaxed font-sans">
                Choose a city and trade to discover real businesses and review their public information.
              </p>

              {/* Target Controls Grid */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[9px] font-mono text-text-dim uppercase tracking-wider font-bold">
                      {customCityMode ? 'Custom Territory / City' : 'Target City'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomCityMode(!customCityMode)}
                      className="text-[9px] font-mono text-brand hover:underline"
                    >
                      {customCityMode ? 'Switch to Preset List' : '+ Enter Any City'}
                    </button>
                  </div>
                  {customCityMode ? (
                    <input
                      type="text"
                      placeholder="e.g. Dallas, TX or London, UK"
                      value={customCityInput}
                      onChange={(e) => setCustomCityInput(e.target.value)}
                      className="w-full bg-card-inner border border-border-dark rounded-sm p-2 text-xs text-text-primary focus:outline-none focus:border-brand font-mono"
                    />
                  ) : (
                    <select
                      aria-label="Target city"
                      value={harvestCity}
                      onChange={(e) => setHarvestCity(e.target.value)}
                      className="w-full bg-card-inner border border-border-dark rounded-sm p-2 text-xs text-text-secondary focus:outline-none focus:border-brand font-mono font-bold"
                    >
                      {(supportedCities || ['Dallas', 'Calgary', 'Winnipeg', 'Toronto', 'Columbus', 'Dubai']).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-[9px] font-mono text-text-dim uppercase tracking-wider mb-1 font-bold">Trade Niche</label>
                  <select
                    aria-label="Trade niche"
                    value={harvestNiche}
                    onChange={(e) => setHarvestNiche(e.target.value)}
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 text-xs text-text-secondary focus:outline-none focus:border-brand font-mono font-bold"
                  >
                    {supportedNiches.map((n) => (
                      <option key={n} value={n}>
                        {n.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <div className="flex items-center gap-2 mb-1">
                    <label className="text-[9px] font-mono text-text-dim uppercase tracking-wider font-bold">Limit:</label>
                    <select
                      aria-label="Prospect scan limit"
                      value={harvestLimit}
                      onChange={(e) => setHarvestLimit(Number(e.target.value))}
                      className="bg-card-inner border border-border-dark text-[10px] font-mono text-text-primary px-1.5 py-0.5 rounded-sm"
                    >
                      <option value={5}>5 Leads</option>
                      <option value={10}>10 Leads</option>
                      <option value={15}>15 Leads</option>
                      <option value={20}>20 Leads</option>
                      <option value={30}>30 Leads</option>
                      <option value={40}>40 Leads</option>
                      <option value={50}>50 Leads</option>
                    </select>
                  </div>
                  <button
                    onClick={handleHarvest}
                    disabled={harvesting}
                    className="w-full bg-brand text-black hover:bg-brand-dim disabled:opacity-40 py-2 rounded-sm font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5 stroke-[2.5]" />
                    {harvesting ? 'Searching Google Places...' : 'EXECUTE SCAN'}
                  </button>
                </div>
              </div>

              {/* Error Alert Box */}
              {harvestError && (
                <div className="bg-negative/10 border border-negative/30 rounded-sm p-3 flex items-start gap-2.5 text-xs text-text-primary">
                  <AlertCircle className="w-4 h-4 text-negative shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-1">
                    <p className="font-mono font-bold text-negative text-[11px] uppercase tracking-wider">
                      Discovery Exception Encountered
                    </p>
                    <p className="text-[11px] text-text-secondary">{harvestError}</p>
                  </div>
                  <button
                    onClick={handleHarvest}
                    disabled={harvesting}
                    className="shrink-0 text-[10px] font-mono px-2 py-1 bg-negative/20 hover:bg-negative/30 text-negative border border-negative/40 rounded-sm font-bold uppercase cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {harvesting && (
                <div className="bg-card-inner border border-border-dark/60 p-4 rounded-sm flex items-center gap-3">
                  <div className="w-4 h-4 border-2 border-brand border-t-transparent rounded-full animate-spin shrink-0"></div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-mono font-bold text-text-primary uppercase tracking-wider">Searching Google Places for public business listings...</p>
                    <p className="text-[10px] font-mono text-text-dim">Listings remain unverified until reviewed. Missing information is never guessed.</p>
                  </div>
                </div>
              )}

              {harvestedLeads.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-text-dim block font-bold">
                      Discovered Entities ({selectedIndices.size} of {harvestedLeads.length} Selected)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedIndices.size === harvestedLeads.length) {
                          setSelectedIndices(new Set());
                        } else {
                          setSelectedIndices(new Set(harvestedLeads.map((_, i) => i)));
                        }
                      }}
                      className="text-[10px] font-mono text-brand hover:underline cursor-pointer"
                    >
                      {selectedIndices.size === harvestedLeads.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>

                  <div className="border border-border-dark/80 rounded-sm divide-y divide-border-dark overflow-hidden bg-card-inner">
                    {harvestedLeads.map((hl, index) => {
                      const isSelected = selectedIndices.has(index);
                      return (
                        <div
                          key={index}
                          onClick={() => {
                            const next = new Set(selectedIndices);
                            if (next.has(index)) next.delete(index);
                            else next.add(index);
                            setSelectedIndices(next);
                          }}
                          className={`p-3 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs leading-normal cursor-pointer transition-colors ${
                            isSelected ? 'bg-brand/5 border-l-2 border-l-brand' : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          <div className="md:col-span-1 flex items-center justify-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) => {
                                event.stopPropagation();
                                const next = new Set(selectedIndices);
                                if (event.target.checked) next.add(index);
                                else next.delete(index);
                                setSelectedIndices(next);
                              }}
                              className="accent-brand rounded cursor-pointer w-4 h-4"
                            />
                          </div>
                          <div className="md:col-span-4">
                          <p className="font-bold text-text-primary text-[13px]">{hl.businessName}</p>
                          <p className="text-[10px] font-mono text-text-dim uppercase tracking-wider">{hl.serviceType} • {hl.city}</p>
                          <p className="text-[11px] font-mono text-text-secondary mt-1">{hl.phone} | {hl.email}</p>
                        </div>
                        <div className="md:col-span-4 space-y-1 font-mono text-[11px] text-text-secondary">
                          <p className="flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5 text-text-dim" />
                            <span className="truncate max-w-[150px]">{hl.websiteUrl}</span>
                            <span className={`text-[9px] px-1 py-0.5 rounded-sm font-bold uppercase ${
                              hl.sslStatus == null ? 'bg-bg-subtle text-text-tertiary' : hl.sslStatus === 'secured' ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
                            }`}>{hl.sslStatus == null ? 'NOT MEASURED' : hl.sslStatus}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Cpu className="w-3 h-3 text-text-dim" />
                            <span>SEO Score: <strong className="text-brand font-bold">{hl.seoScore == null ? 'Not measured' : hl.seoScore}</strong></span>
                            <span>•</span>
                            <span>Perf Score: <strong className="text-text-primary font-bold">{hl.performanceScore == null ? 'Not measured' : hl.performanceScore}</strong></span>
                          </p>
                        </div>
                        <div className="md:col-span-3 space-y-1 font-mono text-[11px] text-text-secondary">
                          <p className="flex items-center gap-1.5">
                            <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                            <span>{hl.googleRating == null || hl.reviewCount == null ? 'Review data not measured' : `${hl.googleRating} (${hl.reviewCount} reviews)`}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Smile className="w-3 h-3 text-text-dim" />
                            <span>Sentiment Index: <strong className="text-brand font-bold">{hl.sentimentScore == null ? 'Not measured' : `${Math.round(hl.sentimentScore * 100)}% POS`}</strong></span>
                          </p>
                        </div>
                      </div>
                    ); })}
                  </div>

                  {/* Dual Ingestion Actions */}
                  <div className="bg-brand/10 border border-brand/25 p-3 rounded-sm space-y-2.5">
                    <p className="text-[11px] font-sans text-text-secondary leading-relaxed">
                      Choose how to commit these discovered operating entities: ingest selected entities additively into your active pipeline, or purge legacy mock seeds completely.
                    </p>
                    {ingestFeedback && <p role="status" className="text-[11px] text-text-secondary">{ingestFeedback}</p>}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <button
                        onClick={handleIngestSelected}
                        disabled={ingesting || selectedIndices.size === 0}
                        className="w-full bg-card-dark border border-brand/40 text-brand hover:bg-brand/10 disabled:opacity-40 py-2.5 rounded-sm font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        {ingesting ? 'Adding Leads...' : `Ingest Selected (${selectedIndices.size}) Additively`}
                      </button>

                      <button
                        onClick={handlePurgeAndReplace}
                        disabled={replacing || harvestedLeads.length === 0}
                        className="w-full bg-brand text-black hover:bg-brand-dim disabled:opacity-40 py-2.5 rounded-sm font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 stroke-[2.5]" />
                        {replacing ? 'Purging & Replacing...' : 'Purge Mock Seeds & Commit Real Data'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Spreadsheet Integration & Export Center */}
        <div className="space-y-4 py-3 border-b border-border-dark/60">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-brand animate-pulse" />
              <h3 className="text-xs font-mono font-bold text-text-primary tracking-wider uppercase">
                Spreadsheet Integration & Share Exports (Excel / Sheets)
              </h3>
            </div>
            <button
              onClick={() => {
                setShowImportExport(!showImportExport);
                setImportMessage(null);
                setParsedLeads([]);
              }}
              className="text-xs font-semibold text-brand hover:text-text-primary underline-offset-4 hover:underline transition-colors"
            >
              {showImportExport ? 'Close' : 'OPEN SPREADSHEET CONSOLE [+]'}
            </button>
          </div>

          {showImportExport && (
            <div className="space-y-4 pt-2 border-t border-border-dark/60">
              <p className="text-[11px] text-text-secondary leading-relaxed font-sans">
                Quickly load large volumes of prospect leads from Excel or Google Sheets, or compile formatted daily CSV reports to share with bosses, clients, or contractors.
              </p>

              {/* Console Tabs */}
              <div className="grid grid-cols-2 gap-2 border-b border-border-dark/40 pb-2">
                <button
                  onClick={() => setImportMethod('paste')}
                  className={`py-1.5 text-xs font-mono font-bold uppercase border-b-2 transition-all ${
                    importMethod === 'paste' 
                      ? 'border-brand text-brand bg-brand/5' 
                      : 'border-transparent text-text-dim hover:text-text-secondary'
                  }`}
                >
                  Bulk Import (120+ Leads)
                </button>
                <button
                  onClick={() => setImportMethod('file')}
                  className={`py-1.5 text-xs font-mono font-bold uppercase border-b-2 transition-all ${
                    importMethod === 'file' 
                      ? 'border-brand text-brand bg-brand/5' 
                      : 'border-transparent text-text-dim hover:text-text-secondary'
                  }`}
                >
                  Daily Output & Export Center
                </button>
              </div>

              {/* BULK IMPORT CONSOLE */}
              {importMethod === 'paste' && (
                <div className="space-y-4">
                  <div className="bg-card-inner border border-border-dark/60 p-3 rounded-sm space-y-2">
                    <span className="text-[9px] font-mono uppercase tracking-widest text-text-dim block font-bold">
                      OPTION A: PASTE DIRECTLY FROM EXCEL / GOOGLE SHEETS
                    </span>
                    <p className="text-[11px] text-text-secondary">
                      Select rows inside your spreadsheet, press <kbd className="bg-card-dark px-1 py-0.5 rounded text-text-primary font-mono text-[10px]">Ctrl+C</kbd> (or Cmd+C), and paste them directly below. HAL will auto-map columns like Business Name, City, Phone, Email, Owner name, Niche, and Notes.
                    </p>
                    <textarea
                      value={pastedText}
                      onChange={(e) => {
                        setPastedText(e.target.value);
                        parseClipboardOrCSV(e.target.value);
                      }}
                      placeholder="Paste columns from your spreadsheet here...
Example:
My Plumbing Corp	Winnipeg	Plumbing Service	John Doe	john@myplumbing.com	204-555-0199	High urgency client
Next-Gen Waterproofing	Calgary	Waterproofing	Jane Smith	jane@nextgen.ca	403-555-1234	Looking for immediate leads"
                      rows={5}
                      className="w-full bg-card-dark border border-border-dark rounded-sm p-2 text-xs text-text-primary focus:outline-none focus:border-brand font-mono placeholder-text-dim"
                    />
                  </div>

                  <div className="bg-card-inner border border-border-dark/60 p-3 rounded-sm space-y-2">
                    <span className="text-[9px] font-mono uppercase tracking-widest text-text-dim block font-bold">
                      OPTION B: UPLOAD A CSV SPREADSHEET FILE
                    </span>
                    <div className="relative border-2 border-dashed border-border-dark hover:border-brand/40 transition-colors rounded-sm p-4 flex flex-col items-center justify-center cursor-pointer bg-card-dark/30">
                      <input
                        type="file"
                        accept=".csv"
                        onChange={handleFileChange}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <Upload className="w-6 h-6 text-text-dim mb-1.5" />
                      <p className="text-xs font-mono font-bold text-text-primary uppercase tracking-wider">Drag & drop or click to select CSV</p>
                      <p className="text-[10px] text-text-dim mt-0.5 font-sans">Requires comma or tab-separated structure</p>
                    </div>
                  </div>

                  {/* Feedback Message */}
                  {importMessage && (
                    <div className={`p-3 rounded-sm border text-xs leading-relaxed font-sans flex items-start gap-2 ${
                      importMessage.type === 'success' 
                        ? 'bg-green-500/10 border-green-500/20 text-green-400' 
                        : importMessage.type === 'error' 
                        ? 'bg-red-500/10 border-red-500/20 text-red-400' 
                        : 'bg-brand/10 border-brand/20 text-brand'
                    }`}>
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        {importMessage.text}
                      </div>
                    </div>
                  )}

                  {/* Parsed List Preview */}
                  {parsedLeads.length > 0 && (
                    <div className="space-y-3 pt-1 border-t border-border-dark/40">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-mono uppercase tracking-widest text-brand block font-bold">
                          Mapped Spreadsheet Rows Preview ({parsedLeads.length} parsed)
                        </span>
                        <button
                          onClick={() => {
                            setParsedLeads([]);
                            setPastedText('');
                            setImportMessage(null);
                          }}
                          className="text-[10px] font-mono text-red-400 hover:underline"
                        >
                          Clear Data
                        </button>
                      </div>

                      <div className="border border-border-dark/80 rounded-sm overflow-hidden bg-card-inner">
                        <div className="max-h-60 overflow-y-auto font-mono text-[10px]">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-card-dark border-b border-border-dark text-text-dim uppercase tracking-wider text-[8px] font-bold">
                                <th className="p-2 pl-3">Business Name</th>
                                <th className="p-2">City</th>
                                <th className="p-2">Niche Vertical</th>
                                <th className="p-2">Owner / Contact</th>
                                <th className="p-2">Email</th>
                                <th className="p-2">Phone</th>
                                <th className="p-2">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border-dark/60">
                              {parsedLeads.slice(0, 10).map((pl, idx) => (
                                <tr key={idx} className={`hover:bg-card-dark/25 transition-colors ${!pl.isValid ? 'bg-red-500/5 text-red-400' : 'text-text-secondary'}`}>
                                  <td className="p-2 pl-3 font-bold text-text-primary max-w-[150px] truncate">
                                    {!pl.isValid && <span className="text-red-400 font-bold mr-1">[!]</span>}
                                    {pl.businessName || 'Unnamed Business'}
                                  </td>
                                  <td className="p-2">{pl.city}</td>
                                  <td className="p-2">{pl.serviceType}</td>
                                  <td className="p-2 truncate max-w-[100px]">{pl.ownerName || '-'}</td>
                                  <td className="p-2 truncate max-w-[120px]">{pl.email || '-'}</td>
                                  <td className="p-2">{pl.phone || '-'}</td>
                                  <td className="p-2">
                                    <span className={`px-1 rounded-sm uppercase text-[8px] font-bold ${pl.isValid ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                                      {pl.isValid ? 'Valid' : 'Skip'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {parsedLeads.length > 10 && (
                            <p className="p-2 text-center text-[9px] text-text-dim border-t border-border-dark/40 bg-card-dark/20 italic">
                              Showing first 10 rows. There are {parsedLeads.length - 10} more rows mapped and ready for ingestion...
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={handleBulkImportSubmit}
                        disabled={importingLeads || parsedLeads.filter(l => l.isValid).length === 0}
                        className="w-full bg-brand text-black hover:bg-brand-dim disabled:opacity-40 py-2.5 rounded-sm font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                      >
                        <Layers className="w-3.5 h-3.5 stroke-[2.5]" />
                        {importingLeads ? 'Ingesting prospects...' : `INGEST & WRITE ${parsedLeads.filter(l => l.isValid).length} PROSPECTS TO SECURED LEDGER`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* DAILY REPORTS & EXPORT CENTER */}
              {importMethod === 'file' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-card-inner border border-border-dark/60 p-3 rounded-sm">
                    <div>
                      <label className="block text-[9px] font-mono text-text-dim uppercase tracking-wider mb-1 font-bold">
                        Dataset to Export
                      </label>
                      <select
                        aria-label="Dataset to export"
                        value={exportDataType}
                        onChange={(e: any) => setExportDataType(e.target.value)}
                        className="w-full bg-card-dark border border-border-dark rounded-sm p-2 text-xs text-text-secondary focus:outline-none focus:border-brand font-mono font-bold"
                      >
                        <option value="leads">Prospect Directory (Contact Ledger)</option>
                        <option value="events">Activity Log (Calls, Notes, Updates)</option>
                        <option value="revenue">Converted Deals & Closed Revenue Reports</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[9px] font-mono text-text-dim uppercase tracking-wider mb-1 font-bold">
                        Date Filter Range
                      </label>
                      <select
                        aria-label="Export date range"
                        value={exportDateFilter}
                        onChange={(e: any) => setExportDateFilter(e.target.value)}
                        className="w-full bg-card-dark border border-border-dark rounded-sm p-2 text-xs text-text-secondary focus:outline-none focus:border-brand font-mono font-bold"
                      >
                        <option value="today">Today's Records</option>
                        <option value="yesterday">Yesterday's Records</option>
                        <option value="week">Past 7 Days Output</option>
                        <option value="all">Full Ledger Directory (All-time)</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3 bg-brand/5 border border-brand/10 rounded-sm">
                    <p className="text-[11px] leading-relaxed text-text-secondary font-sans">
                      💡 <strong>Boss & Contractor Friendly</strong>: The compiled report exports decrypted, ready-to-use CSV logs. They can be dragged directly into Microsoft Excel, Google Sheets, or shared in Slack/Teams. The document matches dates and timestamps automatically.
                    </p>
                  </div>

                  <button
                    onClick={handleExportCSV}
                    disabled={exporting}
                    className="w-full bg-brand text-black hover:bg-brand-dim disabled:opacity-40 py-2.5 rounded-sm font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5 stroke-[2.5]" />
                    {exporting ? 'Compiling secure CSV report...' : 'COMPILE AND DOWNLOAD EXCEL-COMPATIBLE CSV'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* View Switcher Segments */}
        <div className="flex border-b border-border-dim/40 gap-4 mb-1">
          <button
            onClick={() => setViewMode('list')}
            className={`pb-2 text-xs font-mono font-bold uppercase border-b-2 tracking-wider transition-all cursor-pointer ${
              viewMode === 'list'
                ? 'border-brand text-brand'
                : 'border-transparent text-text-dim hover:text-text-secondary'
            }`}
          >
            🗂️ Ledger Directory List
          </button>
          <button
            onClick={() => setViewMode('map')}
            className={`pb-2 text-xs font-mono font-bold uppercase border-b-2 tracking-wider transition-all cursor-pointer ${
              viewMode === 'map'
                ? 'border-brand text-brand'
                : 'border-transparent text-text-dim hover:text-text-secondary'
            }`}
          >
            🗺️ Conquest Map View
          </button>
        </div>

        <div className="flex flex-col gap-3 py-3 border-y border-border-dark/60 min-w-0">
          <div className="relative w-full min-w-0">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-text-dim" />
            <input
              type="text"
              placeholder="Search by name, owner, or niche..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-w-0 bg-card-inner border border-border-dark rounded-sm pl-9 pr-4 py-2 text-xs text-text-primary focus:outline-none focus:border-brand font-sans placeholder-text-dim"
            />
          </div>

          <div className="leads-filter-actions grid grid-cols-2 sm:grid-cols-4 gap-2 w-full min-w-0">
            <select
              aria-label="Filter prospects by city"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="w-full min-w-0 truncate bg-card-inner border border-border-dark rounded-sm px-2 py-2 text-[11px] text-text-secondary focus:outline-none focus:border-brand font-mono font-bold"
            >
              <option value="all">ALL CITIES</option>
              {cities.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </select>

            <select
              aria-label="Filter prospects by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-w-0 truncate bg-card-inner border border-border-dark rounded-sm px-2 py-2 text-[11px] text-text-secondary focus:outline-none focus:border-brand font-mono font-bold"
            >
              <option value="all">ALL STATUSES</option>
              <option value="new">UNTOUCHED</option>
              <option value="contacted">FOLLOW UP</option>
              <option value="converted">CONVERTED</option>
              <option value="dead">DEAD</option>
            </select>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              aria-label="Add lead"
              title="Add a lead"
              className="w-full min-w-0 justify-center bg-brand text-black hover:bg-brand-dim px-2 py-2 rounded-sm font-mono text-[11px] flex items-center gap-1 font-bold uppercase tracking-normal transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3 stroke-[2.5]" /> Add
            </button>

            <button
              type="button"
              onClick={handleVerifyAllGrounding}
              disabled={verifyingAllGrounding}
              aria-label="Verify all leads"
              className="w-full min-w-0 justify-center bg-card-inner hover:bg-card-dark text-emerald-400 border border-emerald-500/30 px-2 py-2 rounded-sm font-mono text-[11px] flex items-center gap-1 font-bold uppercase tracking-normal transition-colors disabled:opacity-50 whitespace-nowrap"
              title="Run DNS and network verification for all leads"
            >
              {verifyingAllGrounding ? (
                <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
              ) : (
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
              )}
              {verifyingAllGrounding ? 'Checking…' : 'Verify'}
            </button>
          </div>
        </div>

        {groundingFeedback && (
          <div className="p-3 bg-card-dark border border-border-dark text-xs font-mono rounded-sm flex items-center justify-between text-text-secondary">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              {groundingFeedback}
            </span>
            <button
              onClick={() => setGroundingFeedback(null)}
              className="text-text-dim hover:text-text-primary px-2 py-0.5 rounded cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {viewMode === 'map' ? (
          <div className="py-2">
            <LeadMap 
              leads={mappedLeadsForMap} 
              center={mapCenter} 
              city={cityFilter === 'all' ? activeCity : cityFilter}
              onImportOsmPlace={handleImportOsmPlace}
              selectedLeadId={selectedLead?.id}
              onSelectLead={(leadId) => {
                const found = leads.find(l => l.id === leadId);
                if (found) setSelectedLead(found);
              }}
            />
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="py-10 text-left text-text-secondary text-sm">
            No prospects found matching selected filter criteria.
          </div>
        ) : (
          <div className="border-y border-border-dark/60 overflow-hidden">
            <div className="divide-y divide-border-dark/60">
              {filteredLeads.map((l) => {
                const isActive = selectedLead?.id === l.id;
                const isSyntheticLead = Boolean(
                  l.isSynthetic || 
                  l.sourceType === 'synthetic_fallback' || 
                  l.phone === '555-0192' || 
                  l.phone === '555-0100' ||
                  (l.notes && l.notes.includes('[SYNTHETIC FALLBACK]'))
                );
                return (
                  <div
                    key={l.id}
                    onClick={() => {
                      setSelectedLead(l);
                      setTimeout(() => {
                        if (window.innerWidth < 1280 && detailsRef.current) {
                          detailsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }, 50);
                    }}
                    className={`p-4 flex justify-between items-center cursor-pointer transition-all ${
                      isActive ? 'bg-brand-glow border-l-2 border-brand' : 'hover:bg-card-inner'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-text-primary text-sm font-sans">{l.businessName}</h4>
                        <span className="text-[9px] font-mono bg-card-dark text-text-secondary px-2 py-0.5 rounded-sm border border-border-dark font-bold uppercase tracking-wider">
                          {l.serviceType}
                        </span>
                        {l.verificationStatus === 'VERIFIED' ? (
                          <span className="text-[9px] font-mono bg-emerald-500/15 text-emerald-400 px-2 py-0.5 rounded-sm border border-emerald-500/30 font-bold uppercase tracking-wider flex items-center gap-1">
                            <ShieldCheck className="w-2.5 h-2.5 text-emerald-400" /> DNS GROUNDED
                          </span>
                        ) : isSyntheticLead || l.verificationStatus === 'FABRICATED_REJECTED' ? (
                          <span className="text-[9px] font-mono bg-rose-500/15 text-rose-400 px-2 py-0.5 rounded-sm border border-rose-500/40 font-bold uppercase tracking-wider flex items-center gap-1">
                            <AlertTriangle className="w-2.5 h-2.5 text-rose-400" /> FAIL-CLOSED QUARANTINE
                          </span>
                        ) : (
                          <span className="text-[9px] font-mono bg-amber-500/15 text-amber-400 px-2 py-0.5 rounded-sm border border-amber-500/30 font-bold uppercase tracking-wider flex items-center gap-1">
                            <AlertCircle className="w-2.5 h-2.5 text-amber-400" /> UNVERIFIED STAGING
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-text-secondary font-mono">
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3 text-text-dim" /> {l.city}</span>
                        <span className="text-border-dark select-none hidden sm:inline">•</span>
                        <span>SCORE: <strong className="text-brand font-bold">{l.urgencyScore == null ? '—' : l.urgencyScore}</strong></span>
                        <span className="text-border-dark select-none hidden sm:inline">•</span>
                        <span>EST. LTV: <strong className="text-text-primary font-bold">{l.predictedLtvUsd == null ? '—' : Number(l.predictedLtvUsd).toLocaleString()}</strong></span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      {/* Status pill */}
                      <span className={`text-[9px] font-mono font-bold px-2.5 py-0.5 rounded-sm uppercase tracking-wider ${
                        (l.status === 'converted' || l.status === 'closed_won') ? 'bg-brand-glow text-brand border border-brand/30' :
                        l.status === 'contacted' ? 'bg-brand-glow text-brand border border-brand/20' :
                        (l.status === 'dead' || l.status === 'closed_lost') ? 'bg-card-inner text-text-dim border border-border-dark' :
                        'bg-brand-glow text-brand border border-brand/30'
                      }`}>
                        {l.status === 'new' ? 'untouched' : l.status}
                      </span>
                      <ChevronRight className="w-4 h-4 text-text-dim" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Details / Activity Panel */}
      <div ref={detailsRef} className={`flex flex-col justify-between h-fit ${selectedLead ? 'min-h-[500px] border-t xl:border-t-0 xl:border-l border-border-dark/60 pt-4 xl:pt-0 xl:pl-5' : 'py-3'}`}>
        {selectedLead ? (() => {
          const isSelectedSynthetic = Boolean(
            selectedLead.isSynthetic || 
            selectedLead.sourceType === 'synthetic_fallback' || 
            selectedLead.phone === '555-0192' || 
            selectedLead.phone === '555-0100' ||
            (selectedLead.notes && selectedLead.notes.includes('[SYNTHETIC FALLBACK]'))
          );

          return (
            <div className="space-y-6">
              <div className="border-b border-border-dark pb-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-base font-bold text-text-primary mb-1 leading-normal font-sans">{selectedLead.businessName}</h3>
                    <p className="text-[10px] text-text-secondary uppercase font-mono tracking-widest font-bold">{selectedLead.serviceType}</p>
                  </div>
                  {isSelectedSynthetic ? (
                    <span className="text-[9px] font-mono bg-amber-500/15 text-amber-400 px-2 py-1 rounded-sm border border-amber-500/40 font-bold uppercase tracking-wider flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-amber-400" /> SYNTHETIC DEMO
                    </span>
                  ) : selectedLead.verificationStatus === 'VERIFIED' && selectedLead.dnsVerified ? (
                    <span className="text-[9px] font-mono bg-emerald-500/10 text-emerald-400 px-2 py-1 rounded-sm border border-emerald-500/20 font-bold uppercase tracking-wider">
                      GROUNDING PROBED
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono bg-amber-500/15 text-amber-400 px-2 py-1 rounded-sm border border-amber-500/30 font-bold uppercase tracking-wider">
                      UNVERIFIED STAGING
                    </span>
                  )}
                </div>
              </div>

              {isSelectedSynthetic && (
                <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs rounded-sm font-sans flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] uppercase font-bold tracking-wider text-amber-400">
                      ⚠️ Data Transparency: Synthetic Fallback Profile
                    </div>
                    <div className="text-[11px] leading-relaxed text-amber-200/90 font-sans">
                      This lead was generated by the fallback heuristic when AI model quota or offline mode triggered. Dummy phone numbers (<strong className="font-mono text-amber-300">555-0192</strong>) are simulated placeholders. <strong>Do not allocate paid ad or SMS outreach budget to this contact.</strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-3.5 text-xs text-text-secondary font-sans">
                <div className="flex items-center gap-3">
                  <User className="w-4 h-4 text-text-dim" />
                  <span>Owner: <strong className="text-text-primary">{selectedLead.ownerName || 'Unknown / Unspecified'}</strong></span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-text-dim" />
                  <span className="font-mono text-text-primary">{selectedLead.email || 'None provided'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-text-dim" />
                    <span className={`font-mono ${isSelectedSynthetic ? 'text-amber-400 font-bold' : 'text-text-primary'}`}>
                      {selectedLead.phone || 'None provided'}
                    </span>
                  </div>
                  {isSelectedSynthetic && (
                    <span className="text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      Dummy - Do Not Dial
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-text-dim" />
                  <span className="text-text-primary">Location: {selectedLead.city}</span>
                </div>
                <div className="bg-card-inner p-3 rounded-sm border border-border-dark/60 text-text-secondary leading-relaxed font-mono text-[11px] mt-2">
                  {selectedLead.notes || 'No profile notes captured.'}
                </div>
              </div>

              <button
                type="button"
                onClick={() => openHalAssistantWithContext({
                  title: 'Prospect review',
                  source: 'prospects',
                  prompt: [
                    'Review this prospect record and recommend the next sensible research or qualification step.',
                    'Use only the supplied record. Clearly distinguish verified facts from unverified staging data and estimates.',
                    'Analysis and recommendations only: do not contact the prospect, create a landing page, change the CRM record or create a task unless I explicitly ask later.',
                    `Business: ${selectedLead.businessName}`,
                    `City: ${selectedLead.city}`,
                    `Trade: ${selectedLead.serviceType}`,
                    `CRM status: ${selectedLead.status}`,
                    `Verification: ${selectedLead.verificationStatus || 'not recorded'}`,
                    `DNS verified: ${selectedLead.dnsVerified ? 'yes' : 'no'}`,
                    `Website: ${selectedLead.websiteUrl || 'not recorded'}`,
                    `Notes: ${redactAssistantContactDetails(selectedLead.notes || 'none recorded').slice(0, 2000)}`,
                  ].join('\n'),
                })}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-sm border border-accent/40 bg-accent/10 text-accent hover:bg-accent/15 text-xs font-mono font-bold uppercase tracking-wider"
                title="Review this prospect with HAL. No outreach or CRM changes will be made."
              >
                <Sparkles className="w-3.5 h-3.5" /> Ask HAL about this prospect
              </button>

              {onPrepareOutreach && (
                <button
                  type="button"
                  onClick={() => onPrepareOutreach(selectedLead)}
                  className="w-full px-3 py-2 rounded-sm border border-accent/40 bg-accent/10 text-accent hover:bg-accent/15 text-xs font-mono font-bold uppercase tracking-wider"
                  title="Open this prospect in Engage with a draft addressed to them. Nothing is sent."
                >
                  <Send className="inline-block w-3.5 h-3.5 mr-2" />
                  Prepare outreach draft
                </button>
              )}

              {onCreateLandingPage && (
                <button
                  type="button"
                  disabled={selectedLead.verificationStatus !== 'VERIFIED' || !selectedLead.dnsVerified || !selectedIdentityConfirmed || isSelectedSynthetic}
                  onClick={() => onCreateLandingPage(selectedLead)}
                  title={selectedLead.verificationStatus === 'VERIFIED' && selectedLead.dnsVerified && selectedIdentityConfirmed && !isSelectedSynthetic
                    ? 'Create a private landing-page draft from this human-confirmed prospect'
                    : 'Run live grounding and explicitly confirm the business identity before creating a lead-grounded page'}
                  className="w-full px-3 py-2 rounded-sm border border-brand/40 bg-brand/10 text-brand hover:bg-brand/15 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-mono font-bold uppercase tracking-wider"
                >
                  {selectedLead.verificationStatus === 'VERIFIED' && selectedLead.dnsVerified && selectedIdentityConfirmed && !isSelectedSynthetic
                    ? 'Create Landing Page Draft'
                    : 'Verify & Confirm Identity First'}
                </button>
              )}

              {/* Fail-Closed Network Grounding & DNS Audit Panel */}
              <div className="border-t border-border-dark/60 pt-4 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-text-dim block font-bold">
                    Network Grounding & Fail-Closed Gate
                  </span>
                  <button
                    onClick={() => handleProbeGrounding(selectedLead.id)}
                    disabled={probingGroundingId === selectedLead.id}
                    className="text-[10px] font-mono font-bold px-2 py-1 rounded bg-card-inner hover:bg-card-dark text-text-primary border border-border-dark flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {probingGroundingId === selectedLead.id ? (
                      <Loader2 className="w-3 h-3 animate-spin text-brand" />
                    ) : (
                      <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    )}
                    {probingGroundingId === selectedLead.id ? 'Probing...' : 'Probe Live Grounding'}
                  </button>
                </div>

                <div className="bg-card-inner p-3 rounded-sm border border-border-dark/60 space-y-2.5 font-mono text-[11px]">
                  <div className="flex justify-between items-center">
                    <span className="text-text-secondary">Grounding State:</span>
                    {selectedLead.verificationStatus === 'VERIFIED' ? (
                      <span className="text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-sm font-bold text-[9px] uppercase border border-emerald-500/30 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-400" /> VERIFIED GROUND TRUTH
                      </span>
                    ) : isSelectedSynthetic || selectedLead.verificationStatus === 'FABRICATED_REJECTED' ? (
                      <span className="text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded-sm font-bold text-[9px] uppercase border border-rose-500/30 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-rose-400" /> FAIL-CLOSED QUARANTINED
                      </span>
                    ) : (
                      <span className="text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-sm font-bold text-[9px] uppercase border border-amber-500/30 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 text-amber-400" /> UNVERIFIED STAGING
                      </span>
                    )}
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-text-secondary">DNS A/AAAA Record:</span>
                    <span className={`font-bold text-[10px] ${selectedLead.dnsVerified ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {selectedLead.dnsVerified ? 'RESOLVED (Network Verified)' : 'UNRESOLVED / PENDING PROBE'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-text-secondary">Fail-Closed Outreach Gate:</span>
                    {selectedLead.verificationStatus === 'VERIFIED' ? (
                      <span className="text-emerald-400 font-bold text-[10px]">
                        AUTHORIZED FOR AUTONOMOUS DISPATCH
                      </span>
                    ) : (
                      <span className="text-rose-400 font-bold text-[10px]">
                        BLOCKED (Requires Verified Ground Truth)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Human identity confirmation: technical reachability is not proof of ownership. */}
              <div className="border-t border-border-dark/60 pt-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-text-dim font-bold">
                    Business Identity
                  </span>
                  {selectedIdentityConfirmed ? (
                    <span className="text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-sm font-bold text-[9px] uppercase border border-emerald-500/30">
                      HUMAN CONFIRMED
                    </span>
                  ) : (
                    <span className="text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-sm font-bold text-[9px] uppercase border border-amber-500/30">
                      NOT CONFIRMED
                    </span>
                  )}
                </div>

                {selectedIdentityConfirmed ? (
                  <div className="bg-card-inner p-3 rounded-sm border border-border-dark/60 space-y-2 font-mono text-[11px]">
                    <p className="text-emerald-300">An authorized workspace user recorded a human identity review.</p>
                    {selectedLead.groundingEvidence?.identityConfirmation?.sourceUrl && (
                      <a
                        href={selectedLead.groundingEvidence.identityConfirmation.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand hover:underline break-all"
                      >
                        Review source
                      </a>
                    )}
                    {selectedLead.groundingEvidence?.identityConfirmation?.confirmedAt && (
                      <p className="text-text-tertiary">
                        Confirmed {new Date(selectedLead.groundingEvidence.identityConfirmation.confirmedAt).toLocaleString()}
                      </p>
                    )}
                    {selectedLead.groundingEvidence?.identityConfirmation?.notes && (
                      <p className="text-text-secondary leading-relaxed">
                        {selectedLead.groundingEvidence.identityConfirmation.notes}
                      </p>
                    )}
                    <p className="text-text-tertiary">
                      This confirmation is bound to the current business name, owner, location, website and contact details.
                    </p>
                  </div>
                ) : (
                  <div className="bg-card-inner p-3 rounded-sm border border-border-dark/60 space-y-3">
                    <p className="text-xs text-text-secondary leading-relaxed">
                      DNS, website reachability and phone-format checks do not prove that these details belong to this business.
                      Review a public source and record your confirmation before outreach or lead-grounded publishing.
                    </p>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">Public source URL</span>
                      <input
                        type="url"
                        value={identitySourceUrl}
                        onChange={(event) => setIdentitySourceUrl(event.target.value)}
                        placeholder="https://business.example/about"
                        maxLength={2048}
                        className="w-full bg-bg-base border border-border-dark rounded-sm px-3 py-2 text-xs text-text-primary outline-none focus:border-brand"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary">What did you verify?</span>
                      <textarea
                        value={identityReviewNotes}
                        onChange={(event) => setIdentityReviewNotes(event.target.value)}
                        placeholder="Describe how the source matches the business name and contact details."
                        maxLength={1000}
                        rows={3}
                        className="w-full resize-y bg-bg-base border border-border-dark rounded-sm px-3 py-2 text-xs text-text-primary outline-none focus:border-brand"
                      />
                    </label>
                    {!canConfirmSelectedIdentity && (
                      <p className="text-[11px] text-amber-300">
                        Run a successful live network probe first. DNS, HTTP and phone checks must all pass.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleConfirmIdentity}
                      disabled={!canConfirmSelectedIdentity || confirmingIdentityId === selectedLead.id ||
                        !/^https?:\/\//i.test(identitySourceUrl.trim()) || identityReviewNotes.trim().length < 10}
                      className="w-full px-3 py-2 rounded-sm border border-brand/40 bg-brand/10 text-brand hover:bg-brand/15 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-mono font-bold uppercase tracking-wider"
                    >
                      {confirmingIdentityId === selectedLead.id ? 'Recording confirmation…' : 'Confirm business identity'}
                    </button>
                  </div>
                )}
              </div>

            {/* Phase 2: Sourced Intelligence Audit Metrics */}
            {selectedLead.websiteUrl && (
              <div className="border-t border-border-dark/60 pt-4 space-y-4">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-text-dim block font-bold mb-2">Website & SEO Audit</span>
                  <div className="bg-card-inner p-3 rounded-sm border border-border-dark/60 space-y-2.5 font-mono text-[11px]">
                    <div className="flex justify-between items-center">
                      <span className="text-text-secondary">Website URL:</span>
                      <a href={selectedLead.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline flex items-center gap-1 font-bold">
                        <Globe className="w-3 h-3" /> Visit Site
                      </a>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-text-secondary">SSL Certificate:</span>
                      <span className="flex items-center gap-1">
                        {selectedLead.sslStatus == null ? (
                          <span className="text-text-tertiary bg-bg-subtle px-1.5 py-0.5 rounded-sm font-bold uppercase tracking-wider text-[9px]">NOT MEASURED</span>
                        ) : selectedLead.sslStatus === 'secured' ? (
                          <span className="text-green-400 bg-green-500/10 px-1.5 py-0.5 rounded-sm font-bold uppercase tracking-wider text-[9px] flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> SECURED
                          </span>
                        ) : (
                          <span className="text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded-sm font-bold uppercase tracking-wider text-[9px] flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" /> UNSECURED
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-text-secondary">Technical SEO:</span>
                        <span className={`font-bold ${selectedLead.seoScore == null ? 'text-text-tertiary' : selectedLead.seoScore >= 75 ? 'text-green-400' : selectedLead.seoScore >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                          {selectedLead.seoScore == null ? 'Not measured' : `${selectedLead.seoScore}/100`}
                        </span>
                      </div>
                      {selectedLead.seoScore != null && (
                        <div className="w-full bg-card-dark h-1.5 rounded-full overflow-hidden border border-border-dark/40">
                          <div
                            className={`h-full rounded-full ${selectedLead.seoScore >= 75 ? 'bg-green-400' : selectedLead.seoScore >= 50 ? 'bg-yellow-400' : 'bg-red-400'}`}
                            style={{ width: `${Math.max(0, Math.min(100, selectedLead.seoScore))}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-text-secondary">Page Performance:</span>
                        <span className={`font-bold ${selectedLead.performanceScore == null ? 'text-text-tertiary' : selectedLead.performanceScore >= 75 ? 'text-green-400' : selectedLead.performanceScore >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                          {selectedLead.performanceScore == null ? 'Not measured' : `${selectedLead.performanceScore}/100`}
                        </span>
                      </div>
                      {selectedLead.performanceScore != null && (
                        <div className="w-full bg-card-dark h-1.5 rounded-full overflow-hidden border border-border-dark/40">
                          <div
                            className={`h-full rounded-full ${selectedLead.performanceScore >= 75 ? 'bg-green-400' : selectedLead.performanceScore >= 50 ? 'bg-yellow-400' : 'bg-red-400'}`}
                            style={{ width: `${Math.max(0, Math.min(100, selectedLead.performanceScore))}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-text-dim block font-bold mb-2">Reputation Intelligence</span>
                  <div className="bg-card-inner p-3 rounded-sm border border-border-dark/60 space-y-2.5 font-mono text-[11px]">
                    <div className="flex justify-between items-center">
                      <span className="text-text-secondary">Google Business Rating:</span>
                      <span className="flex items-center gap-1 text-text-primary font-bold font-sans">
                        <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
{selectedLead.googleRating == null || selectedLead.reviewCount == null ? 'Review data not measured' : `${selectedLead.googleRating} (${selectedLead.reviewCount} reviews)`}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-text-secondary">Customer Sentiment:</span>
                        <span className="text-brand font-bold">{selectedLead.sentimentScore == null ? 'Not measured' : `${Math.round(selectedLead.sentimentScore * 100)}% POSITIVE`}</span>
                      </div>
                      <div className="w-full bg-card-dark h-1.5 rounded-full overflow-hidden border border-border-dark/40">
                        <div 
                          className="h-full bg-brand rounded-full"
                          style={{ width: selectedLead.sentimentScore == null ? '0%' : `${Math.max(0, Math.min(100, selectedLead.sentimentScore * 100))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-text-dim block font-bold mb-2">Communication & Outreach Angle</span>
                  <div className="bg-brand-glow p-3 rounded-sm border border-brand/20 text-[11px] font-mono text-text-primary leading-relaxed">
                    {selectedLead.outreachStrategy}
                  </div>
                </div>
              </div>
            )}

            {/* Operations buttons */}
            <div className="flex flex-col gap-2 border-t border-border-dark/60 pt-4 mt-2">
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => {
                    setReportLeadTarget(selectedLead);
                    setShowContractModal(true);
                  }}
                  className="bg-positive/15 text-positive border border-positive/40 hover:bg-positive/25 py-2 px-2 rounded-sm text-[11px] font-mono font-bold flex items-center justify-center gap-1 uppercase tracking-wider transition-colors cursor-pointer"
                  title="Generate Statement of Work & Retainer Agreement"
                >
                  <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">AGREEMENT</span>
                </button>
                <button
                  onClick={() => {
                    setReportLeadTarget(selectedLead);
                    setShowReportModal(true);
                  }}
                  className="bg-brand/10 text-brand border border-brand/30 hover:bg-brand/20 py-2 px-2 rounded-sm text-[11px] font-mono font-bold flex items-center justify-center gap-1 uppercase tracking-wider transition-colors cursor-pointer"
                  title="Generate white-label PDF pitch deck"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">DECK</span>
                </button>
                <button
                  onClick={() => {
                    const url = `${window.location.origin}/?audit=${selectedLead.id}`;
                    navigator.clipboard.writeText(url);
                    setCopiedAuditId(selectedLead.id);
                    setTimeout(() => setCopiedAuditId(null), 3000);
                  }}
                  className="bg-accent/15 text-accent border border-accent/40 hover:bg-accent/25 py-2 px-2 rounded-sm text-[11px] font-mono font-bold flex items-center justify-center gap-1 uppercase tracking-wider transition-colors cursor-pointer"
                  title="Copy client-facing audit page link with interactive calculator & booking"
                >
                  {copiedAuditId === selectedLead.id ? <Check className="w-3.5 h-3.5 text-positive shrink-0" /> : <Share2 className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{copiedAuditId === selectedLead.id ? 'COPIED!' : 'AUDIT'}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {selectedLead.status === 'new' && (
                  <button
                    onClick={() => requestLeadStatusChange(selectedLead, 'contacted')}
                    className="flex-1 bg-card-highlight text-text-secondary hover:text-text-primary py-1.5 px-3 rounded-sm text-xs font-mono border border-border-dark font-bold uppercase tracking-wider transition-colors"
                  >Mark Contacted</button>
                )}
                {selectedLead.status === 'contacted' && (
                  <button
                    onClick={() => requestLeadStatusChange(selectedLead, 'qualified')}
                    className="flex-1 bg-card-highlight text-text-secondary hover:text-text-primary py-1.5 px-3 rounded-sm text-xs font-mono border border-border-dark font-bold uppercase tracking-wider transition-colors"
                  >Mark Qualified</button>
                )}
                {selectedLead.status === 'qualified' && (
                  <button
                    onClick={() => requestLeadStatusChange(selectedLead, 'proposal')}
                    className="flex-1 bg-card-highlight text-text-secondary hover:text-text-primary py-1.5 px-3 rounded-sm text-xs font-mono border border-border-dark font-bold uppercase tracking-wider transition-colors"
                  >Move to Proposal</button>
                )}
                {selectedLead.status === 'proposal' && (
                  <button
                    onClick={() => { setRevenueError(null); setShowRevenueModal(true); }}
                    className="flex-1 bg-brand text-black hover:bg-brand-dim py-1.5 px-3 rounded-sm text-xs font-mono font-bold flex items-center justify-center gap-1 uppercase tracking-wider transition-colors"
                  ><DollarSign className="w-3.5 h-3.5 stroke-[2.5]" /> Close Deal</button>
                )}
                {['new', 'contacted', 'qualified', 'proposal'].includes(selectedLead.status) && (
                  <button
                    onClick={() => requestLeadStatusChange(selectedLead, 'dead')}
                    className="bg-card-inner text-text-dim hover:text-red-400 py-1.5 px-3 rounded-sm text-xs font-mono border border-border-dark font-bold uppercase tracking-wider transition-colors"
                  >Mark Lost</button>
                )}
                {selectedLead.status === 'closed_won' && <span className="text-[10px] font-mono text-positive uppercase tracking-wider self-center">Closed won · revenue recorded</span>}
                {selectedLead.status === 'closed_lost' && <span className="text-[10px] font-mono text-text-dim uppercase tracking-wider self-center">Closed lost</span>}
              </div>
            </div>

            {/* Activity History */}
            <div className="border-t border-border-dark/60 pt-4 space-y-4">
              <span className="text-[10px] font-mono uppercase tracking-widest text-text-dim block font-bold">Activity Log</span>

              {events.length === 0 ? (
                <p className="text-[11px] font-mono text-text-dim uppercase tracking-wider">No operations logged for this contact profile.</p>
              ) : (
                <div className="space-y-3 max-h-[160px] overflow-y-auto pr-1">
                  {events.map(ev => (
                    <div key={ev.id} className="text-xs bg-card-inner p-2.5 rounded-sm border border-border-dark/40 space-y-1">
                      <div className="flex justify-between items-center text-[9px] font-mono text-text-dim">
                        <span className="uppercase font-bold tracking-wide text-brand">{ev.type}</span>
                        <span className="font-bold">{new Date(ev.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p className="text-text-secondary font-sans leading-relaxed text-[11px]">{ev.notes}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Add activity comment */}
              <form onSubmit={handleAddEvent} className="space-y-2 pt-2">
                <textarea
                  placeholder="Record call summary, message notes..."
                  value={newEventNotes}
                  onChange={(e) => setNewEventNotes(e.target.value)}
                  className="w-full bg-card-inner border border-border-dark rounded-sm p-2 text-xs text-text-primary focus:outline-none focus:border-brand font-sans h-14 resize-none placeholder-text-dim"
                />
                <div className="flex justify-between items-center">
                  <select
                    aria-label="Activity type"
                    value={newEventType}
                    onChange={(e) => setNewEventType(e.target.value)}
                    className="bg-card-inner border border-border-dark rounded-sm px-2 py-1 text-[10px] font-mono text-text-secondary font-bold focus:outline-none focus:border-brand"
                  >
                    <option value="comment">COMMENT</option>
                    <option value="call">CALL</option>
                    <option value="email_sent">EMAIL SENT</option>
                    <option value="meeting">MEETING</option>
                  </select>
                  <button
                    type="submit"
                    className="bg-card-highlight text-text-secondary hover:text-text-primary border border-border-dark px-3 py-1 rounded-sm text-[10px] font-mono font-bold uppercase tracking-wider transition-colors"
                  >
                    Add Entry
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })() : (
          <div className="flex-1 flex flex-col items-start justify-center text-left py-12 text-text-secondary space-y-3">
            <MessageSquare className="w-6 h-6 text-border-dark" />
            <p className="font-sans text-sm max-w-[280px] leading-relaxed">Select a prospect to view operational details and activity.</p>
          </div>
        )}
      </div>

      {/* CREATE LEAD MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 z-[9999]" style={{ isolation: 'isolate' }}>
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card-dark border border-border-dark rounded-sm max-w-lg w-full p-6 space-y-4 shadow-2xl relative z-10"
          >
            <div className="flex justify-between items-center border-b border-border-dark pb-3">
              <h3 className="text-xs font-mono font-bold text-text-primary tracking-widest flex items-center gap-2 uppercase">
                <Sparkles className="w-4 h-4 text-brand" /> Capture Prospect Metadata
              </h3>
              <button 
                onClick={() => setShowCreateModal(false)}
                className="text-text-dim hover:text-text-primary font-mono text-xs font-bold"
              >
                CLOSE [X]
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="space-y-4 font-sans text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Business Name *</label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={`e.g., Apex ${activeCity} ${activeNiche}`}
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-primary placeholder-text-dim"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Owner Name</label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g., Brett Johnson"
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-primary placeholder-text-dim"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Service Type *</label>
                  <input
                    type="text"
                    required
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    placeholder={`e.g., ${activeNiche}`}
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-primary placeholder-text-dim"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g., info@kingstree.ca"
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-primary placeholder-text-dim"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Phone Number</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter phone number"
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-primary placeholder-text-dim"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Operating City *</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Winnipeg"
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-primary placeholder-text-dim"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Internal Notes</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Capture initial audit observations, ad coverage gaps..."
                    className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-primary h-20 resize-none placeholder-text-dim font-mono text-[11px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-brand text-black font-bold hover:bg-brand-dim py-2.5 rounded-sm font-mono text-xs uppercase tracking-wider transition-colors"
              >
                Save New Lead Profile
              </button>
            </form>
          </motion.div>
        </div>
      )}

      {/* EVIDENCE REQUIRED FOR A CRM STAGE CHANGE */}
      {pendingStageChange && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[10000]" role="presentation">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card-dark border border-border-dark rounded-sm max-w-md w-full p-5 space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stage-change-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="stage-change-title" className="text-sm font-semibold text-text-primary">Record why this stage changed</h3>
                <p className="mt-1 text-xs text-text-secondary">
                  {pendingStageChange.lead.businessName}: {pendingStageChange.lead.status} → {pendingStageChange.status}
                </p>
              </div>
              <button type="button" onClick={() => setPendingStageChange(null)} className="text-text-dim hover:text-text-primary" aria-label="Close stage change">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-secondary">
              Add the observed action or decision. This note is saved with the CRM history; do not record an outreach, sale or payment that has not happened.
            </p>
            {stageChangeError && <p role="alert" className="text-xs text-red-400">{stageChangeError}</p>}
            <form onSubmit={handleStageChangeSubmit} className="space-y-3">
              <label className="block text-xs text-text-secondary">
                Evidence note
                <textarea
                  autoFocus
                  required
                  minLength={16}
                  maxLength={2000}
                  rows={4}
                  value={stageEvidenceNote}
                  onChange={event => setStageEvidenceNote(event.target.value)}
                  placeholder="Record what happened, when, and the evidence supporting this decision."
                  className="mt-1 w-full bg-card-inner border border-border-dark rounded-sm p-3 text-sm text-text-primary resize-y focus:outline-none focus:border-brand"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPendingStageChange(null)} disabled={stageChangeSaving} className="px-3 py-2 text-xs text-text-secondary hover:text-text-primary">
                  Cancel
                </button>
                <button type="submit" disabled={stageChangeSaving || stageEvidenceNote.trim().length < 16} className="px-3 py-2 bg-brand text-black text-xs font-semibold disabled:opacity-50">
                  {stageChangeSaving ? 'Saving…' : 'Save stage change'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* REVENUE CONVERSION MODAL */}
      {showRevenueModal && selectedLead && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 z-[9999]" style={{ isolation: 'isolate' }}>
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card-dark border border-border-dark rounded-sm max-w-sm w-full p-6 space-y-4 shadow-2xl relative z-10"
          >
            <div className="flex justify-between items-center border-b border-border-dark pb-3">
              <h3 className="text-xs font-mono font-bold text-text-primary uppercase tracking-widest">
                Record Closed Conversion
              </h3>
              <button 
                onClick={() => setShowRevenueModal(false)}
                className="text-text-dim hover:text-text-primary font-mono text-xs font-bold"
              >
                [X]
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-normal">
              Record real transactional revenue realized on lead conversion for <strong>{selectedLead.businessName}</strong>. This updates status to Converted and calibrates LTV multiplier.
            </p>

            {revenueError && <p role="alert" className="text-[11px] text-red-400 border border-red-400/30 bg-red-400/5 rounded-sm p-2">{revenueError}</p>}
            <form onSubmit={handleRecordRevenue} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Conversion Revenue (USD) *</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-text-dim font-mono text-xs">$</span>
                  <input
                    type="number"
                    required
                    value={revenueAmount}
                    onChange={(e) => setRevenueAmount(e.target.value)}
                    placeholder="3500"
                    className="w-full bg-card-inner border border-border-dark rounded-sm py-2 pl-7 pr-3 focus:outline-none focus:border-brand text-text-primary font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-text-secondary uppercase tracking-wider mb-1 font-bold">Fulfillment Channel</label>
                <select
                  value={revenueSource}
                  onChange={(e) => setRevenueSource(e.target.value)}
                  className="w-full bg-card-inner border border-border-dark rounded-sm p-2 focus:outline-none focus:border-brand text-text-secondary font-mono font-bold"
                >
                  <option value="manual_entry">MANUAL LEDGER ENTRY</option>
                  <option value="invoice_sync">INVOICE SYNCHRONIZATION</option>
                  <option value="stripe_webhook">STRIPE AUTOMATED WEBHOOK</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full bg-brand text-black font-bold hover:bg-brand-dim py-2 rounded-sm font-mono text-xs uppercase tracking-wider transition-colors"
              >
                Record Transactional Conversion
              </button>
            </form>
          </motion.div>
        </div>
      )}

      {/* White Label Pitch Deck & Audit Report Modal */}
      {showReportModal && (
        <WhiteLabelReportModal
          isOpen={showReportModal}
          lead={reportLeadTarget}
          onClose={() => {
            setShowReportModal(false);
            setReportLeadTarget(null);
          }}
        />
      )}

      {/* Statement of Work Agreement Modal */}
      {showContractModal && (
        <ContractModal
          isOpen={showContractModal}
          lead={reportLeadTarget}
          onClose={() => {
            setShowContractModal(false);
            setReportLeadTarget(null);
          }}
        />
      )}
    </div>
  </div>
);
}
