import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatInr,
  PATHWAY_LABELS,
  type AppView,
  type Garment,
  type PublicUser,
  type ShopkeeperOffer,
} from '../lib/types';
import { GarmentImage } from './GarmentImage';

interface GarmentDetailModalProps {
  garmentId: string;
  user: PublicUser | null;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onDemoSignIn: (role: 'USER' | 'SHOPKEEPER' | 'NGO') => Promise<void>;
  onNavigateWithGarment: (view: AppView, garmentId: string) => void;
}

export function GarmentDetailModal({
  garmentId,
  user,
  onClose,
  onUpdated,
  onDemoSignIn,
  onNavigateWithGarment,
}: GarmentDetailModalProps) {
  const [garment, setGarment] = useState<Garment | null>(null);
  const [offers, setOffers] = useState<ShopkeeperOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [showCheckout, setShowCheckout] = useState(false);
  const [address, setAddress] = useState(user?.address || '22 Carter Road, Bandra West, Mumbai 400050');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    id: string;
    garmentTitle: string;
    buyerName: string;
    amount: number;
    shippingAddress: string;
    paymentMethod: 'UPI' | 'CARD' | 'COD';
    status: string;
    createdAt: string;
  } | null>(null);
  const [postTab, setPostTab] = useState<'receipt' | 'track'>('receipt');

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{ garment: Garment; offers: ShopkeeperOffer[] }>(`/api/garments/${garmentId}`);
      setGarment(data.garment);
      setOffers(data.offers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load garment.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [garmentId]);

  const handleAcceptOffer = async (offerId: string) => {
    setBusy(true);
    setError('');
    try {
      if (!user) await onDemoSignIn('USER');
      await apiRequest(`/api/offers/${offerId}/accept`, { method: 'POST' });
      setNotice('Offer accepted. Competing bids were closed and all parties notified.');
      await loadDetail();
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept offer.');
    } finally {
      setBusy(false);
    }
  };

  const handleDirectBuy = async () => {
    if (address.trim().length < 6) {
      setError('Please enter a complete delivery address (at least 6 characters).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (!user) await onDemoSignIn('USER');
      const res = await apiRequest<{
        order: {
          id: string;
          garmentTitle: string;
          buyerName: string;
          amount: number;
          shippingAddress: string;
          paymentMethod: 'UPI' | 'CARD' | 'COD';
          status: string;
          createdAt: string;
        };
      }>(`/api/garments/${garmentId}/buy`, {
        method: 'POST',
        body: JSON.stringify({ shippingAddress: address.trim(), paymentMethod }),
      });
      setShowCheckout(false);
      setConfirmedOrder(res.order);
      setPostTab('receipt');
      setNotice('Order confirmed! View your receipt or track delivery below.');
      await loadDetail();
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={garment?.title || 'Garment details'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#FAF8F4] border border-[#E4DFD5] max-h-[92vh] overflow-y-auto relative animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close garment details"
          className="absolute top-4 right-4 z-10 w-10 h-10 bg-white border border-[#E4DFD5] flex items-center justify-center text-[#1B1F1C] hover:border-[#1F4A38] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {loading || !garment ? (
          <div className="p-10 text-center text-sm text-[#5A625B]">
            {error || 'Loading garment details...'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left image gallery */}
            <div className="md:col-span-5 bg-[#F2EFE9] border-b md:border-b-0 md:border-r border-[#E4DFD5]">
              <GarmentImage src={garment.imageUrls[0]} alt={garment.title} aspectClass="aspect-[4/3] md:aspect-auto md:h-full md:min-h-[380px]" />
            </div>

            {/* Right contiguous purchase & offers module */}
            <div className="md:col-span-7 p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs text-[#5A625B]">
                  {garment.category} <span aria-hidden="true">·</span> {garment.brand} <span aria-hidden="true">·</span> {garment.city}
                </p>
                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-medium text-[#1B1F1C] pr-8">
                  {garment.title}
                </h2>
                <div className="mt-3 flex flex-wrap items-baseline gap-4">
                  <span className="font-mono text-xl font-medium text-[#1B1F1C] tabular-nums">
                    {formatInr(garment.askingPrice)}
                  </span>
                  <span className="text-xs text-[#5A625B] tabular-nums">
                    AI range {formatInr(garment.estimatedMinPrice)}–{formatInr(garment.estimatedMaxPrice)}
                  </span>
                  <span className="text-xs font-medium text-[#1F4A38] capitalize">
                    {garment.status === 'AVAILABLE' ? PATHWAY_LABELS[garment.chosenPathway] : garment.status.replace('_', ' ').toLowerCase()}
                  </span>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#5A625B]">{garment.description}</p>

              <div className="grid grid-cols-3 gap-4 py-4 border-y border-[#E4DFD5] text-xs">
                <div>
                  <p className="text-[#5A625B]">Fabric</p>
                  <p className="mt-0.5 font-medium text-[#1B1F1C]">{garment.fabric}</p>
                </div>
                <div>
                  <p className="text-[#5A625B]">Condition · Size</p>
                  <p className="mt-0.5 font-medium text-[#1B1F1C] tabular-nums">
                    {garment.conditionScore}/10 · {garment.size}
                  </p>
                </div>
                <div>
                  <p className="text-[#5A625B]">Impact saved</p>
                  <p className="mt-0.5 font-medium text-[#1F4A38] tabular-nums">
                    {garment.waterSavedLiters.toLocaleString('en-IN')} L · {garment.co2SavedKg} kg CO2
                  </p>
                </div>
              </div>

              {error && <p className="text-xs text-[#7A440A] bg-[#FBF3E8] border border-[#E5C9A3] p-3">{error}</p>}
              {notice && (
                <p className="text-xs text-[#1F4A38] bg-[#EDF3EF] border border-[#C6DDD0] p-3 inline-flex items-center gap-2 w-full">
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{notice}</span>
                </p>
              )}

              {/* Post-purchase Receipt & Track Order */}
              {confirmedOrder && (
                <div className="bg-white border border-[#E4DFD5] p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-mono text-[#5A625B]">Order ID: {confirmedOrder.id}</p>
                    <div className="flex gap-1 p-0.5 bg-[#F2EFE9] rounded-md text-xs">
                      <button
                        type="button"
                        onClick={() => setPostTab('receipt')}
                        className={`px-3 py-1 rounded cursor-pointer font-medium ${postTab === 'receipt' ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B]'}`}
                      >
                        Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => setPostTab('track')}
                        className={`px-3 py-1 rounded cursor-pointer font-medium ${postTab === 'track' ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B]'}`}
                      >
                        Track Order
                      </button>
                    </div>
                  </div>
                  {postTab === 'receipt' ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between"><span className="text-[#5A625B]">Buyer</span><span className="font-medium text-[#1B1F1C]">{confirmedOrder.buyerName}</span></div>
                      <div className="flex justify-between gap-4"><span className="text-[#5A625B] shrink-0">Address</span><span className="font-medium text-[#1B1F1C] text-right">{confirmedOrder.shippingAddress}</span></div>
                      <div className="flex justify-between"><span className="text-[#5A625B]">Payment</span><span className="font-medium text-[#1B1F1C]">{confirmedOrder.paymentMethod === 'COD' ? 'Cash on Delivery' : confirmedOrder.paymentMethod}</span></div>
                      <div className="flex justify-between pt-2 border-t border-[#E4DFD5] text-sm font-semibold text-[#1B1F1C]"><span>Total</span><span className="font-mono tabular-nums">{formatInr(confirmedOrder.amount)}</span></div>
                    </div>
                  ) : (
                    <ol className="space-y-2 text-xs text-[#5A625B]">
                      <li className="font-semibold text-[#1F4A38]">01 · Order Confirmed</li>
                      <li className="font-medium text-[#1B1F1C]">02 · Quality Check & Packed (In progress)</li>
                      <li>03 · Out for Delivery to {confirmedOrder.shippingAddress}</li>
                      <li>04 · Delivered (Est. 3–5 days)</li>
                    </ol>
                  )}
                </div>
              )}

              {/* Primary pathways action cluster */}
              {garment.status === 'AVAILABLE' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setShowCheckout((prev) => !prev)}
                      className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                    >
                      Buy Direct · {formatInr(garment.askingPrice)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateWithGarment('donate', garment.id);
                      }}
                      className="px-4 py-2.5 text-xs font-medium text-[#1B1F1C] bg-white border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
                    >
                      Donate to NGO
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateWithGarment('restyle', garment.id);
                      }}
                      className="px-4 py-2.5 text-xs font-medium text-[#1B1F1C] bg-white border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
                    >
                      Restyle with AI
                    </button>
                  </div>

                  {showCheckout && (
                    <div className="p-4 bg-white border border-[#E4DFD5] space-y-3">
                      <p className="text-xs font-semibold text-[#1B1F1C]">Direct checkout</p>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Delivery address & postal code"
                        className="w-full px-3 py-2 text-xs border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                      />
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        {(['UPI', 'CARD', 'COD'] as const).map((method) => (
                          <label key={method} className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="payment"
                              checked={paymentMethod === method}
                              onChange={() => setPaymentMethod(method)}
                            />
                            <span>{method === 'COD' ? 'Cash on Delivery' : method}</span>
                          </label>
                        ))}
                      </div>
                      <div className="pt-2 border-t border-[#E4DFD5] flex justify-between text-xs">
                        <span className="text-[#5A625B]">Receipt total (Free delivery)</span>
                        <span className="font-mono font-semibold text-[#1B1F1C] tabular-nums">{formatInr(garment.askingPrice)}</span>
                      </div>
                      <button
                        type="button"
                        disabled={busy || address.trim().length < 6}
                        onClick={handleDirectBuy}
                        className="w-full px-5 py-2.5 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Confirming...' : `Confirm Order · ${formatInr(garment.askingPrice)}`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Shopkeeper Offers Comparison View */}
              <div className="pt-2">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-[#1B1F1C]">Partner shop offers</h3>
                  <span className="text-xs text-[#5A625B] tabular-nums">{offers.length} received</span>
                </div>

                {offers.length === 0 ? (
                  <p className="text-xs text-[#5A625B] py-4 border-t border-[#E4DFD5]">
                    No shopkeeper offers yet. Partner boutiques can bid directly from the Partner Shops tab.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4DFD5] border-y border-[#E4DFD5] bg-white">
                    {offers.map((offer) => (
                      <div key={offer.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#1B1F1C]">{offer.shopName}</span>
                            <span className="text-xs text-[#5A625B] tabular-nums">
                              {offer.shopCity} · {offer.shopRating.toFixed(1)} rating
                            </span>
                          </div>
                          <p className="text-xs text-[#5A625B] mt-1">
                            {offer.offerType === 'CASH' ? 'Cash payout' : 'Store credit'} ·{' '}
                            {offer.pickupOption === 'HOME_PICKUP' ? 'Home pickup included' : 'Drop-off at shop'}
                          </p>
                          <p className="text-xs text-[#1B1F1C]/80 mt-1">{offer.message}</p>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <span className="font-mono text-base font-medium text-[#1B1F1C] tabular-nums">
                            {formatInr(offer.offerAmount)}
                          </span>
                          {offer.status === 'PENDING' && garment.status === 'AVAILABLE' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleAcceptOffer(offer.id)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              Accept Offer
                            </button>
                          ) : (
                            <span
                              className={`text-xs font-medium capitalize ${
                                offer.status === 'ACCEPTED' ? 'text-[#1F4A38]' : 'text-[#5A625B]'
                              }`}
                            >
                              {offer.status.toLowerCase()}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
