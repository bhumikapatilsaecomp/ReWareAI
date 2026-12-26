import { GoogleGenAI } from '@google/genai';
import type { Garment, GarmentPathway, NgoWishlist, RestyleIdea } from './types.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleAiError(err: unknown): never {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    throw new Error('Gemini API key was rejected. Please verify your key in Settings > Secrets.');
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    throw new Error('AI quota reached. Please try again shortly or check Settings > Secrets.');
  }
  throw new Error(msg || 'AI analysis failed unexpectedly.');
}

export interface VisionAnalysisResult {
  title: string;
  category: string;
  brandGuess: string;
  fabric: string;
  color: string;
  conditionScore: number;
  conditionNotes: string;
  suggestedPriceMin: number;
  suggestedPriceMax: number;
  sustainabilityScore: number;
  waterSavedLiters: number;
  co2SavedKg: number;
  suggestedPathway: GarmentPathway;
  pathwayReason: string;
  restyleIdeas: RestyleIdea[];
}

export async function analyzeGarmentImage(params: {
  imageBase64: string;
  mimeType: string;
  titleHint?: string;
  notes?: string;
}): Promise<VisionAnalysisResult> {
  try {
    const ai = getClient();
    const promptText = [
      'You are a sustainable fashion appraiser and circular-economy specialist for ReWear AI (Indian market, INR pricing).',
      'Examine this garment image carefully and return a strict JSON object with realistic secondhand appraisal values.',
      params.titleHint ? `User title hint: ${params.titleHint}` : '',
      params.notes ? `User notes: ${params.notes}` : '',
      'Choose category from: "Saree & Ethnic", "Denim", "Tailored", "Knitwear", "Casual Wear", "Outerwear", "Footwear & Accessories".',
      'Choose suggestedPathway from: "SELL_P2P", "SHOPKEEPER_AUCTION", "DONATE", "RESTYLE".',
      'Include 3 practical, creative restyleIdeas tailored specifically to this garment.',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: params.mimeType,
          data: params.imageBase64,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            category: { type: 'string' },
            brandGuess: { type: 'string' },
            fabric: { type: 'string' },
            color: { type: 'string' },
            conditionScore: { type: 'integer' },
            conditionNotes: { type: 'string' },
            suggestedPriceMin: { type: 'integer' },
            suggestedPriceMax: { type: 'integer' },
            sustainabilityScore: { type: 'integer' },
            waterSavedLiters: { type: 'integer' },
            co2SavedKg: { type: 'number' },
            suggestedPathway: { type: 'string' },
            pathwayReason: { type: 'string' },
            restyleIdeas: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  summary: { type: 'string' },
                  difficulty: { type: 'string' },
                  estimatedTailorCostInr: { type: 'integer' },
                  materials: { type: 'array', items: { type: 'string' } },
                  steps: { type: 'array', items: { type: 'string' } },
                },
                required: ['title', 'summary', 'difficulty', 'estimatedTailorCostInr', 'materials', 'steps'],
              },
            },
          },
          required: [
            'title',
            'category',
            'brandGuess',
            'fabric',
            'color',
            'conditionScore',
            'conditionNotes',
            'suggestedPriceMin',
            'suggestedPriceMax',
            'sustainabilityScore',
            'waterSavedLiters',
            'co2SavedKg',
            'suggestedPathway',
            'pathwayReason',
            'restyleIdeas',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Gemini returned an empty appraisal response.');
    const parsed = JSON.parse(raw) as VisionAnalysisResult;
    parsed.conditionScore = Math.max(1, Math.min(10, Math.round(parsed.conditionScore || 7)));
    parsed.sustainabilityScore = Math.max(50, Math.min(100, Math.round(parsed.sustainabilityScore || 88)));
    if (!['SELL_P2P', 'SHOPKEEPER_AUCTION', 'DONATE', 'RESTYLE'].includes(parsed.suggestedPathway)) {
      parsed.suggestedPathway = 'SHOPKEEPER_AUCTION';
    }
    parsed.restyleIdeas = (parsed.restyleIdeas || []).slice(0, 3).map((idea) => ({
      ...idea,
      difficulty:
        idea.difficulty === 'Easy' || idea.difficulty === 'Intermediate' || idea.difficulty === 'Master Tailor'
          ? idea.difficulty
          : 'Intermediate',
    }));
    return parsed;
  } catch (err) {
    handleAiError(err);
  }
}

export async function generateRestyleBlueprints(params: {
  garment?: Garment;
  imageBase64?: string;
  mimeType?: string;
  titleHint?: string;
  stylePreference: string;
}): Promise<RestyleIdea[]> {
  try {
    const ai = getClient();
    const { garment, imageBase64, mimeType, titleHint, stylePreference } = params;
    const textLines = garment
      ? [
          'Create 3 specific, wearable upcycling tailoring blueprints for this garment.',
          `Garment: ${garment.title}`,
          `Category: ${garment.category}, Fabric: ${garment.fabric}, Color: ${garment.color}, Condition: ${garment.conditionScore}/10`,
          `Description: ${garment.description}`,
          `Desired style direction: ${stylePreference}`,
          'Return concise, pointwise styling instructions for materials and step-by-step tailoring.',
          'Use INR tailoring costs realistic for independent Indian tailors (₹400 to ₹2,800).',
        ]
      : [
          'Inspect this uploaded garment photo carefully and create 3 specific, wearable upcycling tailoring blueprints.',
          titleHint ? `User garment note/title: ${titleHint}` : '',
          `Desired style direction: ${stylePreference}`,
          'Return concise, pointwise styling instructions for materials and step-by-step tailoring tailored to what you see in the photo.',
          'Use INR tailoring costs realistic for independent Indian tailors (₹400 to ₹2,800).',
        ];

    const input: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (imageBase64 && mimeType) {
      input.push({
        type: 'image',
        mime_type: mimeType,
        data: imageBase64,
      });
    }
    input.push({
      type: 'text',
      text: textLines.filter(Boolean).join('\n'),
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              summary: { type: 'string' },
              difficulty: { type: 'string' },
              estimatedTailorCostInr: { type: 'integer' },
              materials: { type: 'array', items: { type: 'string' } },
              steps: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'summary', 'difficulty', 'estimatedTailorCostInr', 'materials', 'steps'],
          },
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Gemini returned empty restyling blueprints.');
    const list = JSON.parse(raw) as RestyleIdea[];
    return list.slice(0, 3).map((idea) => ({
      ...idea,
      difficulty:
        idea.difficulty === 'Easy' || idea.difficulty === 'Intermediate' || idea.difficulty === 'Master Tailor'
          ? idea.difficulty
          : 'Intermediate',
    }));
  } catch (err) {
    handleAiError(err);
  }
}

