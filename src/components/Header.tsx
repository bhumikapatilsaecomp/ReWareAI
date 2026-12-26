import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import type { AppView, PublicUser } from '../lib/types';

interface HeaderProps {
  activeView: AppView;
  user: PublicUser | null;
  selectedRole: 'USER' | 'BUYER' | 'SHOPKEEPER' | 'NGO' | null;
  onNavigate: (view: AppView) => void;
  onRoleSignIn: (roleLabel: 'USER' | 'BUYER' | 'SHOPKEEPER' | 'NGO') => Promise<void>;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'home', label: 'Marketplace' },
  { id: 'shops', label: 'Partner Shops' },
  { id: 'donate', label: 'Donate' },
  { id: 'restyle', label: 'Restyle' },
  { id: 'account', label: 'Account' },
];

const SIGN_IN_ROLES: Array<{
  id: 'USER' | 'BUYER' | 'SHOPKEEPER' | 'NGO';
  label: string;
}> = [
  { id: 'USER', label: 'USER' },
  { id: 'BUYER', label: 'BUYER' },
  { id: 'SHOPKEEPER', label: 'SHOPKEEPER' },
  { id: 'NGO', label: 'ORGANIZATION/NGO' },
];

export function Header({ activeView, user, selectedRole, onNavigate, onRoleSignIn }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSignInOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
    setSignInOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRoleSignIn = async (item: (typeof SIGN_IN_ROLES)[number]) => {
    setBusyRole(item.id);
    try {
      await onRoleSignIn(item.id);
      setSignInOpen(false);
      setMobileOpen(false);
    } finally {
      setBusyRole(null);
    }
  };

  const currentRoleLabel = user
    ? selectedRole === 'NGO' || user.role === 'NGO'
      ? 'ORGANIZATION/NGO'
      : selectedRole || user.role
    : 'Sign In';

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E4DFD5]">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-2xl font-medium tracking-tight text-[#1B1F1C] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1F4A38]"
        >
          ReWear
        </button>

        {/* Zone 2: 5 clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A625B]" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-active={isActive}
                onClick={() => handleNav(item.id)}
                className={`nav-underline whitespace-nowrap shrink-0 py-1 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1F4A38] ${
                  isActive ? 'text-[#1B1F1C]' : 'hover:text-[#1B1F1C]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (Sign In with role selector) */}
        <div ref={dropdownRef} className="relative flex items-center gap-3 shrink-0">
          <button
            type="button"
            aria-expanded={signInOpen}
            aria-haspopup="menu"
            onClick={() => setSignInOpen((prev) => !prev)}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-bold tracking-wide text-white bg-[#1F4A38] hover:bg-[#163628] transition-colors duration-150 whitespace-nowrap shrink-0 rounded-md cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4A38]"
          >
            <span>{currentRoleLabel}</span>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {signInOpen && (
            <div
              role="menu"
              className="hidden sm:block absolute right-0 top-full mt-2 w-60 bg-white border border-[#E4DFD5] shadow-md rounded-md py-1.5 z-50"
            >
              <p className="px-4 py-1.5 text-[11px] font-medium text-[#5A625B] border-b border-[#E4DFD5]">
                Sign in as
              </p>
              {SIGN_IN_ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={busyRole !== null}
                  onClick={() => handleRoleSignIn(item)}
                  className="w-full text-left px-4 py-2.5 text-xs font-bold text-[#1B1F1C] hover:bg-[#EDF3EF] hover:text-[#1F4A38] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busyRole === item.id ? 'Signing in...' : item.label}
                </button>
              ))}
              <div className="border-t border-[#E4DFD5] mt-1 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleNav('account')}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-[#5A625B] hover:text-[#1B1F1C] cursor-pointer"
                >
                  Email sign in / register
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#1B1F1C] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1F4A38]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E4DFD5] bg-[#FAF8F4] px-5 py-4 space-y-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`block w-full text-left py-2.5 text-sm font-medium ${
                activeView === item.id ? 'text-[#1F4A38]' : 'text-[#5A625B]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-3 mt-2 border-t border-[#E4DFD5] space-y-2">
            <p className="text-xs font-medium text-[#5A625B]">Sign in as</p>
            <div className="grid grid-cols-2 gap-2">
              {SIGN_IN_ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busyRole !== null}
                  onClick={() => handleRoleSignIn(item)}
                  className="py-2.5 px-3 text-xs font-bold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer disabled:opacity-50"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
