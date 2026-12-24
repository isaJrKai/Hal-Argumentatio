import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  TrendingUp, 
  BarChart3, 
  Settings, 
  Activity, 
  LogOut, 
  Sparkles, 
  Play, 
  Bell, 
  Check, 
  X,
  Menu,
  FileText,
  Briefcase,
  Cpu,
  Map,
  Search,
  Compass,
  Shield,
  Flame,
  Sun,
  Moon,
  Paintbrush,
  BookOpen,
  Share2,
  Network,
  Download,
  Laptop,
  Monitor,
  Smartphone,
  ArrowUpRight,
  DollarSign,
  Zap,
  Wrench,
  Mail,
  Globe,
  FileCheck,
  FileCheck2,
  Building2,
  Calculator,
  Layout,
  Bot,
  MessageSquare,
  LineChart,
  ListTodo,
  RefreshCw,
  Send
} from 'lucide-react';

const AuthPage = lazy(() => import('./components/AuthPage'));
const AdminConsolePanel = lazy(() => import('./components/AdminConsolePanel'));
const OverviewPanel = lazy(() => import('./components/OverviewPanel'));
const WorkLedgerPanel = lazy(() => import('./components/WorkLedgerPanel'));
const WorkQueuePanel = lazy(() => import('./components/WorkQueuePanel'));
const StaffPanel = lazy(() => import('./components/StaffPanel'));
const LeadsPanel = lazy(() => import('./components/LeadsPanel'));
const BoardPanel = lazy(() => import('./components/BoardPanel'));
const CampaignsPanel = lazy(() => import('./components/CampaignsPanel'));
const IntelligencePanel = lazy(() => import('./components/IntelligencePanel'));
const HalOpsPanel = lazy(() => import('./components/HalOpsPanel'));
const SettingsPanel = lazy(() => import('./components/SettingsPanel'));
const MissionsPanel = lazy(() => import('./components/MissionsPanel'));
const ToolsPanel = lazy(() => import('./components/ToolsPanel'));
const CommandPalette = lazy(() => import('./components/CommandPalette'));
const GuidedTour = lazy(() => import('./components/GuidedTour'));
const HalOperatingManualPanel = lazy(() => import('./components/HalOperatingManualPanel'));
const GoogleDrivePanel = lazy(() => import('./components/GoogleDrivePanel'));
const ConnectorsPanel = lazy(() => import('./components/ConnectorsPanel'));
const NeuralPanel = lazy(() => import('./components/NeuralPanel'));
const DebriefModule = lazy(() => import('./components/DebriefModule'));
const SystemHealthPanel = lazy(() => import('./components/SystemHealthPanel'));
const MapPanel = lazy(() => import('./components/MapPanelWithProvider'));
const PublicAuditPage = lazy(() => import('./components/PublicAuditPage'));
const DeliveryHub = lazy(() => import('./components/DeliveryHub'));
const PublicPortalPage = lazy(() => import('./components/PublicPortalPage'));
const FinancialsPanel = lazy(() => import('./components/FinancialsPanel'));
const NotificationsPanel = lazy(() => import('./components/NotificationsPanel'));
const RevenueIntelligenceView = lazy(() => import('./components/RevenueIntelligenceView'));
const HalLoopOperationsView = lazy(() => import('./components/HalLoopOperationsView'));
const HermesLabPanel = lazy(() => import('./components/HermesLabPanel'));
const BlueprintViewerPanel = lazy(() => import('./components/BlueprintViewerPanel').then(module => ({ default: module.BlueprintViewerPanel })));
import { ErrorBoundary } from './components/ErrorBoundary';
import { parseCachedContractor, safeStorageGet, safeStorageSet, safeStorageRemove } from './lib/sessionStorage';
import { readApiResponse } from './lib/apiResponse';

// 4-Zone Workstation Shell & Tools
import { InspectorProvider } from './context/InspectorContext';
const TopTelemetryBar = lazy(() => import('./components/TopTelemetryBar').then(module => ({ default: module.TopTelemetryBar })));
const RightInspector = lazy(() => import('./components/RightInspector').then(module => ({ default: module.RightInspector })));
const EmailDesignerPanel = lazy(() => import('./components/EmailDesignerPanel').then(module => ({ default: module.EmailDesignerPanel })));
const LandingPageStudioPanel = lazy(() => import('./components/LandingPageStudioPanel').then(module => ({ default: module.LandingPageStudioPanel })));
const FormBuilderPanel = lazy(() => import('./components/FormBuilderPanel').then(module => ({ default: module.FormBuilderPanel })));
const ContractsStudioPanel = lazy(() => import('./components/ContractsStudioPanel').then(module => ({ default: module.ContractsStudioPanel })));
const WhiteLabelReportsStudioPanel = lazy(() => import('./components/WhiteLabelReportsStudioPanel').then(module => ({ default: module.WhiteLabelReportsStudioPanel })));
const DocumentStudioPanel = lazy(() => import('./components/DocumentStudioPanel').then(module => ({ default: module.DocumentStudioPanel })));
const CalculatorsSection = lazy(() => import('./components/CalculatorsSection'));
const ChatBotPanel = lazy(() => import('./components/ChatBotPanel').then(module => ({ default: module.ChatBotPanel })));
const UnifiedCommunicationsHub = lazy(() => import('./components/UnifiedCommunicationsHub').then(module => ({ default: module.UnifiedCommunicationsHub })));

import { useBusinessContext } from './context/BusinessContext';
import { apiFetch } from './lib/apiClient';
import { getInitialWorkspaceTab, getNavigationGroups, getPrimaryNavigationGroups, getWorkspaceTabFromUrl, syncWorkspaceTabToUrl } from './app/navigation';
import { MobileBottomNavigation, WorkspaceHeader } from './components/ui/WorkspaceChrome';

import { 
  Lead, 
  Campaign, 
  Revenue, 
  Forecast, 
  LearningInsight, 
  Recommendation, 
  SchedulerJob, 
  Notification,
  Contractor 
} from './types';

function readLocalStorage(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : safeStorageGet(window.localStorage, key);
  } catch {
    return null;
  }
}

function writeLocalStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') safeStorageSet(window.localStorage, key, value);
  } catch {
    // Browser storage is optional; session and UI actions must remain usable without it.
  }
}

function removeLocalStorage(key: string): void {
  try {
    if (typeof window !== 'undefined') safeStorageRemove(window.localStorage, key);
  } catch {
    // Ignore storage restrictions; in-memory state is cleared separately.
  }
}

