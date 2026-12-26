import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, CheckCircle2, MapPin, Package, ReceiptText, Search, ShoppingBag, Truck, Upload, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  CATEGORIES,
  formatInr,
  type Garment,
  type GarmentPathway,
  type OrderRecord,
  type PublicUser,
  type ShopkeeperProfile,
} from '../lib/types';
import { GarmentImage } from './GarmentImage';

interface PartnerShopsViewProps {
  user: PublicUser | null;
  onDemoSignIn: (role: 'USER' | 'SHOPKEEPER' | 'NGO') => Promise<void>;
  onSelectGarment: (garmentId: string) => void;
  onGlobalRefresh: () => Promise<void>;
}

type ShopTab = 'buy' | 'sell';
type SellMethod = 'SHOPKEEPER_AUCTION' | 'SELL_P2P';

export function PartnerShopsView({
  user,
  onDemoSignIn,
  onSelectGarment,
  onGlobalRefresh,
}: PartnerShopsViewProps) {
  const [activeTab, setActiveTab] = useState<ShopTab>('buy');
  const [feed, setFeed] = useState<Garment[]>([]);
  const [shops, setShops] = useState<ShopkeeperProfile[]>([]);
  const [category, setCategory] = useState<string>('All');
  const [minCondition, setMinCondition] = useState<number>(1);
  const [listingType, setListingType] = useState<'ALL' | GarmentPathway>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Buyer / Shopkeeper instant purchase modal (address + payment + receipt + track)
  const [buyTarget, setBuyTarget] = useState<Garment | null>(null);
  const [buyAs, setBuyAs] = useState<'BUYER' | 'SHOPKEEPER'>(
    user?.role === 'SHOPKEEPER' ? 'SHOPKEEPER' : 'BUYER'
  );
  const [shippingAddress, setShippingAddress] = useState<string>(user?.address || '');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [upiId, setUpiId] = useState('');
  const [cardLastFour, setCardLastFour] = useState('');
  const [placedOrders, setPlacedOrders] = useState<OrderRecord[]>([]);
  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);
  const [orderModalTab, setOrderModalTab] = useState<'receipt' | 'track'>('receipt');
  const [modalError, setModalError] = useState('');

  // Sell / Upload a cloth form state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [sellTitle, setSellTitle] = useState('');
  const [sellCategory, setSellCategory] = useState<string>(
    CATEGORIES.find((c) => c !== 'All') || 'Casual Wear'
  );
  const [sellFabric, setSellFabric] = useState('');
  const [sellColor, setSellColor] = useState('');
  const [sellBrand, setSellBrand] = useState('');
  const [sellSize, setSellSize] = useState('M');
  const [sellCity, setSellCity] = useState(user?.city || 'Mumbai');
  const [sellCondition, setSellCondition] = useState(8);
  const [sellPrice, setSellPrice] = useState(1200);
  const [sellMethod, setSellMethod] = useState<SellMethod>('SHOPKEEPER_AUCTION');
  const [sellDescription, setSellDescription] = useState('');
  const [publishing, setPublishing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [feedRes, shopsRes] = await Promise.all([
        apiRequest<{ feed: Garment[] }>(
          `/api/shopkeeper/feed?category=${encodeURIComponent(category === 'All' ? 'ALL' : category)}&minCondition=${minCondition}`
        ),
        apiRequest<{ shopkeepers: ShopkeeperProfile[] }>('/api/shopkeepers'),
      ]);
      setFeed(feedRes.feed);
      setShops(shopsRes.shopkeepers);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load available clothes.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [category, minCondition]);

  useEffect(() => {
    if (user?.address && !shippingAddress) {
      setShippingAddress(user.address);
    }
    if (user?.city) {
      setSellCity(user.city);
    }
    setBuyAs(user?.role === 'SHOPKEEPER' ? 'SHOPKEEPER' : 'BUYER');
  }, [user]);

  const filteredFeed = feed.filter((item) => {
    if (listingType !== 'ALL' && item.chosenPathway !== listingType) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.fabric.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFeedback({ type: 'err', text: 'Please choose a JPEG, PNG, or WebP cloth photo.' });
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setFeedback({ type: 'err', text: 'Photo must be smaller than 6 MB.' });
      return;
    }
    setMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setPreviewUrl(result);
      setImageBase64(result.split(',')[1] || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePublishCloth = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!imageBase64) {
      setFeedback({ type: 'err', text: 'Please upload a photo of your cloth before listing it.' });
      return;
    }
    if (sellTitle.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Please enter a short title for the cloth.' });
      return;
    }
    if (!sellPrice || sellPrice < 50) {
      setFeedback({ type: 'err', text: 'Please enter a valid selling price (at least ₹50).' });
      return;
    }

    setPublishing(true);
    try {
      if (!user) {
        await onDemoSignIn('USER');
      }
      const uploaded = await apiRequest<{ imageUrl: string }>('/api/uploads/image', {
        method: 'POST',
        body: JSON.stringify({ imageBase64, mimeType }),
      });

      const priceVal = Math.round(sellPrice);
      await apiRequest('/api/garments', {
        method: 'POST',
        body: JSON.stringify({
          title: sellTitle.trim(),
          description: sellDescription.trim(),
          category: sellCategory,
          brand: sellBrand.trim() || 'Independent Label',
          size: sellSize,
          fabric: sellFabric.trim() || 'Cotton Blend',
          color: sellColor.trim() || 'Natural',
          city: sellCity.trim() || 'Mumbai',
          conditionScore: sellCondition,
          imageUrl: uploaded.imageUrl,
          estimatedMinPrice: Math.round(priceVal * 0.85),
          estimatedMaxPrice: Math.round(priceVal * 1.15),
          askingPrice: priceVal,
          chosenPathway: sellMethod,
        }),
      });

      setPreviewUrl('');
      setImageBase64('');
      setSellTitle('');
      setSellFabric('');
      setSellColor('');
      setSellBrand('');
      setSellDescription('');
      setSellPrice(1200);
      setActiveTab('buy');
      setFeedback({
        type: 'ok',
        text:
          sellMethod === 'SHOPKEEPER_AUCTION'
            ? 'Your cloth is now live for shopkeeper bids and direct purchase!'
            : 'Your cloth is now live for buyers and shopkeepers to purchase!',
      });
      await loadData();
      await onGlobalRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not publish your cloth.' });
    } finally {
      setPublishing(false);
    }
  };

  const openBuyModal = (item: Garment) => {
    setFeedback(null);
    setModalError('');
    setBuyTarget(item);
    setBuyAs(user?.role === 'SHOPKEEPER' ? 'SHOPKEEPER' : 'BUYER');
    setShippingAddress(user?.address || '');
    setPaymentMethod('UPI');
  };

  const handleConfirmPurchase = async (e: FormEvent) => {
    e.preventDefault();
    if (!buyTarget) return;
    if (shippingAddress.trim().length < 6) {
      setModalError('Please enter a complete delivery address (at least 6 characters).');
      return;
    }
    setSubmitting(true);
    setModalError('');
    setFeedback(null);
    try {
      if (buyAs === 'SHOPKEEPER' && user?.role !== 'SHOPKEEPER') {
        await onDemoSignIn('SHOPKEEPER');
      } else if (!user) {
        await onDemoSignIn('USER');
      }
      const res = await apiRequest<{ order: OrderRecord; garment: Garment }>(`/api/garments/${buyTarget.id}/buy`, {
        method: 'POST',
        body: JSON.stringify({
          shippingAddress: shippingAddress.trim(),
          paymentMethod,
          buyerType: buyAs,
        }),
      });
      setPlacedOrders((prev) => [res.order, ...prev]);
      setBuyTarget(null);
      setActiveOrder(res.order);
      setOrderModalTab('receipt');
      setUpiId('');
      setCardLastFour('');
      await loadData();
      await onGlobalRefresh();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Could not complete purchase. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12 animate-fade-up">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E4DFD5]">
        <div>
          <p className="text-xs font-medium text-[#1F4A38] mb-2">Partner Shops & Direct Exchange</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1B1F1C] tracking-tight text-balance">
            Sell your clothes or buy verified pieces directly.
          </h1>
        </div>

        {/* Mode switcher: Buy vs Sell */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setActiveTab('buy');
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'buy' ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B] hover:text-[#1B1F1C]'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Buy Clothes ({feed.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('sell');
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'sell' ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B] hover:text-[#1B1F1C]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sell a Cloth</span>
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`mt-6 p-4 text-sm border ${
            feedback.type === 'ok'
              ? 'bg-[#EDF3EF] border-[#C6DDD0] text-[#1F4A38]'
              : 'bg-[#FBF3E8] border-[#E5C9A3] text-[#7A440A]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ── SELL A CLOTH TAB ─────────────────────────────────── */}
      {activeTab === 'sell' && (
        <form
          onSubmit={handlePublishCloth}
          className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          {/* Left: Cloth Image Upload */}
          <div className="lg:col-span-5 bg-white border border-[#E4DFD5] p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl font-medium text-[#1B1F1C]">Upload cloth photo</h2>
              <p className="mt-1 text-xs text-[#5A625B]">Clear daylight photos help buyers and shopkeepers decide faster.</p>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className="border border-dashed border-[#C7C0B3] bg-[#FAF8F4] hover:border-[#1F4A38] transition-colors cursor-pointer overflow-hidden"
            >
              {previewUrl ? (
                <div className="aspect-[4/3] w-full bg-[#F2EFE9]">
                  <img src={previewUrl} alt="Uploaded cloth preview" className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="aspect-[4/3] flex flex-col items-center justify-center px-6 text-center">
                  <Upload className="w-7 h-7 stroke-[1.4] text-[#1F4A38] mb-3" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#1B1F1C]">Click to upload cloth image</p>
                  <p className="mt-1 text-xs text-[#5A625B]">JPEG, PNG, or WebP up to 6 MB</p>
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            {previewUrl && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-[#1F4A38] underline cursor-pointer"
              >
                Change photo
              </button>
            )}
          </div>

          {/* Right: Cloth Details, Price & Method to Sell */}
          <div className="lg:col-span-7 bg-white border border-[#E4DFD5] p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">Cloth information & selling method</h2>
              <p className="mt-1 text-xs text-[#5A625B]">Fill in the garment details, set your price, and choose how buyers or shopkeepers can purchase it.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="sell-title" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Cloth name / title
                </label>
                <input
                  id="sell-title"
                  type="text"
                  required
                  value={sellTitle}
                  onChange={(e) => setSellTitle(e.target.value)}
                  placeholder="e.g., Handloom Linen Blazer, Vintage Denim Jacket"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div>
                <label htmlFor="sell-category" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Category
                </label>
                <select
                  id="sell-category"
                  value={sellCategory}
                  onChange={(e) => setSellCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sell-size" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Size
                </label>
                <select
                  id="sell-size"
                  value={sellSize}
                  onChange={(e) => setSellSize(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md"
                >
                  {['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sell-fabric" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Fabric / material
                </label>
                <input
                  id="sell-fabric"
                  type="text"
                  value={sellFabric}
                  onChange={(e) => setSellFabric(e.target.value)}
                  placeholder="e.g., Pure Silk, Cotton, Denim"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div>
                <label htmlFor="sell-color" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Color
                </label>
                <input
                  id="sell-color"
                  type="text"
                  value={sellColor}
                  onChange={(e) => setSellColor(e.target.value)}
                  placeholder="e.g., Indigo, Emerald, Ivory"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div>
                <label htmlFor="sell-brand" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Brand (optional)
                </label>
                <input
                  id="sell-brand"
                  type="text"
                  value={sellBrand}
                  onChange={(e) => setSellBrand(e.target.value)}
                  placeholder="e.g., Fabindia, Levi's, Local Tailor"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div>
                <label htmlFor="sell-city" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  City
                </label>
                <input
                  id="sell-city"
                  type="text"
                  value={sellCity}
                  onChange={(e) => setSellCity(e.target.value)}
                  placeholder="Mumbai"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div>
                <label htmlFor="sell-price" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Selling price (INR)
                </label>
                <input
                  id="sell-price"
                  type="number"
                  min={50}
                  step={50}
                  required
                  value={sellPrice}
                  onChange={(e) => setSellPrice(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 font-mono text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md tabular-nums focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div>
                <label htmlFor="sell-condition" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Condition ({sellCondition}/10)
                </label>
                <select
                  id="sell-condition"
                  value={sellCondition}
                  onChange={(e) => setSellCondition(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md"
                >
                  {[10, 9, 8, 7, 6, 5].map((score) => (
                    <option key={score} value={score}>
                      {score}/10 {score >= 9 ? '(Like new)' : score >= 7 ? '(Gently worn)' : '(Good vintage)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <p className="block text-xs font-medium text-[#5A625B] mb-2">Method to sell</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSellMethod('SHOPKEEPER_AUCTION')}
                    className={`p-4 text-left border rounded-md transition-colors cursor-pointer ${
                      sellMethod === 'SHOPKEEPER_AUCTION'
                        ? 'border-[#1F4A38] bg-[#EDF3EF]'
                        : 'border-[#E4DFD5] bg-[#FAF8F4] hover:border-[#1F4A38]/60'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#1B1F1C]">Open for Shopkeeper Bids</p>
                    <p className="mt-1 text-xs text-[#5A625B]">
                      Partner shops compete with cash or store-credit offers, and buyers can also buy directly.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSellMethod('SELL_P2P')}
                    className={`p-4 text-left border rounded-md transition-colors cursor-pointer ${
                      sellMethod === 'SELL_P2P'
                        ? 'border-[#1F4A38] bg-[#EDF3EF]'
                        : 'border-[#E4DFD5] bg-[#FAF8F4] hover:border-[#1F4A38]/60'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#1B1F1C]">Direct Fixed-Price Sale</p>
                    <p className="mt-1 text-xs text-[#5A625B]">
                      Buyers and shopkeepers can pay your listed price immediately with delivery address checkout.
                    </p>
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="sell-desc" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Cloth details & condition notes
                </label>
                <textarea
                  id="sell-desc"
                  rows={3}
                  value={sellDescription}
                  onChange={(e) => setSellDescription(e.target.value)}
                  placeholder="Describe fit, how often worn, wash care, or any small marks..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md resize-none focus:outline-none focus:border-[#1F4A38]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={publishing}
              className="w-full py-3.5 px-5 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] disabled:opacity-50 rounded-md cursor-pointer"
            >
              {publishing ? 'Publishing cloth...' : `List Cloth for Sale · ${formatInr(sellPrice || 0)}`}
            </button>
          </div>
        </form>
      )}

      {/* ── BUY CLOTHES / SHOPKEEPER FEED TAB ────────────────── */}
      {activeTab === 'buy' && (
        <>
          {/* Filter & Search bar */}
          <div className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#5A625B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search cloth, fabric, city..."
                  aria-label="Search clothes for sale"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E4DFD5] rounded-md text-[#1B1F1C] focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <select
                aria-label="Filter by listing type"
                value={listingType}
                onChange={(e) => setListingType(e.target.value as 'ALL' | GarmentPathway)}
                className="px-3 py-2 text-xs font-medium bg-white border border-[#E4DFD5] rounded-md"
              >
                <option value="ALL">All Selling Methods</option>
                <option value="SELL_P2P">Direct Sale</option>
                <option value="SHOPKEEPER_AUCTION">Open for Shop Bids</option>
              </select>

              <select
                aria-label="Filter by category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2 text-xs font-medium bg-white border border-[#E4DFD5] rounded-md"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by minimum condition"
                value={minCondition}
                onChange={(e) => setMinCondition(Number(e.target.value))}
                className="px-3 py-2 text-xs font-medium bg-white border border-[#E4DFD5] rounded-md"
              >
                <option value={1}>Any condition</option>
                <option value={7}>7/10 or better</option>
                <option value={8}>8/10 or better</option>
                <option value={9}>9/10 or better</option>
              </select>
            </div>

            {user?.role !== 'SHOPKEEPER' ? (
              <button
                type="button"
                onClick={() => onDemoSignIn('SHOPKEEPER')}
                className="px-4 py-2 text-xs font-semibold text-[#1F4A38] bg-[#EDF3EF] hover:bg-[#DFEBE4] rounded-md whitespace-nowrap cursor-pointer self-start lg:self-auto"
              >
                Switch to Shopkeeper Demo
              </button>
            ) : (
              <span className="text-xs font-medium text-[#1F4A38] inline-flex items-center gap-1.5 whitespace-nowrap">
                <Check className="w-4 h-4" aria-hidden="true" /> Signed in as Partner Shopkeeper
              </span>
            )}
          </div>

          {/* Placed orders quick bar for Receipt & Track Order */}
          {placedOrders.length > 0 && (
            <div className="mb-6 bg-[#EDF3EF] border border-[#C6DDD0] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#1F4A38]">Your recent orders</p>
              <div className="divide-y divide-[#C6DDD0]">
                {placedOrders.map((ord) => (
                  <div key={ord.id} className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-semibold text-[#1B1F1C]">{ord.garmentTitle}</span>
                      <span className="text-[#5A625B] ml-2 font-mono">{ord.id}</span>
                      <span className="text-[#1F4A38] font-medium ml-2 tabular-nums">
                        {formatInr(ord.amount)} · {ord.paymentMethod}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveOrder(ord);
                          setOrderModalTab('receipt');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-[#1F4A38] bg-white border border-[#C6DDD0] rounded-md cursor-pointer hover:border-[#1F4A38]"
                      >
                        <ReceiptText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Receipt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveOrder(ord);
                          setOrderModalTab('track');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Track Order</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* All Available Clothes List */}
          {loading ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-44 bg-[#EAE5DC] animate-pulse" />
              ))}
            </div>
          ) : filteredFeed.length === 0 ? (
            <div className="bg-white border border-[#E4DFD5] p-12 text-center">
              <p className="font-display text-xl text-[#1B1F1C]">No clothes match your current filters</p>
              <p className="mt-1.5 text-sm text-[#5A625B]">Clear filters or upload a cloth to list it for buyers and shopkeepers.</p>
              <button
                type="button"
                onClick={() => setActiveTab('sell')}
                className="mt-5 px-5 py-2.5 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
              >
                Sell a Cloth
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredFeed.map((item) => {
                const offers = item.offers || [];
                const topOffer = offers.length ? Math.max(...offers.map((o) => o.offerAmount)) : 0;
                return (
                  <article
                    key={item.id}
                    className="bg-white border border-[#E4DFD5] grid grid-cols-1 sm:grid-cols-12 overflow-hidden"
                  >
                    <div
                      className="sm:col-span-5 cursor-pointer"
                      onClick={() => onSelectGarment(item.id)}
                    >
                      <GarmentImage src={item.imageUrls[0]} alt={item.title} aspectClass="aspect-[4/3] sm:aspect-auto sm:h-full" />
                    </div>
                    <div className="sm:col-span-7 p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-[#5A625B]">
                          <span>
                            {item.category} · {item.conditionScore}/10
                          </span>
                          <span className="text-[#1F4A38] font-medium">
                            {item.chosenPathway === 'SHOPKEEPER_AUCTION' ? 'Accepting bids' : 'Direct sale'}
                          </span>
                        </div>
                        <h3
                          onClick={() => onSelectGarment(item.id)}
                          className="mt-1.5 text-base font-semibold text-[#1B1F1C] hover:text-[#1F4A38] cursor-pointer"
                        >
                          {item.title}
                        </h3>
                        <p className="mt-1 text-xs text-[#5A625B]">
                          {item.fabric} · Size {item.size} · {item.city}
                        </p>

                        <div className="mt-4 flex items-baseline gap-5 text-xs">
                          <div>
                            <p className="text-[#5A625B]">Selling price</p>
                            <p className="font-mono text-sm font-semibold text-[#1B1F1C] tabular-nums">
                              {formatInr(item.askingPrice)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#5A625B]">Shop offers</p>
                            <p className="font-mono font-medium text-[#1F4A38] tabular-nums">
                              {offers.length > 0 ? `${offers.length} · Top ${formatInr(topOffer)}` : 'None yet'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openBuyModal(item)}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                        >
                          Buy Now
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectGarment(item.id)}
                          className="text-xs font-medium text-[#5A625B] hover:text-[#1B1F1C] cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Verified Partner Shops Directory */}
      <div className="mt-16 pt-10 border-t border-[#E4DFD5]">
        <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">Partner shop directory</h2>
        <p className="mt-1.5 text-sm text-[#5A625B]">Registered circular boutiques actively acquiring garments from members.</p>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          {shops.map((shop) => (
            <div key={shop.id} className="bg-white border border-[#E4DFD5] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#5A625B] inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    {shop.neighborhood}, {shop.city}
                  </span>
                  <span className={shop.isVerified ? 'font-medium text-[#1F4A38]' : 'text-[#9A5B13] font-medium'}>
                    {shop.isVerified ? 'Verified' : 'Pending verification'}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-xl font-medium text-[#1B1F1C]">{shop.shopName}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#5A625B]">{shop.description}</p>
              </div>

              <div className="mt-5 pt-4 border-t border-[#E4DFD5] flex items-center justify-between text-xs text-[#5A625B] tabular-nums">
                <span>Rating {shop.rating.toFixed(1)}</span>
                <span>{shop.completedAcquisitions} acquired</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Buy Now Checkout Modal (Address, Payment UPI/Card/COD, Receipt Preview, Confirm Order) */}
      {buyTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Checkout and confirm order"
            onClick={() => {
              setBuyTarget(null);
              setModalError('');
            }}
          >
            <form
              onSubmit={handleConfirmPurchase}
              noValidate
              className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#FAF8F4] border border-[#E4DFD5] p-6 space-y-5 relative shadow-xl animate-fade-up"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  setBuyTarget(null);
                  setModalError('');
                }}
                aria-label="Close checkout form"
              className="absolute top-4 right-4 text-[#5A625B] hover:text-[#1B1F1C] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div>
              <p className="text-xs text-[#1F4A38] font-medium">Checkout · Confirm Order</p>
              <h3 className="mt-1 font-display text-xl font-medium text-[#1B1F1C]">{buyTarget.title}</h3>
              <p className="mt-0.5 text-xs text-[#5A625B]">
                {buyTarget.fabric} · Size {buyTarget.size} · Condition {buyTarget.conditionScore}/10
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <p className="block text-xs font-medium text-[#5A625B] mb-1.5">Buying as</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setBuyAs('BUYER')}
                    className={`py-2 text-xs font-semibold rounded-md border cursor-pointer ${
                      buyAs === 'BUYER'
                        ? 'bg-[#1F4A38] text-white border-[#1F4A38]'
                        : 'bg-white text-[#5A625B] border-[#E4DFD5]'
                    }`}
                  >
                    Customer / Buyer
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuyAs('SHOPKEEPER')}
                    className={`py-2 text-xs font-semibold rounded-md border cursor-pointer ${
                      buyAs === 'SHOPKEEPER'
                        ? 'bg-[#1F4A38] text-white border-[#1F4A38]'
                        : 'bg-white text-[#5A625B] border-[#E4DFD5]'
                    }`}
                  >
                    Shopkeeper
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="buy-address" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Delivery / shop address
                </label>
                <textarea
                  id="buy-address"
                  rows={2}
                  required
                  value={shippingAddress}
                  onChange={(e) => {
                    setShippingAddress(e.target.value);
                    if (modalError) setModalError('');
                  }}
                  placeholder="House/shop no., street, landmark, city & PIN code..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DFD5] rounded-md resize-none focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div className="space-y-2.5">
                <p className="block text-xs font-medium text-[#5A625B]">Payment method</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'UPI', label: 'UPI' },
                    { id: 'CARD', label: 'Card' },
                    { id: 'COD', label: 'COD' },
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id as 'UPI' | 'CARD' | 'COD')}
                      className={`py-2 px-2 text-xs font-medium rounded-md border cursor-pointer ${
                        paymentMethod === pm.id
                          ? 'bg-[#EDF3EF] text-[#1F4A38] border-[#1F4A38] font-semibold'
                          : 'bg-white text-[#5A625B] border-[#E4DFD5]'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'UPI' && (
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="Enter UPI ID (optional, e.g., name@upi)"
                    className="w-full px-3.5 py-2 text-xs bg-white border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                  />
                )}
                {paymentMethod === 'CARD' && (
                  <input
                    type="text"
                    maxLength={4}
                    value={cardLastFour}
                    onChange={(e) => setCardLastFour(e.target.value.replace(/\D/g, ''))}
                    placeholder="Last 4 digits of card (demo receipt only)"
                    className="w-full px-3.5 py-2 text-xs bg-white border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
                  />
                )}
                {paymentMethod === 'COD' && (
                  <p className="text-xs text-[#5A625B] bg-white border border-[#E4DFD5] rounded-md px-3 py-2">
                    Pay {formatInr(buyTarget.askingPrice)} in cash or UPI upon delivery to your address.
                  </p>
                )}
              </div>

              {/* Order Receipt Summary */}
              <div className="bg-white border border-[#E4DFD5] p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#1B1F1C] mb-1">Receipt summary</p>
                <div className="flex justify-between text-[#5A625B]">
                  <span>Item price</span>
                  <span className="font-mono tabular-nums text-[#1B1F1C]">{formatInr(buyTarget.askingPrice)}</span>
                </div>
                <div className="flex justify-between text-[#5A625B]">
                  <span>Delivery fee</span>
                  <span className="font-medium text-[#1F4A38]">Free</span>
                </div>
                <div className="flex justify-between text-[#5A625B]">
                  <span>Payment method</span>
                  <span className="font-medium text-[#1B1F1C]">
                    {paymentMethod === 'COD' ? 'Cash on Delivery' : paymentMethod}
                  </span>
                </div>
                <div className="pt-2 mt-2 border-t border-[#E4DFD5] flex justify-between text-sm font-semibold text-[#1B1F1C]">
                  <span>Total payable</span>
                  <span className="font-mono tabular-nums">{formatInr(buyTarget.askingPrice)}</span>
                </div>
              </div>
            </div>

            {modalError && (
              <p
                role="alert"
                className="text-xs text-[#7A440A] bg-[#FBF3E8] border border-[#E5C9A3] rounded-md p-3"
              >
                {modalError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] disabled:opacity-50 rounded-md cursor-pointer"
            >
              {submitting ? 'Confirming order...' : `Confirm Order · ${formatInr(buyTarget.askingPrice)}`}
            </button>
          </form>
        </div>,
          document.body
        )}

      {/* Order Receipt & Track Order Modal */}
      {activeOrder &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Order receipt and tracking"
            onClick={() => setActiveOrder(null)}
          >
            <div
              className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#FAF8F4] border border-[#E4DFD5] p-6 space-y-5 relative shadow-xl animate-fade-up"
              onClick={(e) => e.stopPropagation()}
            >
            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              aria-label="Close order details"
              className="absolute top-4 right-4 text-[#5A625B] hover:text-[#1B1F1C] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#1F4A38] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-[#1F4A38]">Order confirmed</p>
                <h3 className="font-display text-2xl font-medium text-[#1B1F1C]">{activeOrder.garmentTitle}</h3>
                <p className="text-xs text-[#5A625B] font-mono mt-0.5">Order ID: {activeOrder.id}</p>
              </div>
            </div>

            {/* Switch between Receipt and Track Order */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2EFE9] rounded-lg">
              <button
                type="button"
                onClick={() => setOrderModalTab('receipt')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  orderModalTab === 'receipt' ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B]'
                }`}
              >
                <ReceiptText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setOrderModalTab('track')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  orderModalTab === 'track' ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B]'
                }`}
              >
                <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Track Order</span>
              </button>
            </div>

            {orderModalTab === 'receipt' ? (
              <div className="bg-white border border-[#E4DFD5] p-5 space-y-3 text-xs">
                <div className="flex justify-between pb-2 border-b border-[#E4DFD5]">
                  <span className="text-[#5A625B]">Date</span>
                  <span className="font-medium text-[#1B1F1C]">
                    {new Date(activeOrder.createdAt).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A625B]">Buyer</span>
                  <span className="font-medium text-[#1B1F1C]">{activeOrder.buyerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A625B]">Item</span>
                  <span className="font-medium text-[#1B1F1C] text-right max-w-[60%]">{activeOrder.garmentTitle}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#5A625B] shrink-0">Delivery address</span>
                  <span className="font-medium text-[#1B1F1C] text-right">{activeOrder.shippingAddress}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A625B]">Payment method</span>
                  <span className="font-medium text-[#1B1F1C]">
                    {activeOrder.paymentMethod === 'COD' ? 'Cash on Delivery' : activeOrder.paymentMethod}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A625B]">Delivery fee</span>
                  <span className="font-medium text-[#1F4A38]">Free</span>
                </div>
                <div className="flex justify-between pt-3 border-t border-[#E4DFD5] text-sm font-semibold text-[#1B1F1C]">
                  <span>Total {activeOrder.paymentMethod === 'COD' ? 'due' : 'paid'}</span>
                  <span className="font-mono tabular-nums">{formatInr(activeOrder.amount)}</span>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-[#E4DFD5] p-5 space-y-5">
                <div className="flex items-center justify-between text-xs text-[#5A625B] pb-3 border-b border-[#E4DFD5]">
                  <span>Status: <strong className="text-[#1F4A38]">{activeOrder.status}</strong></span>
                  <span>Est. delivery: 3–5 days</span>
                </div>
                <ol className="space-y-4">
                  {[
                    {
                      title: 'Order Confirmed',
                      detail: `Verified and received on ${new Date(activeOrder.createdAt).toLocaleDateString('en-IN')}.`,
                      state: 'done',
                      icon: CheckCircle2,
                    },
                    {
                      title: 'Quality Check & Packed',
                      detail: 'Seller is inspecting and packing your cloth safely.',
                      state: 'active',
                      icon: Package,
                    },
                    {
                      title: 'Out for Delivery',
                      detail: `Courier will head to ${activeOrder.shippingAddress}.`,
                      state: 'pending',
                      icon: Truck,
                    },
                    {
                      title: 'Delivered',
                      detail:
                        activeOrder.paymentMethod === 'COD'
                          ? `Pay ${formatInr(activeOrder.amount)} on delivery.`
                          : 'Paid in full via ' + activeOrder.paymentMethod + '.',
                      state: 'pending',
                      icon: Check,
                    },
                  ].map((step, idx) => {
                    const StepIcon = step.icon;
                    return (
                      <li key={step.title} className="flex items-start gap-3">
                        <span
                          className={`w-7 h-7 rounded-md shrink-0 inline-flex items-center justify-center border ${
                            step.state === 'done'
                              ? 'bg-[#1F4A38] text-white border-[#1F4A38]'
                              : step.state === 'active'
                                ? 'bg-[#EDF3EF] text-[#1F4A38] border-[#1F4A38]'
                                : 'bg-[#FAF8F4] text-[#8A918A] border-[#E4DFD5]'
                          }`}
                        >
                          <StepIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <div>
                          <p className={`text-xs font-semibold ${step.state === 'pending' ? 'text-[#5A625B]' : 'text-[#1B1F1C]'}`}>
                            0{idx + 1} · {step.title}
                          </p>
                          <p className="text-xs text-[#5A625B] mt-0.5 leading-snug">{step.detail}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              {orderModalTab === 'receipt' ? (
                <>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 py-2.5 px-4 text-xs font-semibold text-[#1F4A38] bg-white border border-[#1F4A38] hover:bg-[#EDF3EF] rounded-md cursor-pointer"
                  >
                    Print Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderModalTab('track')}
                    className="flex-1 py-2.5 px-4 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                  >
                    Track Order
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setOrderModalTab('receipt')}
                    className="flex-1 py-2.5 px-4 text-xs font-semibold text-[#1F4A38] bg-white border border-[#1F4A38] hover:bg-[#EDF3EF] rounded-md cursor-pointer"
                  >
                    View Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrder(null)}
                    className="flex-1 py-2.5 px-4 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
                  >
                    Done
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}
