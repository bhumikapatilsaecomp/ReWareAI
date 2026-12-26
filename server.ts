import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  analyzeGarmentImage,
  answerAppAssistant,
  generateRestyleBlueprints,
  rankNgoWishlists,
} from './server/ai.ts';
import {
  extractAuth,
  hashPassword,
  requireAuth,
  requireRole,
  safeEqualStrings,
  sanitizeImageUrl,
  signSessionToken,
  toPublicUser,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/security.ts';
import { createId, getStore, saveStore } from './server/store.ts';
import type { Garment, GarmentPathway, User } from './server/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function ensureUploadsDir(): void {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function saveBase64Image(base64Data: string, mimeType: string): string {
  const ext = ALLOWED_MIME_EXT[mimeType.toLowerCase()];
  if (!ext) {
    throw new Error('Only JPEG, PNG, and WebP images are supported.');
  }
  const clean = base64Data.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const buffer = Buffer.from(clean, 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > 6 * 1024 * 1024) {
    throw new Error('Image must be smaller than 6 MB.');
  }
  ensureUploadsDir();
  const filename = `garment-${crypto.randomUUID()}${ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(resolved, buffer);
  return `/uploads/${filename}`;
}

function pushNotification(userId: string, title: string, message: string): void {
  const store = getStore();
  store.notifications.unshift({
    id: createId('notif'),
    userId,
    title,
    message,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(extractAuth);

  // Serve uploaded garment images safely
  ensureUploadsDir();
  app.get('/uploads/:file', (req, res) => {
    const requested = path.basename(req.params.file);
    const resolved = path.resolve(UPLOADS_DIR, requested);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.sendFile(resolved);
  });

  // Public overview metrics & catalog
  app.get('/api/overview', (_req, res) => {
    const store = getStore();
    const waterSaved = store.garments.reduce((sum, g) => sum + g.waterSavedLiters, 0);
    const co2Saved = Number(store.garments.reduce((sum, g) => sum + g.co2SavedKg, 0).toFixed(1));
    const totalPendingOffers = store.offers.filter((o) => o.status === 'PENDING').length;
    const verifiedShops = store.shopkeepers.filter((s) => s.isVerified).length;
    const verifiedNgos = store.ngos.filter((n) => n.isVerified).length;

    const pathwayCounts = {
      SELL_P2P: store.garments.filter((g) => g.chosenPathway === 'SELL_P2P').length,
      SHOPKEEPER_AUCTION: store.garments.filter((g) => g.chosenPathway === 'SHOPKEEPER_AUCTION').length,
      DONATE: store.garments.filter((g) => g.chosenPathway === 'DONATE').length,
      RESTYLE: store.garments.filter((g) => g.chosenPathway === 'RESTYLE').length,
    };

    res.json({
      stats: {
        itemsCirculated: store.garments.length + 148,
        waterSavedLiters: waterSaved + 318000,
        co2SavedKg: Number((co2Saved + 1140).toFixed(1)),
        activeOffers: totalPendingOffers,
        verifiedShops,
        verifiedNgos,
        totalDonations: store.donations.length + 86,
      },
      pathwayCounts,
      adminSetupStatus: {
        envConfigured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
        claimed: Boolean(store.adminCredentialHash),
      },
    });
  });

  // Auth routes
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    if (req.auth!.role === 'ADMIN') {
      res.json({
        user: {
          id: 'admin-console',
          name: 'Platform Admin',
          email: 'admin@rewear.local',
          role: 'ADMIN',
          phone: '',
          city: 'Mumbai',
          address: '',
          createdAt: new Date().toISOString(),
        },
        shopkeeperProfile: null,
        ngoProfile: null,
      });
      return;
    }
    const user = store.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    const shopkeeperProfile = store.shopkeepers.find((s) => s.userId === user.id) || null;
    const ngoProfile = store.ngos.find((n) => n.userId === user.id) || null;
    res.json({ user: toPublicUser(user), shopkeeperProfile, ngoProfile });
  });

  const registerSchema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email().max(120),
    password: z.string().min(6).max(120),
    role: z.enum(['USER', 'SHOPKEEPER', 'NGO']),
    city: z.string().min(2).max(60),
    phone: z.string().max(30).optional().default(''),
    address: z.string().max(200).optional().default(''),
    orgName: z.string().max(100).optional(),
    regNumber: z.string().max(60).optional(),
    description: z.string().max(400).optional(),
  });

  app.post('/api/auth/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid registration details (password min 6 chars).' });
      return;
    }
    const data = parsed.data;
    const store = getStore();
    const emailLower = data.email.toLowerCase();
    if (store.users.some((u) => u.email.toLowerCase() === emailLower)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const userId = createId('user');
    const newUser: User = {
      id: userId,
      name: data.name.trim(),
      email: emailLower,
      passwordHash: hashPassword(data.password),
      role: data.role,
      phone: data.phone.trim(),
      city: data.city.trim(),
      address: data.address.trim(),
      createdAt: new Date().toISOString(),
    };
    store.users.push(newUser);

    let shopkeeperProfile = null;
    let ngoProfile = null;
    if (data.role === 'SHOPKEEPER') {
      shopkeeperProfile = {
        id: createId('shop'),
        userId,
        shopName: (data.orgName || `${data.name}'s Boutique`).trim(),
        description: (data.description || 'Independent circular fashion buyer accepting curated garments.').trim(),
        city: data.city.trim(),
        neighborhood: data.city.trim(),
        preferredCategories: ['Saree & Ethnic', 'Denim', 'Tailored', 'Casual Wear'],
        minConditionScore: 6,
        maxBudgetInr: 10000,
        isVerified: false,
        rating: 4.8,
        completedAcquisitions: 0,
        gstNumber: (data.regNumber || 'PENDING').trim(),
      };
      store.shopkeepers.push(shopkeeperProfile);
    } else if (data.role === 'NGO') {
      ngoProfile = {
        id: createId('ngo'),
        userId,
        orgName: (data.orgName || `${data.name} Foundation`).trim(),
        regNumber: (data.regNumber || 'PENDING').trim(),
        city: data.city.trim(),
        description: (data.description || 'Community clothing distribution organization.').trim(),
        focusArea: 'Community Relief',
        isVerified: false,
        acceptedDonations: 0,
      };
      store.ngos.push(ngoProfile);
    }
    saveStore(store);

    const token = signSessionToken(newUser.id, newUser.role);
    res.status(201).json({
      token,
      user: toPublicUser(newUser),
      shopkeeperProfile,
      ngoProfile,
    });
  });

  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const store = getStore();
    const user = store.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const shopkeeperProfile = store.shopkeepers.find((s) => s.userId === user.id) || null;
    const ngoProfile = store.ngos.find((n) => n.userId === user.id) || null;
    const token = signSessionToken(user.id, user.role);
    res.json({ token, user: toPublicUser(user), shopkeeperProfile, ngoProfile });
  });

  // Safe non-privileged demo session switcher (never grants ADMIN)
  const demoSessionSchema = z.object({
    role: z.enum(['USER', 'SHOPKEEPER', 'NGO']),
  });

  app.post('/api/auth/demo-session', (req, res) => {
    const parsed = demoSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Unsupported demo role.' });
      return;
    }
    const store = getStore();
    const targetId =
      parsed.data.role === 'USER'
        ? 'user-owner-1'
        : parsed.data.role === 'SHOPKEEPER'
          ? 'user-shop-1'
          : 'user-ngo-1';
    const user = store.users.find((u) => u.id === targetId && u.isDemo);
    if (!user) {
      res.status(404).json({ error: 'Demo profile not found.' });
      return;
    }
    const shopkeeperProfile = store.shopkeepers.find((s) => s.userId === user.id) || null;
    const ngoProfile = store.ngos.find((n) => n.userId === user.id) || null;
    const token = signSessionToken(user.id, user.role);
    res.json({ token, user: toPublicUser(user), shopkeeperProfile, ngoProfile });
  });

  // Admin passcode claim / login (env passcode overrides claimed hash)
  const adminPasscodeSchema = z.object({
    passcode: z.string().min(6).max(120),
  });

  app.post('/api/auth/admin-access', (req, res) => {
    const parsed = adminPasscodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }
    const { passcode } = parsed.data;
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const store = getStore();

    if (envPasscode) {
      if (!safeEqualStrings(passcode, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    } else if (!store.adminCredentialHash) {
      // One-time atomic first-run claim when ADMIN_PASSCODE is unset
      store.adminCredentialHash = hashPassword(passcode);
      saveStore(store);
    } else {
      if (!verifyPassword(passcode, store.adminCredentialHash)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
    }

    const token = signSessionToken('admin-console', 'ADMIN');
    res.json({
      token,
      user: {
        id: 'admin-console',
        name: 'Platform Admin',
        email: 'admin@rewear.local',
        role: 'ADMIN',
        phone: '',
        city: 'Mumbai',
        address: '',
        createdAt: new Date().toISOString(),
      },
      shopkeeperProfile: null,
      ngoProfile: null,
    });
  });

  // Garments catalog
  app.get('/api/garments', (req, res) => {
    const store = getStore();
    const pathway = typeof req.query.pathway === 'string' ? req.query.pathway : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let items = [...store.garments];
    if (pathway && pathway !== 'ALL') {
      items = items.filter((g) => g.chosenPathway === pathway);
    }
    if (category && category !== 'ALL') {
      items = items.filter((g) => g.category === category);
    }
    if (city && city !== 'ALL') {
      items = items.filter((g) => g.city.toLowerCase() === city.toLowerCase());
    }
    if (q) {
      items = items.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          g.fabric.toLowerCase().includes(q) ||
          g.brand.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          g.city.toLowerCase().includes(q)
      );
    }
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const enriched = items.map((g) => ({
      ...g,
      offerCount: store.offers.filter((o) => o.garmentId === g.id && o.status === 'PENDING').length,
      highestOffer: Math.max(
        0,
        ...store.offers.filter((o) => o.garmentId === g.id && o.status !== 'REJECTED').map((o) => o.offerAmount)
      ),
    }));
    res.json({ garments: enriched });
  });

  app.get('/api/garments/:id', (req, res) => {
    const store = getStore();
    const garment = store.garments.find((g) => g.id === req.params.id);
    if (!garment) {
      res.status(404).json({ error: 'Garment not found.' });
      return;
    }
    const offers = store.offers
      .filter((o) => o.garmentId === garment.id)
      .sort((a, b) => b.offerAmount - a.offerAmount);
    const donations = store.donations.filter((d) => d.garmentId === garment.id);
    res.json({ garment, offers, donations });
  });

  // Real Gemini Vision AI analysis endpoint
  const aiAnalyzeSchema = z.object({
    imageBase64: z.string().min(50),
    mimeType: z.string().refine((m) => Boolean(ALLOWED_MIME_EXT[m.toLowerCase()]), {
      message: 'Unsupported image format. Please upload JPEG, PNG, or WebP.',
    }),
    titleHint: z.string().max(120).optional(),
    notes: z.string().max(400).optional(),
  });

  app.post('/api/ai/analyze', async (req, res) => {
    const parsed = aiAnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid image payload.' });
      return;
    }
    try {
      const analysis = await analyzeGarmentImage(parsed.data);
      const savedImageUrl = saveBase64Image(parsed.data.imageBase64, parsed.data.mimeType);
      res.json({ analysis, imageUrl: savedImageUrl });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to analyze garment image.';
      res.status(502).json({ error: message });
    }
  });

  // Direct garment image upload (no AI appraisal required)
  const directImageSchema = z.object({
    imageBase64: z.string().min(50),
    mimeType: z.string().refine((m) => Boolean(ALLOWED_MIME_EXT[m.toLowerCase()]), {
      message: 'Unsupported image format. Please upload JPEG, PNG, or WebP.',
    }),
  });

  app.post('/api/uploads/image', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = directImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid image payload.' });
      return;
    }
    try {
      const imageUrl = saveBase64Image(parsed.data.imageBase64, parsed.data.mimeType);
      res.status(201).json({ imageUrl });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save image.';
      res.status(400).json({ error: message });
    }
  });

  // Publish garment from Upload & Opportunity Hub
  const createGarmentSchema = z.object({
    title: z.string().min(2).max(120),
    description: z.string().max(600).default(''),
    category: z.string().min(2).max(60),
    brand: z.string().max(80).default('Independent Label'),
    size: z.string().max(40).default('M'),
    fabric: z.string().max(80).default('Cotton Blend'),
    color: z.string().max(50).default('Natural'),
    city: z.string().max(60).default('Mumbai'),
    conditionScore: z.number().int().min(1).max(10),
    imageUrl: z.string().min(1),
    estimatedMinPrice: z.number().int().min(0),
    estimatedMaxPrice: z.number().int().min(0),
    askingPrice: z.number().int().min(0),
    chosenPathway: z.enum(['SELL_P2P', 'SHOPKEEPER_AUCTION', 'DONATE', 'RESTYLE']),
    waterSavedLiters: z.number().int().min(0).default(2800),
    co2SavedKg: z.number().min(0).default(9.5),
    aiAnalysis: z.any().optional(),
  });

  app.post('/api/garments', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = createGarmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete required garment details.' });
      return;
    }
    const store = getStore();
    const user = store.users.find((u) => u.id === req.auth!.userId);
    const safeUrl = sanitizeImageUrl(parsed.data.imageUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'Invalid garment image path.' });
      return;
    }

    const garmentId = createId('garm');
    const garment: Garment = {
      id: garmentId,
      ownerId: req.auth!.userId,
      ownerName: user?.name || 'ReWear Member',
      title: parsed.data.title.trim(),
      description: parsed.data.description.trim() || `${parsed.data.fabric} garment in ${parsed.data.conditionScore}/10 condition.`,
      category: parsed.data.category,
      brand: parsed.data.brand.trim() || 'Independent',
      size: parsed.data.size.trim() || 'M',
      fabric: parsed.data.fabric.trim(),
      color: parsed.data.color.trim(),
      city: parsed.data.city.trim(),
      conditionScore: parsed.data.conditionScore,
      imageUrls: [safeUrl],
      estimatedMinPrice: parsed.data.estimatedMinPrice,
      estimatedMaxPrice: parsed.data.estimatedMaxPrice,
      askingPrice: parsed.data.askingPrice || parsed.data.estimatedMinPrice,
      chosenPathway: parsed.data.chosenPathway,
      status: 'AVAILABLE',
      waterSavedLiters: parsed.data.waterSavedLiters,
      co2SavedKg: parsed.data.co2SavedKg,
      aiAnalysis: parsed.data.aiAnalysis
        ? { ...parsed.data.aiAnalysis, id: createId('ai'), garmentId, createdAt: new Date().toISOString() }
        : undefined,
      createdAt: new Date().toISOString(),
    };
    store.garments.unshift(garment);

    if (garment.chosenPathway === 'SHOPKEEPER_AUCTION') {
      store.shopkeepers
        .filter((s) => s.isVerified)
        .forEach((shop) => {
          pushNotification(
            shop.userId,
            `New garment open for offers: ${garment.title}`,
            `${garment.ownerName} listed a ${garment.conditionScore}/10 ${garment.category} in ${garment.city}.`
          );
        });
    }
    pushNotification(
      req.auth!.userId,
      `Garment published: ${garment.title}`,
      `Live under ${garment.chosenPathway.replace('_', ' ')} pathway.`
    );
    saveStore(store);
    res.status(201).json({ garment });
  });

  app.patch('/api/garments/:id/pathway', requireAuth, (req: AuthenticatedRequest, res) => {
    const pathwaySchema = z.object({
      pathway: z.enum(['SELL_P2P', 'SHOPKEEPER_AUCTION', 'DONATE', 'RESTYLE']),
      askingPrice: z.number().int().min(0).optional(),
    });
    const parsed = pathwaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pathway selection.' });
      return;
    }
    const store = getStore();
    const garment = store.garments.find((g) => g.id === req.params.id);
    if (!garment) {
      res.status(404).json({ error: 'Garment not found.' });
      return;
    }
    if (garment.ownerId !== req.auth!.userId && req.auth!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Only the garment owner can change its pathway.' });
      return;
    }
    garment.chosenPathway = parsed.data.pathway as GarmentPathway;
    if (typeof parsed.data.askingPrice === 'number' && parsed.data.askingPrice > 0) {
      garment.askingPrice = parsed.data.askingPrice;
    }
    saveStore(store);
    res.json({ garment });
  });

  // Peer-to-peer / Shopkeeper direct purchase
  const orderSchema = z.object({
    shippingAddress: z.string().min(6).max(240),
    paymentMethod: z.enum(['UPI', 'CARD', 'COD']),
    buyerType: z.enum(['BUYER', 'SHOPKEEPER']).optional(),
  });

  app.post('/api/garments/:id/buy', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = orderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a shipping address (min 6 chars) and payment method.' });
      return;
    }
    const store = getStore();
    const garment = store.garments.find((g) => g.id === req.params.id);
    if (!garment || garment.status !== 'AVAILABLE') {
      res.status(404).json({ error: 'This garment is no longer available.' });
      return;
    }
    const buyer = store.users.find((u) => u.id === req.auth!.userId);
    const linkedShop = store.shopkeepers.find((s) => s.userId === req.auth!.userId);
    const resolvedBuyerName =
      parsed.data.buyerType === 'SHOPKEEPER' && linkedShop
        ? linkedShop.shopName
        : buyer?.name || 'Buyer';

    const order = {
      id: createId('ord'),
      garmentId: garment.id,
      garmentTitle: garment.title,
      buyerId: req.auth!.userId,
      buyerName: resolvedBuyerName,
      sellerId: garment.ownerId,
      amount: garment.askingPrice,
      shippingAddress: parsed.data.shippingAddress.trim(),
      paymentMethod: parsed.data.paymentMethod,
      status: 'CONFIRMED' as const,
      createdAt: new Date().toISOString(),
    };
    garment.status = 'SOLD';
    garment.buyerName = order.buyerName;
    if (parsed.data.buyerType === 'SHOPKEEPER' && linkedShop) {
      linkedShop.completedAcquisitions += 1;
    }
    store.orders.unshift(order);
    store.offers
      .filter((o) => o.garmentId === garment.id && o.status === 'PENDING')
      .forEach((o) => {
        o.status = 'REJECTED';
      });
    pushNotification(
      garment.ownerId,
      `Sold: ${garment.title}`,
      `${order.buyerName} purchased your garment for ₹${order.amount.toLocaleString('en-IN')} (${order.paymentMethod}).`
    );
    pushNotification(
      order.buyerId,
      `Order confirmed: ${garment.title}`,
      `Payment via ${order.paymentMethod}. Delivering to ${order.shippingAddress}.`
    );
    saveStore(store);
    res.status(201).json({ order, garment });
  });

  // Partner Shopkeeper Marketplace & Offers
  app.get('/api/shopkeepers', (_req, res) => {
    const store = getStore();
    res.json({ shopkeepers: store.shopkeepers });
  });

  app.get('/api/shopkeeper/feed', (req, res) => {
    const store = getStore();
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const minCond = Number(req.query.minCondition || 1);

    let feed = store.garments.filter((g) => g.status === 'AVAILABLE');
    if (category && category !== 'ALL') {
      feed = feed.filter((g) => g.category === category);
    }
    if (!Number.isNaN(minCond) && minCond > 1) {
      feed = feed.filter((g) => g.conditionScore >= minCond);
    }
    feed.sort((a, b) => {
      const aAuction = a.chosenPathway === 'SHOPKEEPER_AUCTION' ? 0 : 1;
      const bAuction = b.chosenPathway === 'SHOPKEEPER_AUCTION' ? 0 : 1;
      return aAuction - bAuction || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const enriched = feed.map((g) => ({
      ...g,
      offers: store.offers.filter((o) => o.garmentId === g.id),
    }));
    res.json({ feed: enriched });
  });

  const submitOfferSchema = z.object({
    garmentId: z.string().min(1),
    offerAmount: z.number().int().min(100).max(500000),
    offerType: z.enum(['CASH', 'STORE_CREDIT']),
    pickupOption: z.enum(['HOME_PICKUP', 'DROP_OFF']),
    message: z.string().max(300).default(''),
  });

  app.post('/api/offers', requireRole('SHOPKEEPER'), (req: AuthenticatedRequest, res) => {
    const parsed = submitOfferSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid offer amount (minimum ₹100).' });
      return;
    }
    const store = getStore();
    const shop = store.shopkeepers.find((s) => s.userId === req.auth!.userId);
    if (!shop) {
      res.status(403).json({ error: 'Shopkeeper profile not found.' });
      return;
    }
    const garment = store.garments.find((g) => g.id === parsed.data.garmentId);
    if (!garment || garment.status !== 'AVAILABLE') {
      res.status(404).json({ error: 'Garment is no longer open for offers.' });
      return;
    }

    const offer = {
      id: createId('offer'),
      garmentId: garment.id,
      shopkeeperId: shop.id,
      shopName: shop.shopName,
      shopCity: shop.city,
      shopRating: shop.rating,
      shopVerified: shop.isVerified,
      offerAmount: parsed.data.offerAmount,
      offerType: parsed.data.offerType,
      pickupOption: parsed.data.pickupOption,
      message: parsed.data.message.trim() || 'Competitive offer from verified partner shop.',
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
    };
    store.offers.unshift(offer);
    pushNotification(
      garment.ownerId,
      `New ₹${offer.offerAmount.toLocaleString('en-IN')} offer on ${garment.title}`,
      `${shop.shopName} offered ${offer.offerType === 'CASH' ? 'cash' : 'store credit'} with ${offer.pickupOption === 'HOME_PICKUP' ? 'home pickup' : 'shop drop-off'}.`
    );
    saveStore(store);
    res.status(201).json({ offer });
  });

  app.post('/api/offers/:offerId/accept', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const offer = store.offers.find((o) => o.id === req.params.offerId);
    if (!offer) {
      res.status(404).json({ error: 'Offer not found.' });
      return;
    }
    const garment = store.garments.find((g) => g.id === offer.garmentId);
    if (!garment) {
      res.status(404).json({ error: 'Garment not found.' });
      return;
    }
    if (garment.ownerId !== req.auth!.userId && req.auth!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Only the garment owner can accept offers.' });
      return;
    }
    if (garment.status !== 'AVAILABLE') {
      res.status(409).json({ error: 'An offer has already been finalized for this garment.' });
      return;
    }

    offer.status = 'ACCEPTED';
    garment.status = 'OFFER_ACCEPTED';
    garment.buyerName = offer.shopName;

    const winningShop = store.shopkeepers.find((s) => s.id === offer.shopkeeperId);
    if (winningShop) {
      winningShop.completedAcquisitions += 1;
      pushNotification(
        winningShop.userId,
        `Offer accepted: ${garment.title}`,
        `${garment.ownerName} accepted your ₹${offer.offerAmount.toLocaleString('en-IN')} offer.`
      );
    }

    store.offers
      .filter((o) => o.garmentId === garment.id && o.id !== offer.id && o.status === 'PENDING')
      .forEach((other) => {
        other.status = 'REJECTED';
        const losingShop = store.shopkeepers.find((s) => s.id === other.shopkeeperId);
        if (losingShop) {
          pushNotification(
            losingShop.userId,
            `Offer closed: ${garment.title}`,
            'The owner selected another partner shop offer.'
          );
        }
      });

    pushNotification(
      garment.ownerId,
      `Offer accepted from ${offer.shopName}`,
      `Confirmed ₹${offer.offerAmount.toLocaleString('en-IN')} (${offer.offerType === 'CASH' ? 'Cash' : 'Store Credit'}).`
    );
    saveStore(store);
    res.json({ offer, garment });
  });

  // NGOs & Donations
  app.get('/api/ngos', (_req, res) => {
    const store = getStore();
    const ngos = store.ngos.map((ngo) => {
      const owner = store.users.find((u) => u.id === ngo.userId);
      return {
        ...ngo,
        address: owner?.address || `${ngo.city}, India`,
        phone: owner?.phone || '',
        wishlists: store.wishlists.filter((w) => w.ngoId === ngo.id),
      };
    });
    res.json({ ngos, donations: store.donations });
  });

  const wishlistSchema = z.object({
    title: z.string().min(3).max(100),
    category: z.string().min(2).max(50),
    sizeRange: z.string().min(1).max(30),
    quantityNeeded: z.number().int().min(1).max(500),
    urgency: z.enum(['URGENT', 'HIGH', 'STANDARD']),
    notes: z.string().max(260).default(''),
  });

  app.post('/api/ngos/wishlists', requireRole('NGO'), (req: AuthenticatedRequest, res) => {
    const parsed = wishlistSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete wishlist details.' });
      return;
    }
    const store = getStore();
    const ngo = store.ngos.find((n) => n.userId === req.auth!.userId);
    if (!ngo) {
      res.status(403).json({ error: 'NGO profile not found.' });
      return;
    }
    const wishlist = {
      id: createId('wish'),
      ngoId: ngo.id,
      title: parsed.data.title.trim(),
      category: parsed.data.category,
      sizeRange: parsed.data.sizeRange.trim(),
      quantityNeeded: parsed.data.quantityNeeded,
      quantityFulfilled: 0,
      urgency: parsed.data.urgency,
      notes: parsed.data.notes.trim(),
      createdAt: new Date().toISOString(),
    };
    store.wishlists.unshift(wishlist);
    saveStore(store);
    res.status(201).json({ wishlist });
  });

  const donationSchema = z.object({
    garmentId: z.string().optional().default(''),
    itemSummary: z.string().max(180).optional().default(''),
    ngoId: z.string().min(1),
    wishlistId: z.string().nullable().optional(),
    clothingUnits: z.number().int().min(1).max(500).default(1),
    donationFormat: z.enum(['VISIT', 'POST']).default('VISIT'),
    pickupDate: z.string().min(4).max(30),
    pickupAddress: z.string().max(220).optional().default(''),
    notes: z.string().max(240).optional().default(''),
  });

  app.post('/api/donations', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = donationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select an organization, clothing units, and donation date.' });
      return;
    }
    const store = getStore();
    const ngo = store.ngos.find((n) => n.id === parsed.data.ngoId);
    const user = store.users.find((u) => u.id === req.auth!.userId);
    if (!ngo) {
      res.status(404).json({ error: 'Selected organization not found.' });
      return;
    }
    const ngoOwner = store.users.find((u) => u.id === ngo.userId);
    const garment = parsed.data.garmentId
      ? store.garments.find((g) => g.id === parsed.data.garmentId) || null
      : null;
    const wishlist = parsed.data.wishlistId
      ? store.wishlists.find((w) => w.id === parsed.data.wishlistId) || null
      : null;

    const units = parsed.data.clothingUnits;
    const format = parsed.data.donationFormat;
    const title =
      garment?.title ||
      parsed.data.itemSummary.trim() ||
      `${units} clothing ${units === 1 ? 'unit' : 'units'}`;

    const donation = {
      id: createId('don'),
      garmentId: garment?.id || '',
      garmentTitle: title,
      donorId: req.auth!.userId,
      donorName: user?.name || 'Donor',
      ngoId: ngo.id,
      ngoName: ngo.orgName,
      wishlistId: wishlist?.id || null,
      wishlistTitle: wishlist?.title,
      clothingUnits: units,
      donationFormat: format,
      pickupDate: parsed.data.pickupDate,
      pickupAddress:
        parsed.data.pickupAddress.trim() ||
        ngoOwner?.address ||
        `${ngo.orgName}, ${ngo.city}`,
      status: 'REQUESTED' as const,
      notes: parsed.data.notes.trim(),
      createdAt: new Date().toISOString(),
    };
    if (garment) garment.chosenPathway = 'DONATE';
    store.donations.unshift(donation);
    const formatLabel = format === 'VISIT' ? 'in-person visit' : 'post / courier';
    pushNotification(
      ngo.userId,
      `New free donation: ${units} ${units === 1 ? 'unit' : 'units'}`,
      `${donation.donorName} is donating via ${formatLabel} on ${donation.pickupDate}.`
    );
    pushNotification(
      req.auth!.userId,
      `Free donation confirmed with ${ngo.orgName}`,
      `${units} ${units === 1 ? 'unit' : 'units'} via ${formatLabel} on ${donation.pickupDate}.`
    );
    saveStore(store);
    res.status(201).json({ donation });
  });

  app.patch('/api/donations/:id/status', requireRole('NGO', 'ADMIN'), (req: AuthenticatedRequest, res) => {
    const schema = z.object({ status: z.enum(['APPROVED', 'PICKED_UP', 'COMPLETED']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const store = getStore();
    const donation = store.donations.find((d) => d.id === req.params.id);
    if (!donation) {
      res.status(404).json({ error: 'Donation not found.' });
      return;
    }
    donation.status = parsed.data.status;
    if (parsed.data.status === 'COMPLETED') {
      const garment = store.garments.find((g) => g.id === donation.garmentId);
      if (garment) garment.status = 'DONATED';
      const ngo = store.ngos.find((n) => n.id === donation.ngoId);
      if (ngo) ngo.acceptedDonations += 1;
      if (donation.wishlistId) {
        const wish = store.wishlists.find((w) => w.id === donation.wishlistId);
        if (wish && wish.quantityFulfilled < wish.quantityNeeded) {
          wish.quantityFulfilled += 1;
        }
      }
    }
    pushNotification(
      donation.donorId,
      `Donation ${parsed.data.status.toLowerCase().replace('_', ' ')}`,
      `${donation.ngoName} updated your ${donation.garmentTitle} donation status.`
    );
    saveStore(store);
    res.json({ donation });
  });

  app.post('/api/ai/match-ngo', async (req, res) => {
    const schema = z.object({ garmentId: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'garmentId is required.' });
      return;
    }
    const store = getStore();
    const garment = store.garments.find((g) => g.id === parsed.data.garmentId);
    if (!garment) {
      res.status(404).json({ error: 'Garment not found.' });
      return;
    }
    const enrichedWishlists = store.wishlists
      .map((w) => {
        const ngo = store.ngos.find((n) => n.id === w.ngoId && n.isVerified);
        if (!ngo) return null;
        return { ...w, ngoName: ngo.orgName, ngoCity: ngo.city };
      })
      .filter(Boolean) as Array<typeof store.wishlists[number] & { ngoName: string; ngoCity: string }>;

    try {
      const matches = await rankNgoWishlists({ garment, wishlists: enrichedWishlists });
      res.json({ matches });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to rank NGO wishlists.';
      res.status(502).json({ error: message });
    }
  });

  // AI Restyle Studio & Local Tailors
  app.get('/api/tailors', (_req, res) => {
    const store = getStore();
    res.json({ tailors: store.tailors, bookings: store.restyleBookings });
  });

  app.post('/api/ai/restyle', async (req, res) => {
    const schema = z.object({
      garmentId: z.string().min(1).optional(),
      imageBase64: z.string().min(16).optional(),
      mimeType: z.string().min(1).optional(),
      titleHint: z.string().max(120).optional(),
      stylePreference: z.string().min(2).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a garment or uploaded image and a style direction.' });
      return;
    }

    const { garmentId, imageBase64, mimeType, titleHint, stylePreference } = parsed.data;
    if (!garmentId && !imageBase64) {
      res.status(400).json({ error: 'Please select a garment or upload a garment photo first.' });
      return;
    }

    if (imageBase64) {
      const normalizedMime = (mimeType || 'image/jpeg').toLowerCase();
      if (!ALLOWED_MIME_EXT[normalizedMime]) {
        res.status(400).json({ error: 'Only JPEG, PNG, and WebP images are supported.' });
        return;
      }
      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const estimatedBytes = Math.floor((cleanBase64.length * 3) / 4);
      if (estimatedBytes === 0 || estimatedBytes > 6 * 1024 * 1024) {
        res.status(400).json({ error: 'Photograph must be smaller than 6 MB.' });
        return;
      }
      try {
        const ideas = await generateRestyleBlueprints({
          imageBase64: cleanBase64,
          mimeType: normalizedMime,
          titleHint: titleHint?.trim() || undefined,
          stylePreference,
        });
        res.json({ ideas });
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to generate restyle ideas.';
        res.status(502).json({ error: message });
        return;
      }
    }

    const store = getStore();
    const garment = store.garments.find((g) => g.id === garmentId);
    if (!garment) {
      res.status(404).json({ error: 'Garment not found.' });
      return;
    }
    try {
      const ideas = await generateRestyleBlueprints({
        garment,
        stylePreference,
      });
      if (garment.aiAnalysis) {
        garment.aiAnalysis.restyleIdeas = ideas;
      }
      saveStore(store);
      res.json({ ideas });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate restyle ideas.';
      res.status(502).json({ error: message });
    }
  });

  // In-app AI Assistant for home page user queries
  app.post('/api/ai/assistant', async (req, res) => {
    const schema = z.object({
      message: z.string().trim().min(1).max(600),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            text: z.string().max(1500),
          })
        )
        .max(12)
        .default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a short question for the assistant.' });
      return;
    }

    const store = getStore();
    const verifiedShops = store.shopkeepers.filter((s) => s.isVerified);
    const verifiedNgos = store.ngos.filter((n) => n.isVerified);
    const contextSummary = [
      `Garments currently listed: ${store.garments.length}`,
      `Verified partner shops (${verifiedShops.length}): ${verifiedShops.map((s) => `${s.shopName} (${s.city})`).join(', ') || 'None listed yet'}`,
      `Verified NGOs/organizations (${verifiedNgos.length}): ${verifiedNgos.map((n) => `${n.orgName} (${n.city})`).join(', ') || 'None listed yet'}`,
      `Local tailors available (${store.tailors.length}): ${store.tailors.map((t) => `${t.studioName} (${t.specialty}, ${t.city})`).join(', ') || 'None listed yet'}`,
    ].join('\n');

    try {
      const reply = await answerAppAssistant({
        message: parsed.data.message,
        history: parsed.data.history,
        contextSummary,
      });
      res.json({ reply });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach the assistant right now.';
      res.status(502).json({ error: message });
    }
  });

  const bookTailorSchema = z.object({
    garmentId: z.string().min(1),
    tailorId: z.string().min(1),
    conceptTitle: z.string().min(2).max(120),
    estimatedCostInr: z.number().int().min(100),
    notes: z.string().max(300).default(''),
  });

  app.post('/api/tailors/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = bookTailorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete tailor booking details.' });
      return;
    }
    const store = getStore();
    const garment = store.garments.find((g) => g.id === parsed.data.garmentId);
    const tailor = store.tailors.find((t) => t.id === parsed.data.tailorId);
    const user = store.users.find((u) => u.id === req.auth!.userId);
    if (!garment || !tailor) {
      res.status(404).json({ error: 'Garment or tailor not found.' });
      return;
    }
    const booking = {
      id: createId('book'),
      garmentId: garment.id,
      garmentTitle: garment.title,
      userId: req.auth!.userId,
      userName: user?.name || 'Member',
      tailorId: tailor.id,
      tailorName: `${tailor.name} (${tailor.studioName})`,
      conceptTitle: parsed.data.conceptTitle.trim(),
      estimatedCostInr: parsed.data.estimatedCostInr,
      notes: parsed.data.notes.trim(),
      status: 'REQUESTED' as const,
      createdAt: new Date().toISOString(),
    };
    garment.chosenPathway = 'RESTYLE';
    store.restyleBookings.unshift(booking);
    pushNotification(
      req.auth!.userId,
      `Tailor requested: ${tailor.studioName}`,
      `Consultation requested for "${booking.conceptTitle}" on ${garment.title}.`
    );
    saveStore(store);
    res.status(201).json({ booking });
  });

  // Account, Notifications, Orders
  app.get('/api/account/summary', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const uid = req.auth!.userId;
    const myGarments = store.garments.filter((g) => g.ownerId === uid);
    const myGarmentIds = new Set(myGarments.map((g) => g.id));
    const myOffersReceived = store.offers.filter((o) => myGarmentIds.has(o.garmentId));
    const myOffersSent = store.offers.filter((o) => {
      const shop = store.shopkeepers.find((s) => s.userId === uid);
      return shop ? o.shopkeeperId === shop.id : false;
    });
    const myDonations = store.donations.filter((d) => {
      const ngo = store.ngos.find((n) => n.userId === uid);
      return d.donorId === uid || (ngo && d.ngoId === ngo.id);
    });
    const myOrders = store.orders.filter((o) => o.buyerId === uid || o.sellerId === uid);
    const myBookings = store.restyleBookings.filter((b) => b.userId === uid);
    const notifications = store.notifications.filter((n) => n.userId === uid).slice(0, 20);

    const shopkeeperProfile = store.shopkeepers.find((s) => s.userId === uid) || null;
    const ngoProfile = store.ngos.find((n) => n.userId === uid) || null;

    res.json({
      myGarments,
      myOffersReceived,
      myOffersSent,
      myDonations,
      myOrders,
      myBookings,
      notifications,
      shopkeeperProfile,
      ngoProfile,
    });
  });

  const updateProfileSchema = z.object({
    name: z.string().min(2).max(80),
    phone: z.string().max(30).default(''),
    city: z.string().min(2).max(60),
    address: z.string().max(240).default(''),
    // Shopkeeper fields
    shopName: z.string().max(100).optional(),
    neighborhood: z.string().max(80).optional(),
    gstNumber: z.string().max(60).optional(),
    maxBudgetInr: z.number().int().min(0).max(1000000).optional(),
    preferredCategories: z.array(z.string().max(40)).optional(),
    // NGO fields
    orgName: z.string().max(120).optional(),
    regNumber: z.string().max(60).optional(),
    focusArea: z.string().max(100).optional(),
    description: z.string().max(500).optional(),
  });

  app.patch('/api/account/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter valid profile details (name and city are required).' });
      return;
    }
    const store = getStore();
    const user = store.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const data = parsed.data;
    user.name = data.name.trim();
    user.phone = data.phone.trim();
    user.city = data.city.trim();
    user.address = data.address.trim();

    let shopkeeperProfile = store.shopkeepers.find((s) => s.userId === user.id) || null;
    if (shopkeeperProfile && user.role === 'SHOPKEEPER') {
      if (data.shopName?.trim()) shopkeeperProfile.shopName = data.shopName.trim();
      if (data.neighborhood !== undefined) shopkeeperProfile.neighborhood = data.neighborhood.trim();
      shopkeeperProfile.city = user.city;
      if (data.gstNumber !== undefined) shopkeeperProfile.gstNumber = data.gstNumber.trim();
      if (typeof data.maxBudgetInr === 'number') shopkeeperProfile.maxBudgetInr = data.maxBudgetInr;
      if (Array.isArray(data.preferredCategories)) shopkeeperProfile.preferredCategories = data.preferredCategories;
      if (data.description !== undefined) shopkeeperProfile.description = data.description.trim();
    }

    let ngoProfile = store.ngos.find((n) => n.userId === user.id) || null;
    if (ngoProfile && user.role === 'NGO') {
      if (data.orgName?.trim()) ngoProfile.orgName = data.orgName.trim();
      ngoProfile.city = user.city;
      if (data.regNumber !== undefined) ngoProfile.regNumber = data.regNumber.trim();
      if (data.focusArea !== undefined) ngoProfile.focusArea = data.focusArea.trim();
      if (data.description !== undefined) ngoProfile.description = data.description.trim();
    }

    saveStore(store);
    res.json({
      user: toPublicUser(user),
      shopkeeperProfile,
      ngoProfile,
    });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const notif = store.notifications.find((n) => n.id === req.params.id && n.userId === req.auth!.userId);
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    notif.isRead = true;
    saveStore(store);
    res.json({ notification: notif });
  });

  // Admin Console
  app.get('/api/admin/pending-verifications', requireRole('ADMIN'), (_req, res) => {
    const store = getStore();
    res.json({
      pendingShops: store.shopkeepers.filter((s) => !s.isVerified),
      pendingNgos: store.ngos.filter((n) => !n.isVerified),
      allShops: store.shopkeepers,
      allNgos: store.ngos,
      recentGarments: store.garments.slice(0, 12),
    });
  });

  app.patch('/api/admin/verify/:type/:id', requireRole('ADMIN'), (req, res) => {
    const store = getStore();
    const { type, id } = req.params;
    if (type === 'shop') {
      const shop = store.shopkeepers.find((s) => s.id === id);
      if (!shop) {
        res.status(404).json({ error: 'Shop not found.' });
        return;
      }
      shop.isVerified = true;
      pushNotification(shop.userId, 'Shopkeeper account verified', `${shop.shopName} is now a verified partner buyer.`);
      saveStore(store);
      res.json({ shop });
      return;
    }
    if (type === 'ngo') {
      const ngo = store.ngos.find((n) => n.id === id);
      if (!ngo) {
        res.status(404).json({ error: 'NGO not found.' });
        return;
      }
      ngo.isVerified = true;
      pushNotification(ngo.userId, 'Organization verified', `${ngo.orgName} is now live in the Verified Donation Network.`);
      saveStore(store);
      res.json({ ngo });
      return;
    }
    res.status(400).json({ error: 'Invalid verification type.' });
  });

  // Vite middleware in dev / static assets in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ReWear AI running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ReWear AI server:', err);
  process.exit(1);
});
