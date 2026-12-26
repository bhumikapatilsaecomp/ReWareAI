export type UserRole = 'USER' | 'SHOPKEEPER' | 'NGO' | 'ADMIN';
export type GarmentPathway = 'SELL_P2P' | 'SHOPKEEPER_AUCTION' | 'DONATE' | 'RESTYLE';
export type GarmentStatus = 'AVAILABLE' | 'OFFER_ACCEPTED' | 'DONATED' | 'SOLD' | 'RESTYLED';
export type OfferType = 'CASH' | 'STORE_CREDIT';
export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';
export type DonationStatus = 'REQUESTED' | 'APPROVED' | 'PICKED_UP' | 'COMPLETED';
export type UrgencyLevel = 'URGENT' | 'HIGH' | 'STANDARD';

export type AppView = 'home' | 'shops' | 'donate' | 'restyle' | 'account' | 'upload';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  city: string;
  address: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface ShopkeeperProfile {
  id: string;
  userId: string;
  shopName: string;
  description: string;
  city: string;
  neighborhood: string;
  preferredCategories: string[];
  minConditionScore: number;
  maxBudgetInr: number;
  isVerified: boolean;
  rating: number;
  completedAcquisitions: number;
  gstNumber: string;
}

export interface NgoWishlist {
  id: string;
  ngoId: string;
  title: string;
  category: string;
  sizeRange: string;
  quantityNeeded: number;
  quantityFulfilled: number;
  urgency: UrgencyLevel;
  notes: string;
  createdAt: string;
}

export interface NgoProfile {
  id: string;
  userId: string;
  orgName: string;
  regNumber: string;
  city: string;
  address?: string;
  phone?: string;
  description: string;
  focusArea: string;
  isVerified: boolean;
  acceptedDonations: number;
  wishlists?: NgoWishlist[];
}

export interface RestyleIdea {
  title: string;
  summary: string;
  difficulty: 'Easy' | 'Intermediate' | 'Master Tailor';
  estimatedTailorCostInr: number;
  materials: string[];
  steps: string[];
}

export interface AiAnalysis {
  id?: string;
  garmentId?: string;
  title?: string;
  brandGuess?: string;
  fabric?: string;
  suggestedPriceMin: number;
  suggestedPriceMax: number;
  fabricGuess?: string;
  conditionScore: number;
  conditionNotes: string;
  color: string;
  category: string;
  sustainabilityScore: number;
  waterSavedLiters: number;
  co2SavedKg: number;
  suggestedPathway: GarmentPathway;
  pathwayReason: string;
  restyleIdeas: RestyleIdea[];
  createdAt?: string;
}

export interface Garment {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  category: string;
  brand: string;
  size: string;
  fabric: string;
  color: string;
  city: string;
  conditionScore: number;
  imageUrls: string[];
  estimatedMinPrice: number;
  estimatedMaxPrice: number;
  askingPrice: number;
  chosenPathway: GarmentPathway;
  status: GarmentStatus;
  waterSavedLiters: number;
  co2SavedKg: number;
  aiAnalysis?: AiAnalysis;
  buyerName?: string;
  offerCount?: number;
  highestOffer?: number;
  offers?: ShopkeeperOffer[];
  createdAt: string;
}

export interface ShopkeeperOffer {
  id: string;
  garmentId: string;
  shopkeeperId: string;
  shopName: string;
  shopCity: string;
  shopRating: number;
  shopVerified: boolean;
  offerAmount: number;
  offerType: OfferType;
  pickupOption: 'HOME_PICKUP' | 'DROP_OFF';
  message: string;
  status: OfferStatus;
  createdAt: string;
}

export type DonationFormat = 'VISIT' | 'POST';

export interface DonationRecord {
  id: string;
  garmentId: string;
  garmentTitle: string;
  donorId: string;
  donorName: string;
  ngoId: string;
  ngoName: string;
  wishlistId: string | null;
  wishlistTitle?: string;
  clothingUnits?: number;
  donationFormat?: DonationFormat;
  pickupDate: string;
  pickupAddress: string;
  status: DonationStatus;
  notes: string;
  createdAt: string;
}

export interface TailorProfile {
  id: string;
  name: string;
  studioName: string;
  specialty: string;
  city: string;
  rating: number;
  startingPriceInr: number;
  turnaroundDays: number;
  contactInfo: string;
  bio: string;
}

export interface RestyleBooking {
  id: string;
  garmentId: string;
  garmentTitle: string;
  userId: string;
  userName: string;
  tailorId: string;
  tailorName: string;
  conceptTitle: string;
  estimatedCostInr: number;
  notes: string;
  status: 'REQUESTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED';
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  garmentId: string;
  garmentTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  amount: number;
  shippingAddress: string;
  paymentMethod: 'UPI' | 'CARD' | 'COD';
  status: 'CONFIRMED' | 'DISPATCHED' | 'DELIVERED';
  createdAt: string;
}

export interface OverviewResponse {
  stats: {
    itemsCirculated: number;
    waterSavedLiters: number;
    co2SavedKg: number;
    activeOffers: number;
    verifiedShops: number;
    verifiedNgos: number;
    totalDonations: number;
  };
  pathwayCounts: Record<GarmentPathway, number>;
  adminSetupStatus: {
    envConfigured: boolean;
    claimed: boolean;
  };
}

export const PATHWAY_LABELS: Record<GarmentPathway, string> = {
  SELL_P2P: 'Direct Resale',
  SHOPKEEPER_AUCTION: 'Shop Bids',
  DONATE: 'Donate',
  RESTYLE: 'Restyle',
};

export const CATEGORIES = [
  'All',
  'Female Tops',
  'Kids Wear',
  'Men T-Shirts',
  'Pants & Trousers',
  'Saree & Ethnic',
  'Denim',
  'Tailored',
  'Knitwear',
  'Casual Wear',
  'Outerwear',
] as const;

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