export default function App() {
  const { 
    activeCity, 
    activeNiche, 
    supportedCities, 
    supportedNiches, 
    setActiveCity, 
    setActiveNiche 
  } = useBusinessContext();

  // Explicit UI review mode: append ?review=1 to inspect the workspace without signing in.
  // This never creates a session or grants backend/API access.
  const [reviewMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('review') === '1';
  });

  // Authentication State
  const [token, setToken] = useState<string | null>(() => {
    if (reviewMode) return null;
    return readLocalStorage('halbiz_auth_token') || readLocalStorage('token');
  });
  const [contractor, setContractor] = useState<Contractor | null>(() => {
    if (reviewMode) {
      return { id: 'review-mode', email: 'review@halbiz.local', name: 'Workspace Preview', role: 'user' };
    }
    const saved = readLocalStorage('halbiz_auth_contractor');
    return parseCachedContractor(saved);
  });

  // Session rehydration follows the active token and cancels stale validation.
  useEffect(() => {
    // Review mode is deliberately unauthenticated and must not rehydrate a real saved session.
    if (reviewMode || !token) return;

    const controller = new AbortController();
    let isCurrent = true;

    apiFetch('/api/auth/me', {
      headers: { 'Authorization': `Bearer ${token}` },
      signal: controller.signal
    })
      .then(res => {
        if (!isCurrent) return null;
        if (res.status === 401 || res.status === 403) {
          // Clear only the session this effect validated. A newer token/session
          // causes cleanup first, so an old response cannot log it out.
          removeLocalStorage('halbiz_auth_token');
          removeLocalStorage('token');
          removeLocalStorage('halbiz_auth_contractor');
          setToken(null);
          setContractor(null);
          return null;
        }
        if (!res.ok) throw new Error(`Session verification failed (HTTP ${res.status})`);
        return res.json();
      })
      .then(data => {
        if (!isCurrent || !data?.contractor) return;
        setContractor(data.contractor);
        writeLocalStorage('halbiz_auth_contractor', JSON.stringify(data.contractor));
      })
      .catch((error: unknown) => {
        if (!isCurrent || controller.signal.aborted) return;
        // Keep the cached session on transient server/network errors; only an explicit
        // 401/403 clears it. This avoids logging users out during an outage.
        console.warn('Session verification could not be completed.', error);
      });

    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [reviewMode, token]);

  // Public Interactive Audit Mode Detection (Direct client view without login)
  const [publicAuditId, setPublicAuditId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const auditParam = params.get('audit');
    if (auditParam) return auditParam;
    if (window.location.hash.startsWith('#audit-')) {
      return window.location.hash.replace('#audit-', '');
    }
    return null;
  });

  // Public Client Portal Mode Detection (Direct client delivery portal without operator login)
  const [publicPortalToken, setPublicPortalToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const portalParam = params.get('portal');
    if (portalParam) return portalParam;
    if (window.location.hash.startsWith('#portal-')) {
      return window.location.hash.replace('#portal-', '');
    }
    return null;
  });

  useEffect(() => {
    const handleUrlChange = () => {
      const params = new URLSearchParams(window.location.search);
      const auditParam = params.get('audit');
      if (auditParam) {
        setPublicAuditId(auditParam);
      } else if (window.location.hash.startsWith('#audit-')) {
        setPublicAuditId(window.location.hash.replace('#audit-', ''));
      } else {
        setPublicAuditId(null);
      }

      const portalParam = params.get('portal');
      if (portalParam) {
        setPublicPortalToken(portalParam);
      } else if (window.location.hash.startsWith('#portal-')) {
        setPublicPortalToken(window.location.hash.replace('#portal-', ''));
      } else {
        setPublicPortalToken(null);
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  // Active Panel Tab
  const [activeTab, setActiveTab] = useState(getInitialWorkspaceTab);
  const [assistantRequest, setAssistantRequest] = useState<{ id: string; prompt: string; title?: string; contextual?: boolean } | null>(null);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  useEffect(() => {
    const handleContextualAssistant = (event: Event) => {
      const detail = (event as CustomEvent<{ prompt?: unknown; title?: unknown; source?: unknown; contextual?: unknown }>).detail;
      const prompt = typeof detail?.prompt === 'string' ? detail.prompt.trim() : '';
      if (!prompt) return;
      const title = typeof detail.title === 'string' ? detail.title.trim().slice(0, 80) : 'Workspace review';
      setAssistantRequest({
        id: crypto.randomUUID(),
        prompt: prompt.slice(0, 12000),
        title,
        contextual: detail.contextual !== false,
      });
      setIsAssistantOpen(true);
    };
    window.addEventListener('hal:open-assistant', handleContextualAssistant);
    return () => window.removeEventListener('hal:open-assistant', handleContextualAssistant);
  }, []);

  useEffect(() => {
    const handleAssistantShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'j') return;
      event.preventDefault();
      setIsAssistantOpen(true);
    };
    window.addEventListener('keydown', handleAssistantShortcut);
    return () => window.removeEventListener('keydown', handleAssistantShortcut);
  }, []);
  const navigationHistoryModeRef = useRef<'replace' | 'push' | 'pop'>('replace');
  const activeTabRef = useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
    const mode = navigationHistoryModeRef.current;
    navigationHistoryModeRef.current = 'push';
    if (mode !== 'pop') syncWorkspaceTabToUrl(activeTab, mode);
  }, [activeTab]);
  useEffect(() => {
    const handleBrowserNavigation = () => {
      const nextTab = getWorkspaceTabFromUrl();
      if (nextTab && nextTab !== activeTabRef.current) {
        navigationHistoryModeRef.current = 'pop';
        setActiveTab(nextTab);
      }
    };
    window.addEventListener('popstate', handleBrowserNavigation);
    return () => window.removeEventListener('popstate', handleBrowserNavigation);
  }, []);
  const [isGuidedTourOpen, setIsGuidedTourOpen] = useState(false);
  const [showGuidedTourWelcome, setShowGuidedTourWelcome] = useState(false);

  const guidedTourPromptKey = contractor?.id
    ? 'hal_guided_tour_prompted_v1_' + contractor.id
    : 'hal_guided_tour_prompted_v1_' + (contractor?.email || 'account');

  useEffect(() => {
    if (token && contractor && !reviewMode && !readLocalStorage(guidedTourPromptKey)) {
      setShowGuidedTourWelcome(true);
    }
  }, [token, contractor?.id, contractor?.email, reviewMode, guidedTourPromptKey]);

  const dismissGuidedTourWelcome = () => {
    writeLocalStorage(guidedTourPromptKey, '1');
    setShowGuidedTourWelcome(false);
  };

  const startGuidedTour = () => {
    dismissGuidedTourWelcome();
    setIsGuidedTourOpen(true);
  };

  // Business Data Store
  const [leads, setLeads] = useState<Lead[]>([]);
  const [landingLeadContext, setLandingLeadContext] = useState<any | null>(null);
  const [engageLeadId, setEngageLeadId] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [revenues, setRevenues] = useState<Revenue[]>([]);
  const [forecasts, setForecasts] = useState<Forecast[]>([]);
  const [learningInsights, setLearningInsights] = useState<LearningInsight[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [schedulerJobs, setSchedulerJobs] = useState<SchedulerJob[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  // UI States
  const [toastAlert, setToastAlert] = useState<{ id: string; title: string; message: string; type: string } | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLElement | null>(null);

  // Keep keyboard focus inside the mobile modal and return it to the trigger.
  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const drawer = mobileDrawerRef.current;
    if (!drawer) return;

    const getFocusable = (): HTMLElement[] =>
      Array.from(
        drawer.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(
        (element): element is HTMLElement =>
          element instanceof HTMLElement && element.getAttribute('aria-hidden') !== 'true'
      );

    getFocusable()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsMobileMenuOpen(false);
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        drawer.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.querySelector<HTMLElement>('[aria-label="Open navigation menu"]')?.focus();
    };
  }, [isMobileMenuOpen]);

  // Device & Form Factor Detection
  const [deviceInfo, setDeviceInfo] = useState(() => {
    if (typeof navigator === 'undefined') {
      return { isMobile: false, isIOS: false, isAndroid: false, isMac: false, isWindows: false };
    }
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    const isAndroid = /android/i.test(ua);
    const isMobile = isIOS || isAndroid || /Mobi|Tablet|iPad|iPhone/i.test(ua);
    const isMac = /Macintosh|Mac OS X/.test(ua);
    const isWindows = /Windows NT/.test(ua);
    return { isMobile, isIOS, isAndroid, isMac, isWindows };
  });

  // PWA & Installation Status
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isStandaloneMode = 
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://');
    return isStandaloneMode;
  });
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showDesktopInstallModal, setShowDesktopInstallModal] = useState(false);

  // Theme & Identity States
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = readLocalStorage('hal_theme') as 'dark' | 'light' | null;
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  });
  const [profilePhoto, setProfilePhoto] = useState<string | null>(() => {
    return readLocalStorage('hal_profile_photo');
  });
  const [companyLogo, setCompanyLogo] = useState<string | null>(() => {
    return readLocalStorage('hal_company_logo');
  });

  const handleProfilePhotoUpdate = (photo: string | null) => {
    if (photo) {
      writeLocalStorage('hal_profile_photo', photo);
    } else {
      removeLocalStorage('hal_profile_photo');
    }
    setProfilePhoto(photo);
  };

  const handleCompanyLogoUpdate = (logo: string | null) => {
    if (logo) {
      writeLocalStorage('hal_company_logo', logo);
    } else {
      removeLocalStorage('hal_company_logo');
    }
    setCompanyLogo(logo);
  };

  const setThemePreference = (next: 'dark' | 'light') => {
    writeLocalStorage('hal_theme', next);
    setTheme(next);
  };

  const toggleTheme = () => {
    setThemePreference(theme === 'dark' ? 'light' : 'dark');
  };

  // Follow OS theme changes live while the user has not picked a theme manually
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => {
      if (!readLocalStorage('hal_theme')) setTheme(e.matches ? 'light' : 'dark');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Keep document styling and browser chrome aligned with the selected theme.
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.add('light-theme');
      root.classList.remove('dark-theme');
    } else {
      root.classList.add('dark-theme');
      root.classList.remove('light-theme');
    }
    const themeColor = theme === 'light' ? '#f7f9fc' : '#0c0e12';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
  }, [theme]);

  useEffect(() => {
    const handleSessionExpired = () => {
      if (reviewMode) return;
      removeLocalStorage('halbiz_auth_token');
      removeLocalStorage('token');
      removeLocalStorage('halbiz_auth_contractor');
      setToken(null);
      setContractor(null);
    };
    window.addEventListener('halbiz_auth_expired', handleSessionExpired);
    return () => window.removeEventListener('halbiz_auth_expired', handleSessionExpired);
  }, [reviewMode]);

  // Auto-fetch data on token load
  useEffect(() => {
    // Invalidate and cancel work from the previous authenticated session.
    dataSyncGenerationRef.current += 1;
    if (dataSyncRetryTimerRef.current) {
      clearTimeout(dataSyncRetryTimerRef.current);
      dataSyncRetryTimerRef.current = null;
    }
    dataSyncAbortRef.current?.abort();
    dataSyncAbortRef.current = null;
    dataSyncInFlightRef.current = false;

    let cleanupSSE: (() => void) | undefined;
    if (token) {
      fetchAllData();
      cleanupSSE = setupSSEConnection();
    }
    return () => {
      dataSyncGenerationRef.current += 1;
      if (dataSyncRetryTimerRef.current) {
        clearTimeout(dataSyncRetryTimerRef.current);
        dataSyncRetryTimerRef.current = null;
      }
      dataSyncAbortRef.current?.abort();
      dataSyncAbortRef.current = null;
      dataSyncInFlightRef.current = false;
      if (cleanupSSE) cleanupSSE();
      if (sseTimeoutRef.current) clearTimeout(sseTimeoutRef.current);
    };
  }, [token]);

  // Command palette toggle keyboard listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Listen for native browser PWA installation triggers and display mode changes
  useEffect(() => {
    // Check display mode
    const mql = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsAppInstalled(true);
        writeLocalStorage('hal_app_installed', 'true');
      }
    };
    mql.addEventListener('change', handleDisplayModeChange);

    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      console.log('HALBiz was installed successfully');
      setIsAppInstalled(true);
      writeLocalStorage('hal_app_installed', 'true');
      setDeferredPrompt(null);
      setShowDesktopInstallModal(false);
      setToastAlert({
        id: 'installed_' + Date.now(),
        title: 'App Installed',
        message: 'HALBiz is now available on your device.',
        type: 'success'
      });
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mql.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const markAsInstalled = () => {
    setIsAppInstalled(true);
    writeLocalStorage('hal_app_installed', 'true');
    setShowDesktopInstallModal(false);
    setToastAlert({
      id: 'installed_' + Date.now(),
      title: 'App Installed',
      message: deviceInfo.isMobile ? 'HALBiz added to your home screen.' : 'Desktop shortcut downloaded successfully.',
      type: 'success'
    });
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          markAsInstalled();
        }
        setDeferredPrompt(null);
      } catch (err) {
        setShowDesktopInstallModal(true);
      }
    } else {
      setShowDesktopInstallModal(true);
    }
  };

  const downloadWindowsShortcut = () => {
    const currentUrl = window.location.origin;
    const shortcutContent = `[InternetShortcut]\nURL=${currentUrl}\nIconIndex=0\nIconFile=${currentUrl}/icon.png\n`;
    const blob = new Blob([shortcutContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'HALBiz.url';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    markAsInstalled();
  };

  const downloadLinuxShortcut = () => {
    const currentUrl = window.location.origin;
    const shortcutContent = `[Desktop Entry]\nName=HALBiz\nComment=AI Business Operating Intelligence System\nExec=xdg-open ${currentUrl}\nIcon=utilities-terminal\nTerminal=false\nType=Application\nCategories=Office;Development;\n`;
    const blob = new Blob([shortcutContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'HALBiz.desktop';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    markAsInstalled();
  };

  const downloadMacShortcut = () => {
    const currentUrl = window.location.origin;
    const shortcutContent = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>URL</key>\n\t<string>${currentUrl}</string>\n</dict>\n</plist>\n`;
    const blob = new Blob([shortcutContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'HALBiz.webloc';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    markAsInstalled();
  };

  // A single retry scheduler prevents SSE, auth and mount events from creating
  // competing dashboard synchronization loops.
  const dataSyncRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataSyncInFlightRef = useRef(false);
  const dataSyncGenerationRef = useRef(0);
  const dataSyncAbortRef = useRef<AbortController | null>(null);

  const scheduleDataSyncRetry = (delayMs: number, generation: number, nextRetryCount: number) => {
    if (dataSyncRetryTimerRef.current) clearTimeout(dataSyncRetryTimerRef.current);
    dataSyncRetryTimerRef.current = setTimeout(() => {
      dataSyncRetryTimerRef.current = null;
      if (generation === dataSyncGenerationRef.current && token) {
        void fetchAllData(nextRetryCount);
      }
    }, delayMs);
  };

  const fetchAllData = async (retryCount = 0) => {
    if (!token || dataSyncInFlightRef.current) return;
    dataSyncInFlightRef.current = true;
    const generation = dataSyncGenerationRef.current;
    const controller = new AbortController();
    dataSyncAbortRef.current = controller;

    const endpoints: { url: string; label: string; apply: (value: any) => void }[] = [
      { url: '/api/leads', label: 'leads', apply: setLeads },
      { url: '/api/campaigns', label: 'campaigns', apply: setCampaigns },
      { url: '/api/revenues', label: 'revenue records', apply: setRevenues },
      { url: '/api/forecasts', label: 'forecasts', apply: setForecasts },
      { url: '/api/learning-insights', label: 'learning insights', apply: setLearningInsights },
      { url: '/api/recommendations', label: 'recommendations', apply: setRecommendations },
      { url: '/api/scheduler/jobs', label: 'scheduled jobs', apply: setSchedulerJobs }
    ];

    try {
      const syncStartedAt = performance.now();
      const endpointTimings: Array<{ label: string; durationMs: number; status: 'fulfilled' | 'failed' }> = [];
      const headers = { 'Authorization': `Bearer ${token}` };
      const results = await Promise.allSettled(endpoints.map(async endpoint => {
        const endpointStartedAt = performance.now();
        let status: 'fulfilled' | 'failed' = 'failed';
        try {
          const response = await apiFetch(endpoint.url, { headers, signal: controller.signal });
          const payload = await readApiResponse<unknown>(response, endpoint.label);
          if (!Array.isArray(payload)) {
            throw new Error(`${endpoint.label}: expected an array response but received ${payload === null ? 'null' : typeof payload}.`);
          }
          status = 'fulfilled';
          return { payload, degraded: response.headers.get('X-HAL-Degraded') === 'true' };
        } finally {
          endpointTimings.push({
            label: endpoint.label,
            durationMs: Math.round(performance.now() - endpointStartedAt),
            status
          });
        }
      }));

      // Ignore results belonging to a session that has since changed or logged out.
      if (generation !== dataSyncGenerationRef.current || controller.signal.aborted) return;

      console.info('[HAL performance] dashboard_sync', JSON.stringify({
        totalMs: Math.round(performance.now() - syncStartedAt),
        endpoints: endpointTimings.sort((left, right) => left.label.localeCompare(right.label))
      }));

      const failedEndpoints: string[] = [];
      const degradedEndpoints: string[] = [];
      let isServerWarmingUp = false;

      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          endpoints[index].apply(result.value.payload);
          if (result.value.degraded) {
            degradedEndpoints.push(endpoints[index].label);
            failedEndpoints.push(endpoints[index].label);
          }
        } else {
          failedEndpoints.push(endpoints[index].label);
          const reason = result.reason;
          const msg = String(reason instanceof Error ? reason.message : reason || '').toLowerCase();
          if ((reason as any)?.isStartingServer || msg.includes('starting server') || msg.includes('server is starting') || msg.includes('starting up')) {
            isServerWarmingUp = true;
          }
          if (retryCount === 0 && !(reason instanceof DOMException && reason.name === 'AbortError')) {
            console.warn(`HAL data sync initial notice for ${endpoints[index].url}:`, reason);
          }
        }
      });

      if (failedEndpoints.length > 0) {
        const delay = isServerWarmingUp
          ? Math.min(2000 * Math.pow(2, Math.min(retryCount, 3)), 15000)
          : Math.min(1500 * (retryCount + 1), 15000);
        const allFailed = failedEndpoints.length === endpoints.length;
        const cleanMessage = degradedEndpoints.length > 0
          ? `Showing isolated local fallback data for ${degradedEndpoints.join(', ')} while PostgreSQL reconnects. Some data may be stale.`
          : isServerWarmingUp
          ? 'Backend service is still initializing. HAL will reconnect automatically.'
          : allFailed
          ? 'The operational backend is temporarily unavailable. Existing dashboard data is retained.'
          : `Synchronized ${endpoints.length - failedEndpoints.length}/${endpoints.length} modules. Retrying ${failedEndpoints.join(', ')}.`;

        setToastAlert({
          id: 'data-sync',
          title: isServerWarmingUp ? 'Connecting to Server' : 'Sync Delayed',
          message: cleanMessage,
          type: 'system'
        });
        if (retryCount < 5) {
          scheduleDataSyncRetry(delay, generation, retryCount + 1);
        } else {
          setToastAlert({
            id: 'data-sync',
            title: 'Sync Paused',
            message: 'Automatic retries reached the five-attempt limit. Your existing data is retained; use Refresh or revisit the dashboard to try again.',
            type: 'system'
          });
        }
        return;
      }

      if (dataSyncRetryTimerRef.current) {
        clearTimeout(dataSyncRetryTimerRef.current);
        dataSyncRetryTimerRef.current = null;
      }
      setToastAlert(previous => previous?.id === 'data-sync' ? null : previous);
    } catch (err) {
      if (generation !== dataSyncGenerationRef.current || controller.signal.aborted) return;
      console.warn('Unexpected dashboard synchronization failure:', err);
      setToastAlert({
        id: 'data-sync',
        title: 'Connection Paused',
        message: 'The dashboard could not reach the server. Existing data is retained; reconnecting automatically.',
        type: 'system'
      });
      if (retryCount < 5) {
        scheduleDataSyncRetry(Math.min(2000 * Math.pow(2, Math.min(retryCount, 4)), 30000), generation, retryCount + 1);
      }
    } finally {
      if (dataSyncAbortRef.current === controller) {
        dataSyncAbortRef.current = null;
        dataSyncInFlightRef.current = false;
      }
    }
  };

  const sseRetryCountRef = useRef(0);
  const sseTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const setupSSEConnection = () => {
    if (sseTimeoutRef.current) clearTimeout(sseTimeoutRef.current);

    const sessionToken = token || readLocalStorage('halbiz_auth_token') || readLocalStorage('token');
    if (!sessionToken) return;

    let active = true;
    let currentController: AbortController | null = null;

    const handleSseData = (rawData: string) => {
      try {
        const payload = JSON.parse(rawData);
        if (payload.type === 'notification') {
          const newNotif = payload.data as Notification;
          if (newNotif.contractorId === contractor?.id) {
            setNotifications(previous => [newNotif, ...previous.filter(item => item.id !== newNotif.id)]);
            setToastAlert({
              id: newNotif.id,
              title: newNotif.title,
              message: newNotif.message,
              type: newNotif.type
            });
            setTimeout(() => {
              setToastAlert(previous => previous?.id === newNotif.id ? null : previous);
            }, 6000);
            void fetchAllData();
          }
        }
      } catch (err) {
        console.error('SSE message parsing failed:', err);
      }
    };

    const connect = async () => {
      currentController = new AbortController();
      try {
        const response = await apiFetch('/api/events', {
          headers: {
            'Accept': 'text/event-stream',
            'Authorization': `Bearer ${sessionToken}`
          },
          signal: currentController.signal
        });
        if (!response.ok) throw new Error(`SSE connection failed (HTTP ${response.status})`);
        if (!response.body) throw new Error('SSE response did not provide a readable stream');

        // Recover notifications created while this app was closed or disconnected.
        try {
          const historyResponse = await apiFetch('/api/notifications', {
            headers: { Authorization: `Bearer ${sessionToken}` },
            signal: currentController.signal
          });
          if (historyResponse.ok) {
            const history = await historyResponse.json();
            if (Array.isArray(history)) {
              const historyItems = history as Notification[];
              setNotifications(previous => {
                const mergedNotifications: Notification[] = [];
                [...historyItems, ...previous].forEach(item => {
                  const existingIndex = mergedNotifications.findIndex(existing => existing.id === item.id);
                  if (existingIndex === -1) mergedNotifications.push(item);
                  else mergedNotifications[existingIndex] = item;
                });
                return mergedNotifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
              });
            }
          }
        } catch (historyError) {
          if (!currentController.signal.aborted) console.warn('Notification history could not be loaded:', historyError);
        }

        setSseConnected(true);
        sseRetryCountRef.current = 0;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const data = frame.split(/\r?\n/)
              .filter(line => line.startsWith('data:'))
              .map(line => line.slice(5).trimStart())
              .join('\n');
            if (data) handleSseData(data);
          }
        }
        if (active) throw new Error('SSE stream closed unexpectedly');
      } catch (err) {
        if (!active || currentController?.signal.aborted) return;
        setSseConnected(false);
        const backoffDelay = Math.min(1000 * Math.pow(2, sseRetryCountRef.current + 1), 30000);
        sseRetryCountRef.current += 1;
        console.warn(`SSE connection lost. Retrying in ${backoffDelay}ms (attempt ${sseRetryCountRef.current}).`, err);
        sseTimeoutRef.current = setTimeout(() => { void connect(); }, backoffDelay);
      }
    };

    void connect();
    return () => {
      active = false;
      currentController?.abort();
      if (sseTimeoutRef.current) clearTimeout(sseTimeoutRef.current);
      setSseConnected(false);
    };
  };
  const handleAuthSuccess = (newToken: string, newContractor: Contractor) => {
    writeLocalStorage('halbiz_auth_token', newToken);
    writeLocalStorage('token', newToken);
    writeLocalStorage('halbiz_auth_contractor', JSON.stringify(newContractor));
    setToken(newToken);
    setContractor(newContractor);
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
    } catch (err) {
      console.error(err);
    } finally {
      removeLocalStorage('halbiz_auth_token');
      removeLocalStorage('token');
      removeLocalStorage('halbiz_auth_contractor');
      setToken(null);
      setContractor(null);
      setNotifications([]);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    try {
      const response = await apiFetch(`/api/notifications/${encodeURIComponent(notificationId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || ''}` },
        body: JSON.stringify({ read: true })
      });
      if (!response.ok) throw new Error('Notification could not be marked as read.');
      setNotifications(previous => previous.map(item => item.id === notificationId ? { ...item, read: true } : item));
    } catch (error) {
      console.warn('Notification read-state update failed:', error);
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      const response = await apiFetch('/api/notifications/read-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token || ''}` }
      });
      if (!response.ok) throw new Error('Notifications could not be marked as read.');
      setNotifications(previous => previous.map(item => ({ ...item, read: true })));
    } catch (error) {
      console.warn('Mark-all-read request failed:', error);
    }
  };

  if (publicAuditId) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-xs font-mono text-text-tertiary">Loading shared audit…</div>}>
        <PublicAuditPage 
          auditId={publicAuditId} 
          onNavigateToLogin={() => {
            window.history.pushState(null, '', window.location.pathname);
            window.location.hash = '';
            setPublicAuditId(null);
          }}
        />
      </Suspense>
    );
  }

  // Public Community Sandbox indicator for explicit shared demo link or Reddit visitors
  const isSharedPreview = typeof window !== 'undefined' && (
    window.location.hostname.includes('ais-pre-yhe6kkyk2vea7llaamk5bi') ||
    document.referrer.toLowerCase().includes('reddit.com') ||
    document.referrer.toLowerCase().includes('redd.it')
  );

  if (publicPortalToken) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-xs font-mono text-text-tertiary">Loading client portal…</div>}>
        <PublicPortalPage 
          token={publicPortalToken} 
          onNavigateToLogin={() => {
            window.history.pushState(null, '', window.location.pathname);
            window.location.hash = '';
            setPublicPortalToken(null);
          }}
        />
      </Suspense>
    );
  }

  if ((!token || !contractor) && !reviewMode) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-xs font-mono text-text-tertiary">Loading sign-in…</div>}>
        <AuthPage onAuthSuccess={handleAuthSuccess} />
      </Suspense>
    );
  }

  const navigationGroups = getNavigationGroups(contractor?.role === 'admin');
  const primaryNavigationGroups = getPrimaryNavigationGroups(contractor?.role === 'admin');

  const unreadNotificationsCount = notifications.filter(notification => !notification.read).length;
  const dueFollowUpsCount = leads.filter(lead => {
    if (lead.status !== 'contacted') return false;
    const updatedAt = new Date(lead.updatedAt).getTime();
    return Number.isFinite(updatedAt) && Date.now() - updatedAt >= 2 * 24 * 60 * 60 * 1000;
  }).length;
  const notificationsAttentionCount = unreadNotificationsCount + dueFollowUpsCount;
  const contractorFirstName = contractor?.name ? contractor.name.split(' ')[0] : 'Operator';

  const isDark = theme === 'dark';
  const baseBg = 'bg-bg-base text-text-primary';
  const sidebarBg = 'bg-bg-raised border-border-dim/60';
  const headerBg = 'bg-bg-overlay border-border-dim/60';
  const footerBg = 'bg-bg-overlay border-border-dim/50';
  const innerBg = 'bg-bg-raised border-border-dim';

  return (
    <InspectorProvider>
      <div className={`h-[100dvh] min-h-[100vh] flex flex-col font-sans overflow-hidden selection:bg-accent/30 selection:text-white transition-colors duration-200 ${theme === 'light' ? 'light-theme' : 'dark-theme'} ${baseBg}`}>
        <Suspense fallback={null}>
          <GuidedTour
            isOpen={isGuidedTourOpen}
            showWelcome={showGuidedTourWelcome}
            setActiveTab={setActiveTab}
            onStart={startGuidedTour}
            onDismiss={dismissGuidedTourWelcome}
            onClose={() => setIsGuidedTourOpen(false)}
          />
        </Suspense>

      {/* PUBLIC COMMUNITY SANDBOX BANNER (REDDIT / SHARED LINK VISITORS) */}
      {isSharedPreview && (
        <div className="bg-brand/10 border-b border-brand/20 px-4 py-1.5 flex items-center justify-between text-[11px] font-mono text-brand z-30 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand animate-pulse" />
            <span className="font-bold tracking-wide">PUBLIC COMMUNITY TESTING SANDBOX</span>
            <span className="text-text-secondary hidden md:inline">— Live Telemetry, Isolated Demo Ledger & Gemini Rate Shield Active</span>
          </div>
          <span className="text-[10px] text-text-tertiary font-bold tracking-widest uppercase">Safe Mode</span>
        </div>
      )}
      
      {reviewMode && (
        <div role="status" className="bg-amber-950 border-b border-amber-700 px-4 py-2 text-amber-100 text-xs font-mono shrink-0">
          REVIEW MODE — UI inspection only. No account session is created; data and actions that require the server will not work until login is repaired. Do not enter real customer or business information.
        </div>
      )}

      {/* Durable notifications are stored in the Business workspace; this is only the arrival preview. */}
      <AnimatePresence>
        {toastAlert && (
          <motion.aside
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            className="fixed top-3 right-3 sm:top-5 sm:right-5 z-[75] w-[min(24rem,calc(100vw-1.5rem))] rounded-xl border border-border-default border-l-[3px] border-l-accent bg-bg-raised/95 p-4 text-text-primary shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 shrink-0 rounded-lg bg-accent-dim flex items-center justify-center text-accent">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-sm font-semibold">{toastAlert.title || 'Business notification'}</h2>
                  <button type="button" onClick={() => setToastAlert(null)} aria-label="Dismiss notification preview" className="h-7 w-7 rounded-lg flex items-center justify-center text-text-tertiary hover:bg-bg-subtle hover:text-text-primary">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-text-secondary">{toastAlert.message}</p>
                <button
                  type="button"
                  onClick={() => { setActiveTab('notifications'); setToastAlert(null); }}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-text-primary transition-colors"
                >
                  View in Notifications <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* COMMAND PALETTE */}
      {isCommandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            leads={leads}
            onNavigate={(tabId) => setActiveTab(tabId)}
            onRunSkill={(skillId) => {
              setActiveTab('skills');
            }}
          />
        </Suspense>
      )}

      {/* MOBILE NAV DRAWER */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            key="mobile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-black z-40 md:hidden"
          />
        )}
        {isMobileMenuOpen && (
          <motion.aside
            ref={mobileDrawerRef}
            key="mobile-drawer"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Main navigation"
            className={`fixed inset-y-0 left-0 w-72 max-w-[85vw] z-50 flex flex-col justify-start border-r md:hidden shadow-2xl h-full overflow-hidden hal-mobile-nav-drawer ${sidebarBg}`}
          >
              <div className="flex flex-col flex-1 min-h-0 overflow-hidden hal-mobile-nav-content">
                {/* Mobile Header Bar with Close Button */}
                <div className="p-3 border-b flex items-center justify-between border-border-dim/40">
                  <span className="text-xs font-mono font-bold tracking-wider text-text-tertiary uppercase">Navigation</span>
                  <button 
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center p-2 rounded-lg border text-text-secondary hover:text-text-primary transition-colors border-border-dim bg-bg-overlay hover:bg-bg-subtle active:scale-95 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrollable category list with accessible 44px+ touch targets */}
                <div className="flex-1 overflow-y-auto py-3 px-3 space-y-4">
                  {primaryNavigationGroups.map((group) => (
                    <div key={group.group} className="space-y-1">
                      {group.items.length > 1 && <div className="hal-nav-group-label px-3.5 pt-2 pb-1 text-xs font-semibold tracking-wide text-text-secondary">{group.group}</div>}
                      {group.items.map((item) => {
                        const active = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => {
                              setActiveTab(item.id);
                              setIsMobileMenuOpen(false);
                            }}
                            type="button" aria-label={item.label} title={item.label} aria-current={active ? 'page' : undefined}
                            className={`hal-nav-item min-h-[44px] px-3.5 py-2.5 w-full flex items-center text-left rounded-lg transition-all border my-1 cursor-pointer ${
                              active ? 'text-text-primary bg-transparent border-transparent font-semibold' : 'text-text-secondary hover:text-text-primary border-transparent hover:bg-bg-subtle/50 active:bg-bg-subtle'
                            }`}
                          >
                            <span className={`mr-3 inline-flex h-5 w-5 shrink-0 items-center justify-center ${active ? 'text-accent' : 'text-text-tertiary'}`}>
                            <item.icon aria-hidden="true" className="hal-nav-item-icon h-5 w-5" />
                          </span>
                            <span className="hal-nav-item-label text-sm font-sans font-medium truncate flex-1">{item.label}</span>
                            {item.id === 'notifications' && notificationsAttentionCount > 0 && (
                              <span className="ml-auto min-w-5 h-5 px-1 rounded-full bg-negative text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                                {notificationsAttentionCount > 99 ? '99+' : notificationsAttentionCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer of Mobile Menu */}
              <div className="p-3.5 border-t bg-bg-overlay/60 flex items-center justify-between text-xs font-sans text-text-tertiary border-border-dim/40 shrink-0 hal-mobile-nav-footer">
                <div className="flex items-center gap-2">
                  <img src="/hal-mark.svg" alt="" className="w-5 h-5 rounded-md" />
                  <span className="font-semibold text-text-secondary text-xs">HALBiz</span>
                </div>
                </div>
              <button type="button" onClick={() => { setIsMobileMenuOpen(false); startGuidedTour(); }} className="flex items-center gap-2 w-full h-9 px-2 rounded-md text-[11px] font-medium text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer shrink-0 hal-mobile-nav-action">
                <BookOpen className="w-3.5 h-3.5" /> Take a guided tour
              </button>
              {!isAppInstalled && (
                <button
                  type="button"
                  onClick={() => { setIsMobileMenuOpen(false); handleInstallClick(); }}
                  className="flex items-center gap-2 w-full min-h-10 px-2 rounded-md text-[11px] font-semibold text-accent hover:text-text-primary hover:bg-accent-dim transition-colors cursor-pointer shrink-0 hal-mobile-nav-action"
                >
                  <Download className="w-3.5 h-3.5" /> Install HALBiz
                </button>
              )}
            </motion.aside>
        )}
      </AnimatePresence>

      {/* ZONE 1: TOP NAVIGATION & TELEMETRY RIBBON */}
      <Suspense fallback={<div className="h-13 border-b border-border-dim bg-bg-raised" aria-hidden="true" />}>
      <TopTelemetryBar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        contractorName={contractor?.name}
        companyLogo={companyLogo}
        unreadNotificationsCount={notificationsAttentionCount}
        onOpenAssistant={() => setIsAssistantOpen(true)}
        onToggleTheme={toggleTheme}
        onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        isMobileMenuOpen={isMobileMenuOpen}
        theme={theme}
        isAppInstalled={isAppInstalled || !deferredPrompt}
        onInstallClick={handleInstallClick}
        onLogout={handleLogout}
      />
      </Suspense>

      {/* MAIN CONTAINER (SIDEBAR NAV + HEADER + WORKSPACE + RIGHT INSPECTOR) */}
      <div className="flex-1 flex flex-row overflow-hidden w-full h-full min-w-0">
        
        {/* FIXED HIGH-DENSITY SIDEBAR NAV */}
        <aside
          id="hal-primary-sidebar"
          aria-label="Primary navigation"
          aria-hidden={isSidebarCollapsed}
          style={isSidebarCollapsed ? { display: 'none' } : undefined}
          className={`w-60 shrink-0 border-r flex flex-col justify-between hidden md:flex h-full transition-colors ${sidebarBg}`}
        >
          
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Scrollable category list */}
            <div className="flex-1 overflow-y-auto py-3 px-3 space-y-4">
              {primaryNavigationGroups.map((group) => (
                <div key={group.group} className="space-y-0.5">
                  {group.items.length > 1 && <div className="hal-nav-group-label px-2.5 pb-1 text-xs font-semibold tracking-wide text-text-secondary">{group.group}</div>}
                  {group.items.map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id)}
                        type="button" aria-label={item.label} title={item.label} aria-current={active ? 'page' : undefined}
                        className={`hal-nav-item flex items-center h-10 px-2.5 w-full text-left rounded-md transition-all border ${
                          active ? 'text-text-primary bg-bg-subtle/60 border-transparent font-semibold' : 'text-text-secondary hover:text-text-primary border-transparent hover:bg-bg-subtle/40'
                        }`}
                      >
                        <span className={`mr-2.5 inline-flex h-5 w-5 shrink-0 items-center justify-center ${active ? 'text-accent' : 'text-text-tertiary group-hover:text-text-primary'}`}>
                          <item.icon aria-hidden="true" className="hal-nav-item-icon h-5 w-5" />
                        </span>
                        <span className="hal-nav-item-label text-sm font-sans font-medium text-inherit truncate">{item.label}</span>
                        {item.id === 'notifications' && notificationsAttentionCount > 0 && (
                          <span className="ml-auto min-w-5 h-5 px-1 rounded-full bg-negative text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                            {notificationsAttentionCount > 99 ? '99+' : notificationsAttentionCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Footer of Sidebar */}
          <div className="p-3 border-t bg-bg-overlay/60 space-y-2 border-border-dim/40">
            <div className="flex items-center justify-between text-xs font-sans text-text-tertiary">
              <div className="flex items-center gap-2">
                <img src="/hal-mark.svg" alt="" className="w-5 h-5 rounded-md" />
                <span className="font-semibold text-text-secondary text-[11px]">HALBiz</span>
              </div>
              
            </div>
            <button
              type="button"
              onClick={startGuidedTour}
              className="flex items-center gap-2 w-full h-8 px-2.5 rounded-md text-[11px] font-medium text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
              aria-label="Take a guided tour"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Take a guided tour</span>
            </button>

            {!isAppInstalled && (
              <button
                id="sidebar-download-app-btn"
                onClick={handleInstallClick}
                className="flex items-center justify-center gap-1.5 w-full h-8 px-2.5 rounded text-[10px] font-mono font-bold transition-all bg-accent hover:bg-accent/85 text-accent-contrast shadow-xs cursor-pointer"
                title="Download HAL Desktop App (Disappears after download)"
              >
                <Download className="w-3.5 h-3.5 text-accent-contrast" />
                <span>DOWNLOAD APP</span>
              </button>
            )}
          </div>
        </aside>

        {/* MAIN BODY AREA (WORKSPACE + RIGHT INSPECTOR) */}
        <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
          
          {/* THE HAL INTELLIGENCE SIGNATURE BAR (1px, scan) */}
          <div className="hal-intelligence-bar shrink-0" />
          <WorkspaceHeader
            activeTab={activeTab}
            groups={navigationGroups}
            onNavigate={setActiveTab}
            sidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={() => setIsSidebarCollapsed(current => !current)}
          />

          {/* WORKSPACE AREA */}
          <main className="hal-workspace-main flex-1 overflow-y-auto flex flex-col relative transition-colors bg-bg-base min-w-0">
            <div className="p-2 sm:p-4 md:p-5 w-full flex-1 min-w-0">

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.15 }}
                  className="panel h-full hal-mobile-workspace"
                >
                  <ErrorBoundary>
                    <Suspense fallback={
                      <div className="h-full min-h-[240px] flex items-center justify-center text-xs font-mono text-text-tertiary">
                        Loading workspace module…
                      </div>
                    }>
                    {activeTab === 'work-history' && <WorkLedgerPanel token={token || ''} />}
                    {activeTab === 'work-queue' && <WorkQueuePanel token={token || ''} />}
                    {activeTab === 'staff' && <StaffPanel token={token || ''} />}

                    {activeTab === 'overview' && (
                    <OverviewPanel 
                      leads={leads}
                      campaigns={campaigns}
                      revenues={revenues}
                      forecasts={forecasts}
                      setActiveTab={setActiveTab}
                      theme={theme}
                    />
                  )}

                  {activeTab === 'blueprint' && (
                    <BlueprintViewerPanel 
                      onBackToDashboard={() => setActiveTab('overview')}
                    />
                  )}

                  {activeTab === 'missions' && (
                    <MissionsPanel 
                      token={token}
                      leads={leads}
                      onRefreshLeads={fetchAllData}
                    />
                  )}

                  {activeTab === 'skills' && (
                    <ToolsPanel 
                      token={token}
                    />
                  )}

                  {activeTab === 'leads' && (
                    <LeadsPanel 
                      leads={leads}
                      token={token}
                      onRefresh={fetchAllData}
                      onCreateLandingPage={(lead) => {
                        setLandingLeadContext(lead);
                        setActiveTab('landing-studio');
                      }}
                      onPrepareOutreach={(lead) => {
                        setEngageLeadId(lead.id);
                        setActiveTab('communications');
                      }}
                    />
                  )}

                  {activeTab === 'map' && (
                    <MapPanel 
                      leads={leads}
                      token={token}
                      onOpenWorkQueue={() => setActiveTab('work-queue')}
                    />
                  )}

                  {activeTab === 'board' && (
                    <BoardPanel 
                      leads={leads}
                      token={token}
                      onRefresh={fetchAllData}
                    />
                  )}

                  {activeTab === 'delivery' && (
                    <DeliveryHub 
                      token={token}
                      leads={leads}
                    />
                  )}

                  {activeTab === 'financials' && (
                    <FinancialsPanel token={token} />
                  )}

                  {activeTab === 'notifications' && (
                    <NotificationsPanel
                      notifications={notifications}
                      leads={leads}
                      onMarkRead={markNotificationRead}
                      onMarkAllRead={markAllNotificationsRead}
                      onNavigate={setActiveTab}
                      onOpenFollowUp={(leadId) => { setEngageLeadId(leadId); setActiveTab('communications'); }}
                    />
                  )}

                  {activeTab === 'campaigns' && (
                    <CampaignsPanel 
                      campaigns={campaigns}
                      leads={leads}
                      token={token}
                      onRefresh={fetchAllData}
                    />
                  )}

                  {activeTab === 'forecasts' && (
                    <IntelligencePanel 
                      forecasts={forecasts}
                      learningInsights={learningInsights}
                      token={token}
                      onRefresh={fetchAllData}
                    />
                  )}

                  {activeTab === 'scheduler' && (
                    <HalOpsPanel 
                      jobs={schedulerJobs}
                      recommendations={recommendations}
                      token={token}
                      onRefresh={fetchAllData}
                    />
                  )}

                  {activeTab === 'revenue-intelligence' && (
                    <RevenueIntelligenceView token={token} />
                  )}

                  {activeTab === 'loop-engine' && (
                    <HalLoopOperationsView token={token} />
                  )}

                  {activeTab === 'hermes-lab' && (
                    <HermesLabPanel token={token} />
                  )}

                  {activeTab === 'credentials' && (
                    <SettingsPanel 
                      token={token}
                      theme={theme}
                      onThemeChange={setThemePreference}
                      profilePhoto={profilePhoto}
                      companyLogo={companyLogo}
                      onProfilePhotoUpdate={handleProfilePhotoUpdate}
                      onCompanyLogoUpdate={handleCompanyLogoUpdate}
                      onRefresh={fetchAllData}
                      initialSubTab="settings"
                    />
                  )}

                  {(activeTab === 'about' || activeTab === 'manual' || activeTab === 'roadmap') && (
                    <SettingsPanel 
                      token={token}
                      theme={theme}
                      onThemeChange={setThemePreference}
                      profilePhoto={profilePhoto}
                      companyLogo={companyLogo}
                      onProfilePhotoUpdate={handleProfilePhotoUpdate}
                      onCompanyLogoUpdate={handleCompanyLogoUpdate}
                      onRefresh={fetchAllData}
                      initialSubTab="about"
                      initialDocId={activeTab === 'roadmap' ? '20' : undefined}
                    />
                  )}

                  {activeTab === 'connectors' && (
                    <ConnectorsPanel />
                  )}

                  {(activeTab === 'neural' || activeTab === 'synaptic') && (
                    <NeuralPanel />
                  )}

                  {activeTab === 'debrief' && (
                    <DebriefModule />
                  )}

                  {activeTab === 'health' && (
                    <SystemHealthPanel token={token} />
                  )}

                  {activeTab === 'admin' && contractor?.role === 'admin' && (
                    <AdminConsolePanel token={token || ''} />
                  )}

                  {activeTab === 'drive' && (
                    <GoogleDrivePanel />
                  )}

                  {/* ─── NEW PROFESSIONAL TOOLS SUITE ─── */}
                  {activeTab === 'communications' && (
                    <UnifiedCommunicationsHub
                      leads={leads}
                      token={token}
                      onRefresh={fetchAllData}
                      initialLeadId={engageLeadId}
                    />
                  )}

                  {activeTab === 'document-studio' && (
                    <DocumentStudioPanel token={token} />
                  )}

                  {activeTab === 'email-designer' && (
                    <EmailDesignerPanel />
                  )}

                  {activeTab === 'landing-studio' && (
                    <LandingPageStudioPanel token={token} leadContext={landingLeadContext} />
                  )}

                  {activeTab === 'form-builder' && (
                    <FormBuilderPanel />
                  )}

                  {activeTab === 'contracts' && (
                    <ContractsStudioPanel token={token} />
                  )}

                  {activeTab === 'whitelabel-reports' && (
                    <WhiteLabelReportsStudioPanel token={token} />
                  )}

                  {activeTab === 'calculators' && (
                    <CalculatorsSection />
                  )}
                    </Suspense>
                  </ErrorBoundary>
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        </div>

        {/* ZONE 4: CONTEXTUAL RIGHT INSPECTOR */}
        <Suspense fallback={null}>
          <RightInspector />
        </Suspense>
      </div>

      {/* Quiet status: keep the useful record count; keep implementation details in Settings. */}
      <footer className="hal-shell-footer h-6 shrink-0 border-t border-border-dim/50 bg-bg-overlay text-text-secondary flex items-center px-4 text-xs font-mono transition-colors">
        <button
          onClick={() => setActiveTab('leads')}
          className="hover:text-accent hover:underline cursor-pointer"
          aria-label={`${leads.length} prospects. Open prospects.`}
        >
          {leads.length} prospects
        </button>
      </footer>

      <AnimatePresence>
        {isAssistantOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close HAL assistant"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAssistantOpen(false)}
              className="fixed inset-0 z-[68] bg-black/35 sm:bg-black/10"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="HAL assistant"
              initial={{ opacity: 0, x: 28, scale: 0.985 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.985 }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="fixed inset-0 sm:inset-y-4 sm:top-[4.5rem] sm:bottom-4 sm:right-4 sm:left-auto sm:w-[min(58rem,calc(100vw-2rem))] z-[69] flex flex-col overflow-hidden sm:rounded-2xl border border-border-default bg-bg-base text-text-primary shadow-2xl"
            >
              <header className="h-12 shrink-0 flex items-center justify-between gap-3 px-4 border-b border-border-dim bg-bg-raised">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img src="/hal-mark.svg" alt="" className="h-7 w-7 rounded-lg" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">HAL</div>
                    <div className="text-[10px] text-text-tertiary truncate">Your business assistant</div>
                  </div>
                </div>
                <button type="button" onClick={() => setIsAssistantOpen(false)} aria-label="Close HAL assistant" className="h-8 w-8 rounded-lg border border-border-dim flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </header>
              <div className="flex-1 min-h-0">
                <ErrorBoundary>
                  <Suspense fallback={<div className="h-full flex items-center justify-center text-xs text-text-tertiary">Opening HAL…</div>}>
                    <ChatBotPanel
                      token={token}
                      mode="overlay"
                      assistantRequest={assistantRequest}
                      onAssistantRequestConsumed={() => setAssistantRequest(null)}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <MobileBottomNavigation activeTab={activeTab} onNavigate={setActiveTab} onOpenMore={() => setIsMobileMenuOpen(true)} />

      {/* APP INSTALLATION MODAL (ADAPTIVE MOBILE & DESKTOP) */}
      <AnimatePresence>
        {showDesktopInstallModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowDesktopInstallModal(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-xs"
            />
            
            {/* Modal Body */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="relative max-w-lg w-full rounded-xl border border-border-default shadow-2xl overflow-hidden p-6 text-center z-50 bg-bg-raised text-text-primary"
            >
              <button
                onClick={() => setShowDesktopInstallModal(false)}
                className="absolute top-4 right-4 p-1 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-all cursor-pointer border border-transparent hover:border-border-dim"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Icon Container */}
              <div className="relative w-20 h-20 mx-auto mb-4">
                <img
                  src="/icon.png"
                  alt="HALBiz App Icon"
                  className="w-20 h-20 rounded-2xl border-2 border-accent/40 shadow-xl shadow-accent/10 object-cover"
                  referrerPolicy="no-referrer"
                />
                <span className="absolute -bottom-1 -right-1 bg-accent text-black rounded-full p-1.5 border border-bg-raised">
                  {deviceInfo.isMobile ? (
                    <Smartphone className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    <Monitor className="w-3.5 h-3.5 stroke-[2.5]" />
                  )}
                </span>
              </div>

              <h2 className="text-sm font-mono font-bold uppercase tracking-wider text-text-primary">
                {deviceInfo.isMobile ? 'HALBiz Mobile Application' : 'HALBiz Desktop Application Matrix'}
              </h2>
              <p className="text-[10.5px] text-text-secondary mt-1.5 font-sans max-w-xs mx-auto leading-relaxed">
                {deviceInfo.isMobile 
                  ? 'Add HALBiz to your home screen for standalone, full-screen mobile execution and instant offline intelligence.' 
                  : 'Connect your business intelligence engine directly to your desktop workspace for standalone, borders-free execution.'}
              </p>

              {/* Mobile-Specific Installation Interface */}
              {deviceInfo.isMobile ? (
                <div className="mt-5 text-left space-y-3.5">
                  {deviceInfo.isIOS ? (
                    <div className="border border-border-dim/80 rounded-xl p-4 bg-bg-base/50 space-y-3">
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-accent" />
                        <span className="text-xs font-mono font-bold uppercase tracking-wide text-text-primary">iOS Safari Setup</span>
                      </div>
                      <ol className="text-[11px] font-sans text-text-secondary space-y-2 list-decimal list-inside leading-relaxed">
                        <li>
                          Tap the <span className="font-semibold text-text-primary border border-border-dim px-1.5 py-0.5 rounded bg-bg-overlay font-mono">Share</span> icon (box with upward arrow ⎋) in your Safari toolbar.
                        </li>
                        <li>
                          Scroll down and tap <span className="font-semibold text-accent border border-accent/20 px-1.5 py-0.5 rounded bg-accent/10 font-mono">Add to Home Screen ⊞</span>.
                        </li>
                        <li>
                          Tap <span className="font-semibold text-text-primary font-mono">Add</span> in the top right corner to complete installation.
                        </li>
                      </ol>
                    </div>
                  ) : (
                    <div className="border border-border-dim/80 rounded-xl p-4 bg-bg-base/50 space-y-3">
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-accent" />
                        <span className="text-xs font-mono font-bold uppercase tracking-wide text-text-primary">Android / Chrome Setup</span>
                      </div>
                      {deferredPrompt ? (
                        <button
                          onClick={handleInstallClick}
                          className="w-full py-2.5 bg-accent hover:bg-accent/90 text-black font-mono font-bold text-xs rounded-lg shadow transition-all cursor-pointer flex items-center justify-center gap-2"
                        >
                          <Download className="w-4 h-4" />
                          INSTALL HALBIZ TO HOME SCREEN
                        </button>
                      ) : (
                        <ol className="text-[11px] font-sans text-text-secondary space-y-2 list-decimal list-inside leading-relaxed">
                          <li>
                            Tap the <span className="font-semibold text-text-primary font-mono">⋮ Menu</span> in the top right of Chrome.
                          </li>
                          <li>
                            Select <span className="font-semibold text-accent font-mono">Install app</span> or <span className="font-semibold text-accent font-mono">Add to Home screen</span>.
                          </li>
                        </ol>
                      )}
                    </div>
                  )}

                  <button
                    onClick={markAsInstalled}
                    className="w-full py-2 border border-border-dim hover:border-accent hover:bg-bg-subtle text-text-secondary hover:text-text-primary font-mono text-[11px] rounded-lg transition-all cursor-pointer font-semibold"
                  >
                    I've Added It to My Home Screen
                  </button>
                </div>
              ) : (
                /* Desktop Installation Grid */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 text-left">
                  {/* Method 1: Progressive Web App (PWA) */}
                  <div className="border border-border-dim/60 rounded-lg p-3.5 bg-bg-base/40 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Laptop className="w-4 h-4 text-accent" />
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-primary">Chrome / Edge PWA</span>
                    </div>
                    <p className="text-[9.5px] text-text-secondary leading-relaxed font-sans">
                      Run HALBiz as a standalone borderless app on Mac, Windows, or Linux. Excellent performance and seamless offline sync.
                    </p>
                    <ol className="text-[9px] font-mono text-text-tertiary list-decimal list-inside space-y-0.5 leading-normal">
                      <li>Look at the browser address bar</li>
                      <li>Click the <span className="text-accent font-bold">Install</span> icon (⊕)</li>
                      <li>Select "Install App" to complete</li>
                    </ol>
                    {deferredPrompt && (
                      <button
                        onClick={handleInstallClick}
                        className="w-full mt-2 py-1.5 bg-accent hover:bg-accent/80 text-black text-[9.5px] font-mono font-bold rounded shadow transition-all cursor-pointer"
                      >
                        INSTALL NATIVE PWA
                      </button>
                    )}
                  </div>

                  {/* Method 2: Offline Desktop Launchers */}
                  <div className="border border-border-dim/60 rounded-lg p-3.5 bg-bg-base/40 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Download className="w-4 h-4 text-accent animate-bounce" style={{ animationDuration: '3s' }} />
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-primary">Direct Shortcuts</span>
                    </div>
                    <p className="text-[9.5px] text-text-secondary leading-relaxed font-sans">
                      Download specialized shortcut files designed for direct launch from your local desktop screen.
                    </p>
                    <div className="flex flex-col gap-1.5 pt-1">
                      <button
                        onClick={downloadWindowsShortcut}
                        className={`w-full text-center py-1.5 ${deviceInfo.isWindows || (!deviceInfo.isMac && !deviceInfo.isLinux) ? 'bg-accent hover:bg-accent/80 text-black font-bold' : 'bg-bg-raised border border-border-dim hover:border-text-tertiary text-text-secondary hover:text-text-primary'} text-[9.5px] font-mono rounded shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5`}
                      >
                        <Download className="w-3 h-3" />
                        <span>DOWNLOAD WINDOWS (.URL)</span>
                        {deviceInfo.isWindows && <span className="text-[8px] bg-black text-accent px-1 rounded">DETECTED</span>}
                      </button>
                      <button
                        onClick={downloadMacShortcut}
                        className={`w-full text-center py-1.5 ${deviceInfo.isMac ? 'bg-accent hover:bg-accent/80 text-black font-bold' : 'bg-bg-raised border border-border-dim hover:border-text-tertiary text-text-secondary hover:text-text-primary'} text-[9.5px] font-mono rounded transition-all cursor-pointer flex items-center justify-center gap-1.5`}
                      >
                        <Download className="w-3 h-3" />
                        <span>DOWNLOAD MACOS (.WEBLOC)</span>
                        {deviceInfo.isMac && <span className="text-[8px] bg-black text-accent px-1 rounded">DETECTED</span>}
                      </button>
                      <button
                        onClick={downloadLinuxShortcut}
                        className={`w-full text-center py-1.5 ${deviceInfo.isLinux ? 'bg-accent hover:bg-accent/80 text-black font-bold' : 'bg-bg-raised border border-border-dim hover:border-text-tertiary text-text-secondary hover:text-text-primary'} text-[9.5px] font-mono rounded transition-all cursor-pointer flex items-center justify-center gap-1.5`}
                      >
                        <Download className="w-3 h-3" />
                        <span>DOWNLOAD LINUX (.DESKTOP)</span>
                        {deviceInfo.isLinux && <span className="text-[8px] bg-black text-accent px-1 rounded">DETECTED</span>}
                      </button>
                    </div>
                    <div className="text-[8.5px] text-text-tertiary font-mono text-center pt-1">
                      ✓ Download button automatically disappears once downloaded
                    </div>
                  </div>
                </div>
              )}

              {/* Footer notice */}
              <div className="mt-5 pt-3 border-t border-border-dim flex items-center justify-between text-[8px] font-mono text-text-tertiary">
                <span>HALBiz</span>
                <span>SECURED & ISOLATED</span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* GLOBAL COMMAND PALETTE (CMD+K / DEEP SEARCH) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={(tab) => {
          setActiveTab(tab);
          setIsCommandPaletteOpen(false);
        }}
        onRunSkill={() => {
          setActiveTab('skills');
          setIsCommandPaletteOpen(false);
        }}
        leads={leads}
        campaigns={campaigns}
      />
      </div>
    </InspectorProvider>
  );
}
