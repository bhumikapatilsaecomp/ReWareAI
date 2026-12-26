import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Check, LogOut } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import {
  formatInr,
  PATHWAY_LABELS,
  type AppNotification,
  type DonationRecord,
  type Garment,
  type NgoProfile,
  type OrderRecord,
  type OverviewResponse,
  type PublicUser,
  type RestyleBooking,
  type ShopkeeperOffer,
  type ShopkeeperProfile,
} from '../lib/types';

interface AccountImpactViewProps {
  user: PublicUser | null;
  selectedRole: 'USER' | 'BUYER' | 'SHOPKEEPER' | 'NGO' | null;
  requestedTab?: { tab: 'profile' | 'overview'; seq: number };
  overview: OverviewResponse | null;
  onAuthChange: (user: PublicUser | null) => void;
  onDemoSignIn: (role: 'USER' | 'SHOPKEEPER' | 'NGO') => Promise<void>;
  onSelectGarment: (id: string) => void;
  onGlobalRefresh: () => Promise<void>;
}

type AccountTab = 'profile' | 'overview' | 'impact' | 'notifications' | 'auth' | 'admin';

interface AccountSummary {
  myGarments: Garment[];
  myOffersReceived: ShopkeeperOffer[];
  myOffersSent: ShopkeeperOffer[];
  myDonations: DonationRecord[];
  myOrders: OrderRecord[];
  myBookings: RestyleBooking[];
  notifications: AppNotification[];
  shopkeeperProfile: ShopkeeperProfile | null;
  ngoProfile: NgoProfile | null;
}

const SHOP_CATEGORIES = ['Saree & Ethnic', 'Denim', 'Tailored', 'Knitwear', 'Casual Wear', 'Outerwear'];

