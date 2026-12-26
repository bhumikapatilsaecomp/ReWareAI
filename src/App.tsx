import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './lib/api';
import type { AppView, Garment, OverviewResponse, PublicUser } from './lib/types';
import { AccountImpactView } from './components/AccountImpactView';
import { AssistantWidget } from './components/AssistantWidget';
import { CommunityReviewsSection } from './components/CommunityReviewsSection';
import { DonateView } from './components/DonateView';
import { GarmentDetailModal } from './components/GarmentDetailModal';
import { Header } from './components/Header';
import { HeroLanding } from './components/HeroLanding';
import { MarketplaceView } from './components/MarketplaceView';
import { PartnerShopsView } from './components/PartnerShopsView';
import { RestyleView } from './components/RestyleView';
import { UploadHubView } from './components/UploadHubView';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGarmentId, setSelectedGarmentId] = useState<string | null>(null);
  const [preselectedGarmentId, setPreselectedGarmentId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<'USER' | 'BUYER' | 'SHOPKEEPER' | 'NGO' | null>(null);
  const [accountTabRequest, setAccountTabRequest] = useState<{ tab: 'profile' | 'overview'; seq: number }>({
    tab: 'overview',
    seq: 0,
  });
  const [restyleDraft, setRestyleDraft] = useState<{
    previewUrl: string;
    imageBase64: string;
    mimeType: string;
    titleHint: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [ovRes, gRes] = await Promise.all([
        apiRequest<OverviewResponse>('/api/overview'),
        apiRequest<{ garments: Garment[] }>('/api/garments'),
      ]);
      setOverview(ovRes);
      setGarments(gRes.garments);
    } catch (err) {
      console.error('Failed to load marketplace data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDemoSignIn = useCallback(async (role: 'USER' | 'SHOPKEEPER' | 'NGO') => {
    const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    setSelectedRole(role);
  }, []);

  const handleHeaderRoleSignIn = useCallback(
    async (roleLabel: 'USER' | 'BUYER' | 'SHOPKEEPER' | 'NGO') => {
      const apiRole: 'USER' | 'SHOPKEEPER' | 'NGO' = roleLabel === 'BUYER' ? 'USER' : roleLabel;
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/demo-session', {
        method: 'POST',
        body: JSON.stringify({ role: apiRole }),
      });
      setAuthToken(res.token);
      setUser(res.user);
      setSelectedRole(roleLabel);
      setAccountTabRequest((prev) => ({ tab: 'profile', seq: prev.seq + 1 }));
      setActiveView('account');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handlePublished = useCallback(
    async (garment: Garment, nextView?: AppView) => {
      await loadData();
      setRestyleDraft(null);
      setPreselectedGarmentId(garment.id);
      if (nextView) {
        setActiveView(nextView);
      } else {
        setActiveView('home');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [loadData]
  );

  const handleNavigateWithGarment = (view: AppView, garmentId: string) => {
    setRestyleDraft(null);
    setPreselectedGarmentId(garmentId);
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#1B1F1C]">
      <Header
        activeView={activeView}
        user={user}
        selectedRole={selectedRole}
        onNavigate={setActiveView}
        onRoleSignIn={handleHeaderRoleSignIn}
      />

      <main className="flex-1">
        {activeView === 'home' && (
          <>
            <HeroLanding overview={overview} onNavigate={setActiveView} />
            <CommunityReviewsSection />
            <MarketplaceView
              garments={garments}
              loading={loading}
              onSelectGarment={(item) => setSelectedGarmentId(item.id)}
              onOpenUpload={() => setActiveView('upload')}
            />
            {/* Quiet 3-column circular story section */}
            <section className="border-t border-[#E4DFD5] bg-[#FFFFFF]">
              <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-3 gap-10">
                <div>
                  <p className="font-mono text-xs text-[#5A625B] tabular-nums">01</p>
                  <h3 className="mt-2 font-display text-xl font-medium text-[#1B1F1C]">Partner shop bidding</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5A625B]">
                    Skip slow back-and-forth messaging. Verified vintage stores and boutiques compete with transparent cash or store-credit offers and home pickup.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-xs text-[#5A625B] tabular-nums">02</p>
                  <h3 className="mt-2 font-display text-xl font-medium text-[#1B1F1C]">Targeted NGO donations</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5A625B]">
                    Verified shelters publish active seasonal wishlists by size and urgency, ensuring every donated coat, sweater, or kurta meets a real need.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-xs text-[#5A625B] tabular-nums">03</p>
                  <h3 className="mt-2 font-display text-xl font-medium text-[#1B1F1C]">Tailored restyling</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5A625B]">
                    Heirloom silks, raw denim, and cotton drapes deserve second lives. Generate practical alteration blueprints and book independent local tailors.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        {activeView === 'upload' && (
          <UploadHubView
            user={user}
            onDemoSignIn={handleDemoSignIn}
            onPublished={handlePublished}
            onOpenRestyleWithDraft={(draft) => {
              setRestyleDraft(draft);
              setActiveView('restyle');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigate={(view) => {
              setActiveView(view);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeView === 'shops' && (
          <PartnerShopsView
            user={user}
            onDemoSignIn={handleDemoSignIn}
            onSelectGarment={(id) => setSelectedGarmentId(id)}
            onGlobalRefresh={loadData}
          />
        )}

        {activeView === 'donate' && (
          <DonateView
            user={user}
            garments={garments}
            preselectedGarmentId={preselectedGarmentId}
            onDemoSignIn={handleDemoSignIn}
            onGlobalRefresh={loadData}
          />
        )}

        {activeView === 'restyle' && (
          <RestyleView
            user={user}
            garments={garments}
            preselectedGarmentId={preselectedGarmentId}
            uploadedDraft={restyleDraft}
            onUpdateDraft={setRestyleDraft}
            onDemoSignIn={handleDemoSignIn}
          />
        )}

        {activeView === 'account' && (
          <AccountImpactView
            user={user}
            selectedRole={selectedRole}
            requestedTab={accountTabRequest}
            overview={overview}
            onAuthChange={(nextUser) => {
              setUser(nextUser);
              if (!nextUser) setSelectedRole(null);
            }}
            onDemoSignIn={handleDemoSignIn}
            onSelectGarment={(id) => setSelectedGarmentId(id)}
            onGlobalRefresh={loadData}
          />
        )}
      </main>

      <footer className="border-t border-[#E4DFD5] bg-[#FAF8F4]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5A625B]">
          <span className="font-display text-base text-[#1B1F1C]">ReWear</span>
          <div className="flex flex-wrap items-center gap-6">
            <button type="button" onClick={() => setActiveView('home')} className="hover:text-[#1B1F1C] cursor-pointer">
              Marketplace
            </button>
            <button type="button" onClick={() => setActiveView('shops')} className="hover:text-[#1B1F1C] cursor-pointer">
              Partner Shops
            </button>
            <button type="button" onClick={() => setActiveView('donate')} className="hover:text-[#1B1F1C] cursor-pointer">
              Donate
            </button>
            <button type="button" onClick={() => setActiveView('restyle')} className="hover:text-[#1B1F1C] cursor-pointer">
              Restyle
            </button>
            <button type="button" onClick={() => setActiveView('account')} className="hover:text-[#1B1F1C] cursor-pointer">
              Impact & Admin
            </button>
          </div>
          <span>© 2026 ReWear AI</span>
        </div>
      </footer>

      {activeView === 'home' && <AssistantWidget onNavigate={setActiveView} />}

      {selectedGarmentId && (
        <GarmentDetailModal
          garmentId={selectedGarmentId}
          user={user}
          onClose={() => setSelectedGarmentId(null)}
          onUpdated={loadData}
          onDemoSignIn={handleDemoSignIn}
          onNavigateWithGarment={handleNavigateWithGarment}
        />
      )}
    </div>
  );
}