export async function rankNgoWishlists(params: {
  garment: Garment;
  wishlists: Array<NgoWishlist & { ngoName: string; ngoCity: string }>;
}): Promise<Array<{ wishlistId: string; matchScore: number; reason: string }>> {
  try {
    const ai = getClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'text',
          text: [
            'Match this garment against active verified NGO wishlists and score suitability from 0 to 100.',
            `Garment: ${params.garment.title} | Category: ${params.garment.category} | Fabric: ${params.garment.fabric} | Size: ${params.garment.size} | City: ${params.garment.city}`,
            'Wishlists JSON:',
            JSON.stringify(
              params.wishlists.map((w) => ({
                id: w.id,
                ngoName: w.ngoName,
                city: w.ngoCity,
                title: w.title,
                category: w.category,
                sizeRange: w.sizeRange,
                urgency: w.urgency,
                remaining: w.quantityNeeded - w.quantityFulfilled,
              }))
            ),
          ].join('\n'),
        },
      ],
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              wishlistId: { type: 'string' },
              matchScore: { type: 'integer' },
              reason: { type: 'string' },
            },
            required: ['wishlistId', 'matchScore', 'reason'],
          },
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) return [];
    const results = JSON.parse(raw) as Array<{ wishlistId: string; matchScore: number; reason: string }>;
    return results.sort((a, b) => b.matchScore - a.matchScore);
  } catch (err) {
    handleAiError(err);
  }
}

export interface AssistantMessage {
  role: 'user' | 'assistant';
  text: string;
}

export async function answerAppAssistant(params: {
  message: string;
  history: AssistantMessage[];
  contextSummary: string;
}): Promise<string> {
  try {
    const ai = getClient();
    const systemInstruction = [
      'You are the helpful in-app assistant for ReWear AI, a circular-fashion marketplace in India (INR pricing).',
      'Your job is to answer user questions clearly, warmly, and concisely about how to use this app.',
      'Use short paragraphs or plain numbered/bulleted steps when helpful. Avoid heavy markdown symbols like ** or ###.',
      'Always answer accurately based only on these real ReWear AI features:',
      '1. Upload Garment (One Upload, Multiple Opportunities): Click "Upload Garment" on the home page, upload a JPEG, PNG, or WebP photo (max 6 MB), and click "Submit" for AI appraisal (fabric, condition, INR resale range, water & CO2 savings). After submitting, choose one of 4 buttons: Sell, Sell to Shopkeeper, Donate, or Restyle. You can also click the "Restyle" button right next to "Submit" immediately after uploading a photo.',
      '2. Sign In & Account Profile: Click the "Sign In" button in the top bar and choose USER, BUYER, SHOPKEEPER, or ORGANIZATION/NGO. Every role goes directly to the Account page Profile Info tab where you can fill in and save your role-specific details.',
      '3. Marketplace (Sell / Buy): Browse pre-loved garments on the home page, filter by category/pathway/search, inspect any item, and purchase directly.',
      '4. Partner Shops (Sell to Shopkeeper): Visit "Partner Shops" to view verified thrift stores and boutiques that make competitive cash or store-credit bids with pickup.',
      '5. Donate (100% Free): Visit "Donate" to give clothes away completely free. Select any available NGO/organization (full address and phone shown), set the number of clothing units, choose either "Visit Organization" or "Send by Post", and confirm.',
      '6. AI Restyle Studio: Visit "Restyle" (or click Restyle right after uploading a photo), choose a style direction, and click "Restyle" to get 3 pointwise styling options with steps, materials, difficulty, INR tailor estimates, and visual reference images. You can also book local tailors listed below.',
      '7. Impact & Admin: Visit "Account" to track saved listings, offers, donations, environmental impact (water & CO2 saved), and manage your profile.',
      'If a user asks something unrelated to fashion circularity or ReWear AI, gently guide them back to how you can help them use the app.',
      'Live app directory snapshot:',
      params.contextSummary,
    ].join('\n');

    const inputSteps: Array<{
      type: 'user_input' | 'model_output';
      content: Array<{ type: 'text'; text: string }>;
    }> = [];

    for (const turn of params.history.slice(-10)) {
      inputSteps.push({
        type: turn.role === 'user' ? 'user_input' : 'model_output',
        content: [{ type: 'text', text: turn.text }],
      });
    }
    inputSteps.push({
      type: 'user_input',
      content: [{ type: 'text', text: params.message }],
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) throw new Error('Assistant returned an empty reply.');
    return reply;
  } catch (err) {
    handleAiError(err);
  }
}