export function AccountImpactView({
  user,
  selectedRole,
  requestedTab,
  overview,
  onAuthChange,
  onDemoSignIn,
  onSelectGarment,
  onGlobalRefresh,
}: AccountImpactViewProps) {
  const [tab, setTab] = useState<AccountTab>(user ? 'profile' : 'impact');
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [pendingShops, setPendingShops] = useState<ShopkeeperProfile[]>([]);
  const [pendingNgos, setPendingNgos] = useState<NgoProfile[]>([]);

  // Auth form state
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [regRole, setRegRole] = useState<'USER' | 'SHOPKEEPER' | 'NGO'>('USER');
  const [orgName, setOrgName] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');

  // Profile info form state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileCity, setProfileCity] = useState(user?.city || '');
  const [profileAddress, setProfileAddress] = useState(user?.address || '');
  const [shopName, setShopName] = useState('');
  const [shopNeighborhood, setShopNeighborhood] = useState('');
  const [shopGst, setShopGst] = useState('');
  const [shopBudget, setShopBudget] = useState(10000);
  const [shopCategories, setShopCategories] = useState<string[]>([]);
  const [ngoOrgName, setNgoOrgName] = useState('');
  const [ngoRegNumber, setNgoRegNumber] = useState('');
  const [ngoFocusArea, setNgoFocusArea] = useState('');
  const [profileDescription, setProfileDescription] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAccountSummary = async () => {
    if (!user) {
      setSummary(null);
      return;
    }
    try {
      const res = await apiRequest<AccountSummary>('/api/account/summary');
      setSummary(res);
      setProfileName(user.name || '');
      setProfilePhone(user.phone || '');
      setProfileCity(user.city || '');
      setProfileAddress(user.address || '');
      if (res.shopkeeperProfile) {
        setShopName(res.shopkeeperProfile.shopName || '');
        setShopNeighborhood(res.shopkeeperProfile.neighborhood || '');
        setShopGst(res.shopkeeperProfile.gstNumber || '');
        setShopBudget(res.shopkeeperProfile.maxBudgetInr || 10000);
        setShopCategories(res.shopkeeperProfile.preferredCategories || []);
        setProfileDescription(res.shopkeeperProfile.description || '');
      }
      if (res.ngoProfile) {
        setNgoOrgName(res.ngoProfile.orgName || '');
        setNgoRegNumber(res.ngoProfile.regNumber || '');
        setNgoFocusArea(res.ngoProfile.focusArea || '');
        setProfileDescription(res.ngoProfile.description || '');
      }
    } catch {
      // handled quietly
    }
  };

  const loadAdminQueue = async () => {
    if (user?.role !== 'ADMIN') return;
    try {
      const res = await apiRequest<{ pendingShops: ShopkeeperProfile[]; pendingNgos: NgoProfile[] }>(
        '/api/admin/pending-verifications'
      );
      setPendingShops(res.pendingShops);
      setPendingNgos(res.pendingNgos);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load admin queue.' });
    }
  };

  useEffect(() => {
    loadAccountSummary();
    if (user?.role === 'ADMIN') loadAdminQueue();
  }, [user]);

  useEffect(() => {
    if (requestedTab && requestedTab.seq > 0) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const handleSaveProfile = async () => {
    if (!user) return;
    setBusy(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        name: profileName,
        phone: profilePhone,
        city: profileCity,
        address: profileAddress,
      };
      if (user.role === 'SHOPKEEPER') {
        payload.shopName = shopName;
        payload.neighborhood = shopNeighborhood;
        payload.gstNumber = shopGst;
        payload.maxBudgetInr = Number(shopBudget);
        payload.preferredCategories = shopCategories;
        payload.description = profileDescription;
      } else if (user.role === 'NGO') {
        payload.orgName = ngoOrgName;
        payload.regNumber = ngoRegNumber;
        payload.focusArea = ngoFocusArea;
        payload.description = profileDescription;
      }
      const res = await apiRequest<{ user: PublicUser }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onAuthChange(res.user);
      await loadAccountSummary();
      await onGlobalRefresh();
      setFeedback({ type: 'ok', text: 'Your profile details have been saved.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not save profile.' });
    } finally {
      setBusy(false);
    }
  };

  const toggleShopCategory = (cat: string) => {
    setShopCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const handleLogin = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.token);
      onAuthChange(res.user);
      setTab('overview');
      setFeedback({ type: 'ok', text: `Signed in as ${res.user.name}.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Sign-in failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          role: regRole,
          city,
          orgName: orgName || undefined,
          regNumber: regNumber || undefined,
        }),
      });
      setAuthToken(res.token);
      onAuthChange(res.user);
      setTab('overview');
      setFeedback({ type: 'ok', text: `Welcome to ReWear, ${res.user.name}.` });
      await onGlobalRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Registration failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAdminAccess = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/admin-access', {
        method: 'POST',
        body: JSON.stringify({ passcode: adminPasscode }),
      });
      setAuthToken(res.token);
      onAuthChange(res.user);
      setAdminPasscode('');
      setTab('admin');
      await onGlobalRefresh();
      setFeedback({ type: 'ok', text: 'Admin verification console unlocked.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Admin access denied.' });
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (type: 'shop' | 'ngo', id: string) => {
    try {
      await apiRequest(`/api/admin/verify/${type}/${id}`, { method: 'PATCH' });
      await loadAdminQueue();
      await onGlobalRefresh();
      setFeedback({ type: 'ok', text: `${type === 'shop' ? 'Partner shop' : 'NGO'} verified and activated.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Verification failed.' });
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await loadAccountSummary();
    } catch {
      // ignore
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    onAuthChange(null);
    setSummary(null);
    setTab('auth');
  };

  const pathwayData = overview
    ? [
        { name: 'Shop Bids', count: overview.pathwayCounts.SHOPKEEPER_AUCTION },
        { name: 'Direct Resale', count: overview.pathwayCounts.SELL_P2P },
        { name: 'Donate', count: overview.pathwayCounts.DONATE },
        { name: 'Restyle', count: overview.pathwayCounts.RESTYLE },
      ]
    : [];

  const monthlyImpact = [
    { month: 'Aug', co2: 145 },
    { month: 'Sep', co2: 192 },
    { month: 'Oct', co2: 228 },
    { month: 'Nov', co2: 286 },
    { month: 'Dec', co2: Math.round((overview?.stats.co2SavedKg || 1190) / 3.4) },
  ];

  const unreadCount = summary?.notifications.filter((n) => !n.isRead).length || 0;
  const adminSetup = overview?.adminSetupStatus;

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E4DFD5]">
        <div>
          <p className="text-xs font-medium text-[#1F4A38] mb-2">
            {user ? `${user.role.toLowerCase()} workspace · ${user.city}` : 'Account & sustainability impact'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1B1F1C] tracking-tight">
            {user ? user.name : 'Your ReWear account'}
          </h1>
        </div>
        {user && (
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#5A625B] bg-white border border-[#E4DFD5] hover:text-[#1B1F1C] rounded-md cursor-pointer w-fit"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        )}
      </div>

      {/* Sub-navigation segmented bar */}
      <div className="py-6 flex flex-wrap items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg w-fit mt-6">
        {(
          [
            { id: 'profile', label: 'Profile Info' },
            { id: 'overview', label: 'My Activity' },
            { id: 'impact', label: 'Impact Analytics' },
            { id: 'notifications', label: unreadCount > 0 ? `Alerts (${unreadCount})` : 'Alerts' },
            { id: 'auth', label: user ? 'Switch Role' : 'Sign In / Join' },
            { id: 'admin', label: 'Admin Console' },
          ] as Array<{ id: AccountTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              tab === item.id ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B] hover:text-[#1B1F1C]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`mt-4 p-4 text-sm border ${
            feedback.type === 'ok'
              ? 'bg-[#EDF3EF] border-[#C6DDD0] text-[#1F4A38]'
              : 'bg-[#FBF3E8] border-[#E5C9A3] text-[#7A440A]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB: PROFILE INFO */}
      {tab === 'profile' && (
        <div className="mt-6">
          {!user ? (
            <div className="bg-white border border-[#E4DFD5] p-8 space-y-5">
              <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">Sign in to complete your profile</h2>
              <p className="text-sm text-[#5A625B] max-w-[54ch]">
                Choose your role below or from the Sign In menu at the top right to fill in your contact, shop, or organization details.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onDemoSignIn('USER').then(() => setTab('profile'))}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                >
                  USER
                </button>
                <button
                  type="button"
                  onClick={() => onDemoSignIn('USER').then(() => setTab('profile'))}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                >
                  BUYER
                </button>
                <button
                  type="button"
                  onClick={() => onDemoSignIn('SHOPKEEPER').then(() => setTab('profile'))}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                >
                  SHOPKEEPER
                </button>
                <button
                  type="button"
                  onClick={() => onDemoSignIn('NGO').then(() => setTab('profile'))}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                >
                  ORGANIZATION/NGO
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E4DFD5] p-6 sm:p-8 space-y-6">
              <div className="pb-4 border-b border-[#E4DFD5]">
                <p className="text-xs font-bold text-[#1F4A38] uppercase tracking-wide">
                  {selectedRole === 'NGO' || user.role === 'NGO'
                    ? 'ORGANIZATION/NGO'
                    : selectedRole || user.role}{' '}
                  Profile
                </p>
                <h2 className="mt-1 font-display text-2xl font-medium text-[#1B1F1C]">
                  Complete your information
                </h2>
                <p className="mt-1 text-xs text-[#5A625B]">
                  Keep your contact, address, and role details up to date for faster pickups, shop bids, and donation coordination.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="prof-name" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                    Full name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-phone" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                    Phone number
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="+91 98200 00000"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-city" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                    City
                  </label>
                  <input
                    id="prof-city"
                    type="text"
                    value={profileCity}
                    onChange={(e) => setProfileCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-email" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                    Email address
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    value={user.email}
                    disabled
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F2EFE9] border border-[#E4DFD5] rounded-md text-[#5A625B]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="prof-address" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                    Full address (for pickup / delivery)
                  </label>
                  <input
                    id="prof-address"
                    type="text"
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                    placeholder="Street, area, city, postal code"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                  />
                </div>

                {user.role === 'SHOPKEEPER' && (
                  <>
                    <div className="sm:col-span-2 pt-3 border-t border-[#E4DFD5]">
                      <h3 className="text-sm font-semibold text-[#1B1F1C]">Shopkeeper details</h3>
                    </div>
                    <div>
                      <label htmlFor="shop-name" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        Shop name
                      </label>
                      <input
                        id="shop-name"
                        type="text"
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                    <div>
                      <label htmlFor="shop-hood" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        Neighborhood / market
                      </label>
                      <input
                        id="shop-hood"
                        type="text"
                        value={shopNeighborhood}
                        onChange={(e) => setShopNeighborhood(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                    <div>
                      <label htmlFor="shop-gst" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        GST / shop registration number
                      </label>
                      <input
                        id="shop-gst"
                        type="text"
                        value={shopGst}
                        onChange={(e) => setShopGst(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                    <div>
                      <label htmlFor="shop-budget" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        Max purchase budget per item (INR)
                      </label>
                      <input
                        id="shop-budget"
                        type="number"
                        min={0}
                        value={shopBudget}
                        onChange={(e) => setShopBudget(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 font-mono text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md tabular-nums focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-medium text-[#5A625B] mb-2">Preferred buying categories</p>
                      <div className="flex flex-wrap gap-2">
                        {SHOP_CATEGORIES.map((cat) => {
                          const active = shopCategories.includes(cat);
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => toggleShopCategory(cat)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
                                active
                                  ? 'bg-[#1F4A38] text-white border-[#1F4A38]'
                                  : 'bg-[#FAF8F4] text-[#5A625B] border-[#E4DFD5]'
                              }`}
                            >
                              {cat}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="shop-desc" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        About your shop
                      </label>
                      <textarea
                        id="shop-desc"
                        rows={3}
                        value={profileDescription}
                        onChange={(e) => setProfileDescription(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md resize-none focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                  </>
                )}

                {user.role === 'NGO' && (
                  <>
                    <div className="sm:col-span-2 pt-3 border-t border-[#E4DFD5]">
                      <h3 className="text-sm font-semibold text-[#1B1F1C]">Organization / NGO details</h3>
                    </div>
                    <div>
                      <label htmlFor="ngo-name" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        Organization name
                      </label>
                      <input
                        id="ngo-name"
                        type="text"
                        value={ngoOrgName}
                        onChange={(e) => setNgoOrgName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                    <div>
                      <label htmlFor="ngo-reg" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        Registration number
                      </label>
                      <input
                        id="ngo-reg"
                        type="text"
                        value={ngoRegNumber}
                        onChange={(e) => setNgoRegNumber(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="ngo-focus" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        Primary focus area
                      </label>
                      <input
                        id="ngo-focus"
                        type="text"
                        value={ngoFocusArea}
                        onChange={(e) => setNgoFocusArea(e.target.value)}
                        placeholder="e.g., Winter Relief, Youth Education"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="ngo-desc" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                        Mission & donation guidelines
                      </label>
                      <textarea
                        id="ngo-desc"
                        rows={3}
                        value={profileDescription}
                        onChange={(e) => setProfileDescription(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md resize-none focus:outline-none focus:border-[#1F4A38]"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={busy || profileName.trim().length < 2 || profileCity.trim().length < 2}
                  onClick={handleSaveProfile}
                  className="px-6 py-3 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] disabled:opacity-50 rounded-md cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="mt-6 space-y-8">
          {!user ? (
            <div className="bg-white border border-[#E4DFD5] p-8 space-y-5">
              <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">Explore with a workspace role</h2>
              <p className="text-sm text-[#5A625B] max-w-[54ch]">
                Sign in with your own account or enter a live demo profile to manage uploaded garments, submit shopkeeper offers, or post NGO wishlists.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onDemoSignIn('USER').then(() => setTab('overview'))}
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                >
                  Member Demo (Ananya)
                </button>
                <button
                  type="button"
                  onClick={() => onDemoSignIn('SHOPKEEPER').then(() => setTab('overview'))}
                  className="px-4 py-2.5 text-xs font-medium text-[#1B1F1C] bg-[#FAF8F4] border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
                >
                  Shopkeeper Demo (Velvet Loop)
                </button>
                <button
                  type="button"
                  onClick={() => onDemoSignIn('NGO').then(() => setTab('overview'))}
                  className="px-4 py-2.5 text-xs font-medium text-[#1B1F1C] bg-[#FAF8F4] border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
                >
                  NGO Demo (Asha Warmth)
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-white border border-[#E4DFD5] p-6">
                <h2 className="text-sm font-semibold text-[#1B1F1C] mb-4">My garments</h2>
                {summary?.myGarments.length ? (
                  <div className="divide-y divide-[#E4DFD5]">
                    {summary.myGarments.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onSelectGarment(g.id)}
                        className="w-full py-3 text-left flex items-center justify-between gap-4 hover:text-[#1F4A38] cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#1B1F1C]">{g.title}</p>
                          <p className="text-xs text-[#5A625B] capitalize">
                            {PATHWAY_LABELS[g.chosenPathway]} · {g.status.toLowerCase().replace('_', ' ')}
                          </p>
                        </div>
                        <span className="font-mono text-xs tabular-nums text-[#1B1F1C]">{formatInr(g.askingPrice)}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#5A625B]">No garments uploaded under this role yet.</p>
                )}
              </div>

              <div className="bg-white border border-[#E4DFD5] p-6">
                <h2 className="text-sm font-semibold text-[#1B1F1C] mb-4">
                  {user.role === 'SHOPKEEPER' ? 'Offers submitted' : 'Offers received'}
                </h2>
                {(user.role === 'SHOPKEEPER' ? summary?.myOffersSent : summary?.myOffersReceived)?.length ? (
                  <div className="divide-y divide-[#E4DFD5] text-xs">
                    {(user.role === 'SHOPKEEPER' ? summary?.myOffersSent : summary?.myOffersReceived)?.map((o) => (
                      <div key={o.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <p className="font-medium text-[#1B1F1C]">{o.shopName}</p>
                          <p className="text-[#5A625B] mt-0.5 capitalize">
                            {o.offerType === 'CASH' ? 'Cash' : 'Store credit'} · {o.status.toLowerCase()}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-medium text-[#1F4A38] tabular-nums">
                          {formatInr(o.offerAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#5A625B]">No offers recorded yet.</p>
                )}
              </div>

              <div className="bg-white border border-[#E4DFD5] p-6 lg:col-span-2">
                <h2 className="text-sm font-semibold text-[#1B1F1C] mb-4">Orders, donations & tailor bookings</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                  <div>
                    <p className="font-medium text-[#5A625B] mb-2">Orders ({summary?.myOrders.length || 0})</p>
                    {summary?.myOrders.map((ord) => (
                      <p key={ord.id} className="py-1.5 text-[#1B1F1C]">
                        {ord.garmentTitle} · {formatInr(ord.amount)}
                      </p>
                    ))}
                  </div>
                  <div>
                    <p className="font-medium text-[#5A625B] mb-2">Donations ({summary?.myDonations.length || 0})</p>
                    {summary?.myDonations.map((d) => (
                      <p key={d.id} className="py-1.5 text-[#1B1F1C]">
                        {d.garmentTitle} → {d.ngoName}
                      </p>
                    ))}
                  </div>
                  <div>
                    <p className="font-medium text-[#5A625B] mb-2">Tailor requests ({summary?.myBookings.length || 0})</p>
                    {summary?.myBookings.map((b) => (
                      <p key={b.id} className="py-1.5 text-[#1B1F1C]">
                        {b.conceptTitle} · {b.tailorName}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: IMPACT ANALYTICS */}
      {tab === 'impact' && (
        <div className="mt-6 space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E4DFD5] border border-[#E4DFD5]">
            <div className="bg-white p-6">
              <p className="font-mono text-2xl font-medium text-[#1B1F1C] tabular-nums">
                {overview?.stats.itemsCirculated || 153}
              </p>
              <p className="mt-1 text-xs text-[#5A625B]">Garments diverted from landfill</p>
            </div>
            <div className="bg-white p-6">
              <p className="font-mono text-2xl font-medium text-[#1B1F1C] tabular-nums">
                {((overview?.stats.waterSavedLiters || 334000) / 1000).toFixed(0)}k L
              </p>
              <p className="mt-1 text-xs text-[#5A625B]">Estimated water conserved</p>
            </div>
            <div className="bg-white p-6">
              <p className="font-mono text-2xl font-medium text-[#1F4A38] tabular-nums">
                {overview?.stats.co2SavedKg.toLocaleString('en-IN') || '1,194'} kg
              </p>
              <p className="mt-1 text-xs text-[#5A625B]">Estimated CO2 offset</p>
            </div>
            <div className="bg-white p-6">
              <p className="font-mono text-2xl font-medium text-[#1B1F1C] tabular-nums">
                {overview?.stats.totalDonations || 87}
              </p>
              <p className="mt-1 text-xs text-[#5A625B]">Completed NGO donations</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-white border border-[#E4DFD5] p-6">
              <h2 className="text-sm font-semibold text-[#1B1F1C] mb-1">Active garments by pathway</h2>
              <p className="text-xs text-[#5A625B] mb-6">Live catalog distribution across ReWear’s four options</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pathwayData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD5" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5A625B' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5A625B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: '#fff', border: '1px solid #E4DFD5', fontSize: 12 }}
                    />
                    <Bar dataKey="count" fill="#1F4A38" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#E4DFD5] p-6">
              <h2 className="text-sm font-semibold text-[#1B1F1C] mb-1">Monthly CO2 emissions avoided (kg)</h2>
              <p className="text-xs text-[#5A625B] mb-6">Estimated savings from extending garment lifecycles</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyImpact}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4DFD5" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#5A625B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#5A625B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: '#fff', border: '1px solid #E4DFD5', fontSize: 12 }}
                    />
                    <Bar dataKey="co2" fill="#5A7E6B" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="mt-6 bg-white border border-[#E4DFD5] p-6">
          <h2 className="text-sm font-semibold text-[#1B1F1C] mb-4">Activity notifications</h2>
          {!user ? (
            <p className="text-sm text-[#5A625B]">Sign in or choose a demo profile to view offer and donation alerts.</p>
          ) : !summary?.notifications.length ? (
            <p className="text-sm text-[#5A625B]">You’re all caught up.</p>
          ) : (
            <div className="divide-y divide-[#E4DFD5]">
              {summary.notifications.map((n) => (
                <div key={n.id} className="py-4 flex items-start justify-between gap-4">
                  <div>
                    <p className={`text-sm ${n.isRead ? 'text-[#5A625B]' : 'font-semibold text-[#1B1F1C]'}`}>
                      {n.title}
                    </p>
                    <p className="text-xs text-[#5A625B] mt-1">{n.message}</p>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="text-xs font-medium text-[#1F4A38] whitespace-nowrap cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: AUTH / ROLE SWITCH */}
      {tab === 'auth' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 bg-white border border-[#E4DFD5] p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-4 border-b border-[#E4DFD5] pb-4 text-sm font-medium">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`cursor-pointer ${authMode === 'login' ? 'text-[#1F4A38]' : 'text-[#5A625B]'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className={`cursor-pointer ${authMode === 'register' ? 'text-[#1F4A38]' : 'text-[#5A625B]'}`}
              >
                Create Account
              </button>
            </div>

            {authMode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A625B] mb-1">Full name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E4DFD5] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625B] mb-1">Role</label>
                  <select
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as 'USER' | 'SHOPKEEPER' | 'NGO')}
                    className="w-full px-3 py-2 text-sm border border-[#E4DFD5] rounded-md"
                  >
                    <option value="USER">Clothing Owner / Buyer</option>
                    <option value="SHOPKEEPER">Partner Shopkeeper</option>
                    <option value="NGO">Verified NGO / Shelter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625B] mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E4DFD5] rounded-md"
                  />
                </div>
                {regRole !== 'USER' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#5A625B] mb-1">
                        {regRole === 'SHOPKEEPER' ? 'Shop name' : 'Organization name'}
                      </label>
                      <input
                        type="text"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E4DFD5] rounded-md"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#5A625B] mb-1">
                        {regRole === 'SHOPKEEPER' ? 'GST / Registration number' : 'NGO registration ID'}
                      </label>
                      <input
                        type="text"
                        value={regNumber}
                        onChange={(e) => setRegNumber(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E4DFD5] rounded-md"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A625B] mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2 text-sm border border-[#E4DFD5] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625B] mb-1">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-[#E4DFD5] rounded-md"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={authMode === 'login' ? handleLogin : handleRegister}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Register Account'}
            </button>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E4DFD5] p-6 space-y-4">
            <h2 className="font-display text-xl font-medium text-[#1B1F1C]">Quick demo roles</h2>
            <p className="text-xs text-[#5A625B] leading-relaxed">
              Test every workflow immediately without creating an account. Demo sessions use server-signed tokens held only in memory.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onDemoSignIn('USER').then(() => setTab('overview'))}
                className="w-full py-2.5 px-4 text-left text-xs font-medium bg-[#FAF8F4] border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
              >
                <span className="font-semibold text-[#1B1F1C] block">Clothing Owner · Ananya Deshmukh</span>
                <span className="text-[#5A625B]">Upload items, compare shop bids, accept offers</span>
              </button>
              <button
                type="button"
                onClick={() => onDemoSignIn('SHOPKEEPER').then(() => setTab('overview'))}
                className="w-full py-2.5 px-4 text-left text-xs font-medium bg-[#FAF8F4] border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
              >
                <span className="font-semibold text-[#1B1F1C] block">Partner Shop · Velvet Loop Boutique</span>
                <span className="text-[#5A625B]">Browse live feed, submit cash & credit offers</span>
              </button>
              <button
                type="button"
                onClick={() => onDemoSignIn('NGO').then(() => setTab('overview'))}
                className="w-full py-2.5 px-4 text-left text-xs font-medium bg-[#FAF8F4] border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
              >
                <span className="font-semibold text-[#1B1F1C] block">Verified NGO · Asha Warmth Shelter</span>
                <span className="text-[#5A625B]">Post urgent wishlists, approve incoming pickups</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ADMIN CONSOLE */}
      {tab === 'admin' && (
        <div className="mt-6">
          {user?.role !== 'ADMIN' ? (
            <div className="max-w-md bg-white border border-[#E4DFD5] p-6 sm:p-8 space-y-4">
              <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">
                {adminSetup && !adminSetup.envConfigured && !adminSetup.claimed
                  ? 'Set initial Admin password'
                  : 'Admin verification login'}
              </h2>
              <p className="text-xs leading-relaxed text-[#5A625B]">
                {adminSetup && !adminSetup.envConfigured && !adminSetup.claimed
                  ? 'No Admin passcode is configured yet. Choose a passcode (min 6 characters) to claim the Admin verification console once.'
                  : 'Enter your Admin passcode to verify pending partner shops and NGOs.'}
              </p>
              <input
                type="password"
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Admin passcode"
                className="w-full px-3.5 py-2.5 text-sm border border-[#E4DFD5] rounded-md"
              />
              <button
                type="button"
                disabled={busy || adminPasscode.length < 6}
                onClick={handleAdminAccess}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer disabled:opacity-50"
              >
                {adminSetup && !adminSetup.envConfigured && !adminSetup.claimed ? 'Claim Admin Access' : 'Unlock Console'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-white border border-[#E4DFD5] p-6">
                <h2 className="text-sm font-semibold text-[#1B1F1C] mb-4">
                  Pending partner shops ({pendingShops.length})
                </h2>
                {pendingShops.length === 0 ? (
                  <p className="text-xs text-[#5A625B] inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-[#1F4A38]" aria-hidden="true" /> All shops verified.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4DFD5]">
                    {pendingShops.map((shop) => (
                      <div key={shop.id} className="py-4 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-[#1B1F1C]">{shop.shopName}</p>
                          <p className="text-xs text-[#5A625B]">
                            {shop.city} · GST {shop.gstNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleVerify('shop', shop.id)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1F4A38] rounded-md cursor-pointer"
                        >
                          Verify
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E4DFD5] p-6">
                <h2 className="text-sm font-semibold text-[#1B1F1C] mb-4">
                  Pending NGOs ({pendingNgos.length})
                </h2>
                {pendingNgos.length === 0 ? (
                  <p className="text-xs text-[#5A625B] inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-[#1F4A38]" aria-hidden="true" /> All organizations verified.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4DFD5]">
                    {pendingNgos.map((ngo) => (
                      <div key={ngo.id} className="py-4 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-[#1B1F1C]">{ngo.orgName}</p>
                          <p className="text-xs text-[#5A625B]">
                            {ngo.city} · Reg {ngo.regNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleVerify('ngo', ngo.id)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1F4A38] rounded-md cursor-pointer"
                        >
                          Verify
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
