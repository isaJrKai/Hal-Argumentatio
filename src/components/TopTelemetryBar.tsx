import React from 'react';
import { Search, Bell, Download, LogOut, Sparkles } from 'lucide-react';
import { useBusinessContext } from '../context/BusinessContext';

interface TopTelemetryBarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenCommandPalette: () => void;
  contractorName?: string;
  companyLogo?: string | null;
  unreadNotificationsCount?: number;
  onOpenAssistant?: () => void;
  onToggleTheme?: () => void;
  onOpenMobileMenu?: () => void;
  theme?: 'dark' | 'light';
  isAppInstalled?: boolean;
  onInstallClick?: () => void;
  onLogout?: () => void;
}

export const TopTelemetryBar: React.FC<TopTelemetryBarProps> = ({
  activeTab,
  setActiveTab,
  onOpenCommandPalette,
  contractorName = 'Workspace',
  companyLogo,
  unreadNotificationsCount = 0,
  onOpenAssistant,
  onToggleTheme,
  onOpenMobileMenu,
  theme = 'dark',
  isAppInstalled = false,
  onInstallClick,
  onLogout
}) => {
  const { workspaceConfig, activeCity, supportedCities, setActiveCity, setCity } = useBusinessContext();

  return (
    <div className="w-full bg-bg-raised border-b border-border-dim text-text-primary z-30 shrink-0 transition-colors duration-200">
      
      {/* ─── ROW 1: PRIMARY BRAND & GLOBAL SEARCH ─── */}
      <div className="min-h-12 sm:h-13 px-2.5 sm:px-5 flex items-center justify-between border-b border-border-dim gap-2 sm:gap-3">
        
        {/* Left: Mobile hamburger + Brand */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {onOpenMobileMenu && (
            <button
              onClick={onOpenMobileMenu}
              className="md:hidden min-h-10 min-w-10 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer flex items-center justify-center"
              title="Open Navigation Menu"
              aria-label="Open navigation menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}

          <div
            role="button"
            tabIndex={0}
            
            onClick={() => setActiveTab('overview')}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setActiveTab('overview');
              }
            }}
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="flex items-center gap-2.5">
              <img src="/hal-mark.svg" alt="HAL" className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg ring-1 ring-border-dim/80 shadow-sm" />
              <span className="text-base sm:text-lg font-semibold tracking-tight text-text-primary font-display">HAL<span className="text-accent">Biz</span></span>
            </div>
            <div className="hidden sm:block h-3.5 w-px bg-border-dim" />
            <span className="hidden sm:block text-xs font-medium text-text-secondary font-sans truncate">
              {workspaceConfig.agencyName || 'Contractor workspace'}
            </span>
          </div>
        </div>

        {/* Global Search Bar (⌘K) */}
        <button
          type="button"
          data-tour="global-search"
          title="Search prospects, deals or tools"
          aria-label="Search ⌘K"
          onClick={onOpenCommandPalette}
          className="hal-global-search-control flex-1 max-w-lg mx-1 sm:mx-4 flex items-center justify-between bg-bg-subtle hover:bg-bg-base border border-border-default hover:border-accent/60 rounded-lg px-2.5 sm:px-3 py-1.5 transition-all cursor-pointer shadow-xs group min-w-0 min-h-9 font-sans text-left"
        >
          <span className="flex items-center gap-2 text-text-secondary group-hover:text-text-primary min-w-0">
            <Search className="w-3.5 h-3.5 text-text-tertiary group-hover:text-accent transition-colors shrink-0" />
            <span className="hidden sm:inline text-xs font-sans truncate">Search</span>
          </span>
          <kbd aria-hidden="true" className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-mono font-semibold bg-bg-raised text-text-secondary rounded border border-border-dim shrink-0">
            ⌘K
          </kbd>
        </button>

        {/* Right Status Cluster */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="hidden lg:block">
            <label htmlFor="workspace-territory" className="sr-only">Workspace city</label>
            <select
              id="workspace-territory"
              aria-label="Workspace city"
              value={activeCity}
              onChange={(event) => (setActiveCity ? setActiveCity(event.target.value) : setCity?.(event.target.value))}
              className="max-w-[132px] px-2.5 py-2 rounded-md text-xs font-sans font-medium bg-bg-raised text-text-primary border border-border-dim focus:outline-none focus:border-accent cursor-pointer"
            >
              {Array.from(new Set([activeCity, ...(supportedCities || [])])).map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
          </div>

          
          {/* Download App Action - Disappears after download */}
          {!isAppInstalled && onInstallClick && (
            <button
              id="download-app-header-btn"
              onClick={onInstallClick}
              className="hidden sm:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-accent hover:bg-accent/85 text-accent-contrast text-xs font-mono font-bold transition-all cursor-pointer shadow-sm hover:shadow active:scale-95 group shrink-0"
              title="Download & Install HAL Desktop or Mobile App (Disappears once downloaded)"
            >
              <Download className="w-3.5 h-3.5 text-accent-contrast group-hover:translate-y-0.5 transition-transform" />
              <span className="hidden sm:inline">DOWNLOAD APP</span>
              <span className="sm:hidden">DOWNLOAD</span>
            </button>
          )}

          {/* HAL is available globally without becoming a navigation destination. */}
          <button
            type="button"
            onClick={onOpenAssistant}
            className="inline-flex items-center gap-2 rounded-lg border border-border-dim bg-bg-subtle/70 hover:bg-accent-dim hover:border-accent/30 px-2.5 py-2 text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            title="Ask HAL (Ctrl/⌘ + J)"
            aria-label="Ask HAL"
          >
            <Sparkles className="w-4 h-4 text-accent" />
            <span className="hidden sm:inline text-xs font-medium">Ask HAL</span>
          </button>

          {/* Notifications are global: one bell, one inbox, no duplicate sidebar destination. */}
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className="relative p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-subtle border border-transparent hover:border-border-dim transition-all cursor-pointer"
            title="Notifications and follow-ups"
            aria-label={`Notifications, ${unreadNotificationsCount} items need attention`}
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1 right-1 min-w-3.5 h-3.5 px-0.5 bg-negative text-white rounded-full text-[8px] font-mono font-bold flex items-center justify-center shadow-xs">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Account Profile */}
          <div className="flex items-center gap-2 pl-2 border-l border-border-dim text-xs">
            {companyLogo ? (
              <img 
                src={companyLogo} 
                alt="Logo" 
                className="w-6 h-6 rounded object-cover border border-border-dim shadow-xs shrink-0" 
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-6 h-6 rounded bg-accent-dim border border-accent/30 flex items-center justify-center text-accent font-bold text-xs font-mono shrink-0">
                {(contractorName || 'HAL').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="hidden lg:inline text-text-primary font-medium truncate max-w-[120px]">{contractorName}</span>
          </div>

          {/* Sign Out */}
          {onLogout && (
            <button
              onClick={onLogout}
              className="p-1.5 rounded-lg text-text-tertiary hover:text-negative hover:bg-bg-subtle transition-all cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>




    </div>
  );
};