import { useRef, useState, type ChangeEvent } from 'react';
import { ArrowRight, Check, HeartHandshake, Scissors, Store, Tag, Upload } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatInr,
  type AiAnalysis,
  type AppView,
  type Garment,
  type GarmentPathway,
  type PublicUser,
} from '../lib/types';

interface UploadHubViewProps {
  user: PublicUser | null;
  onDemoSignIn: (role: 'USER' | 'SHOPKEEPER' | 'NGO') => Promise<void>;
  onPublished: (garment: Garment, nextView?: AppView) => void;
  onOpenRestyleWithDraft: (draft: {
    previewUrl: string;
    imageBase64: string;
    mimeType: string;
    titleHint: string;
  }) => void;
  onNavigate: (view: AppView) => void;
}

export function UploadHubView({
  user,
  onDemoSignIn,
  onPublished,
  onOpenRestyleWithDraft,
  onNavigate,
}: UploadHubViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [titleHint, setTitleHint] = useState('');
  const [notes, setNotes] = useState('');
  const [size, setSize] = useState('M');
  const [city, setCity] = useState(user?.city || 'Mumbai');

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [savedImageUrl, setSavedImageUrl] = useState<string>('');
  const [selectedPathway, setSelectedPathway] = useState<GarmentPathway>('SHOPKEEPER_AUCTION');
  const [askingPrice, setAskingPrice] = useState<number>(2000);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string>('');

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please choose a JPEG, PNG, or WebP garment photograph.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Photograph must be smaller than 6 MB.');
      return;
    }
    setMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setPreviewUrl(result);
      const base64 = result.split(',')[1] || '';
      setImageBase64(base64);
      setAnalysis(null);
      setSavedImageUrl('');
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imageBase64) {
      setError('Upload a garment photograph first so Gemini can inspect its fabric and condition.');
      return;
    }
    setError('');
    setAnalyzing(true);
    try {
      const data = await apiRequest<{ analysis: AiAnalysis; imageUrl: string }>('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64,
          mimeType,
          titleHint: titleHint.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      setAnalysis(data.analysis);
      setSavedImageUrl(data.imageUrl);
      setSelectedPathway(data.analysis.suggestedPathway);
      const midpoint = Math.round((data.analysis.suggestedPriceMin + data.analysis.suggestedPriceMax) / 2);
      setAskingPrice(midpoint);
      if (!titleHint.trim() && data.analysis.title) {
        setTitleHint(data.analysis.title);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze this photograph right now.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handlePublish = async (pathway: GarmentPathway) => {
    if (!analysis || !savedImageUrl) return;
    setError('');
    setPublishing(true);
    try {
      if (!user) {
        await onDemoSignIn('USER');
      }
      const res = await apiRequest<{ garment: Garment }>('/api/garments', {
        method: 'POST',
        body: JSON.stringify({
          title: titleHint.trim() || analysis.title || 'Appraised Garment',
          description: notes.trim() || analysis.conditionNotes,
          category: analysis.category,
          brand: analysis.brandGuess || 'Independent Label',
          size,
          fabric: analysis.fabric || analysis.fabricGuess || 'Natural Blend',
          color: analysis.color,
          city,
          conditionScore: analysis.conditionScore,
          imageUrl: savedImageUrl,
          estimatedMinPrice: analysis.suggestedPriceMin,
          estimatedMaxPrice: analysis.suggestedPriceMax,
          askingPrice: Math.max(0, Math.round(askingPrice)),
          chosenPathway: pathway,
          waterSavedLiters: analysis.waterSavedLiters,
          co2SavedKg: analysis.co2SavedKg,
          aiAnalysis: analysis,
        }),
      });
      const nextView: AppView =
        pathway === 'SHOPKEEPER_AUCTION'
          ? 'shops'
          : pathway === 'DONATE'
            ? 'donate'
            : pathway === 'RESTYLE'
              ? 'restyle'
              : 'home';
      onPublished(res.garment, nextView);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish garment.');
    } finally {
      setPublishing(false);
    }
  };

  const pathwayToView = (pathway: GarmentPathway): AppView => {
    if (pathway === 'SHOPKEEPER_AUCTION') return 'shops';
    if (pathway === 'DONATE') return 'donate';
    if (pathway === 'RESTYLE') return 'restyle';
    return 'home';
  };

  const handleOpenRestyleDirectly = () => {
    if (previewUrl && imageBase64) {
      onOpenRestyleWithDraft({
        previewUrl,
        imageBase64,
        mimeType,
        titleHint: titleHint.trim(),
      });
      return;
    }
    onNavigate('restyle');
  };

  const handleSelectOptionButton = async (pathway: GarmentPathway) => {
    setSelectedPathway(pathway);
    if (pathway === 'RESTYLE' && previewUrl && imageBase64 && !analysis) {
      handleOpenRestyleDirectly();
      return;
    }
    if (analysis && savedImageUrl) {
      await handlePublish(pathway);
      return;
    }
    onNavigate(pathwayToView(pathway));
  };

  const pathways: Array<{
    id: GarmentPathway;
    title: string;
    subtitle: string;
    actionLabel: string;
    icon: typeof Tag;
  }> = [
    {
      id: 'SELL_P2P',
      title: 'Sell',
      subtitle: analysis
        ? `List at ${formatInr(askingPrice)} (estimated ${formatInr(analysis.suggestedPriceMin)}–${formatInr(analysis.suggestedPriceMax)}).`
        : 'Sell directly to individual buyers.',
      actionLabel: 'Sell',
      icon: Tag,
    },
    {
      id: 'SHOPKEEPER_AUCTION',
      title: 'Sell to Shopkeeper',
      subtitle: 'Invite verified thrift stores and boutiques to submit competitive cash or store-credit bids.',
      actionLabel: 'Sell to Shopkeeper',
      icon: Store,
    },
    {
      id: 'DONATE',
      title: 'Donate',
      subtitle: 'Match directly with verified shelters and orphanages actively requesting this category.',
      actionLabel: 'Donate',
      icon: HeartHandshake,
    },
    {
      id: 'RESTYLE',
      title: 'Restyle',
      subtitle: analysis?.restyleIdeas[0]
        ? `Top concept: ${analysis.restyleIdeas[0].title}. Connect with local tailors.`
        : 'Explore upcycling blueprints with local tailors.',
      actionLabel: 'Restyle',
      icon: Scissors,
    },
  ];

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12 animate-fade-up">
      <div className="pb-8 border-b border-[#E4DFD5]">
        <p className="text-xs font-medium text-[#1F4A38] mb-2">One upload, multiple opportunities</p>
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1B1F1C] tracking-tight text-balance">
          Appraise a garment and choose its next chapter.
        </h1>
        <p className="mt-2.5 text-sm text-[#5A625B] max-w-[60ch]">
          Upload one clear daylight photo. We identify fiber, condition, resale value, environmental offset, and tailored options for selling, bidding, donating, or restyling.
        </p>
      </div>

      {error && (
        <div className="mt-6 p-4 bg-[#FBF3E8] border border-[#E5C9A3] text-sm text-[#7A440A]" role="alert">
          {error}
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left column: Photo Upload & Metadata */}
        <div className="lg:col-span-5 space-y-6">
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            className="border border-dashed border-[#C7C0B3] bg-white hover:border-[#1F4A38] transition-colors cursor-pointer overflow-hidden"
          >
            {previewUrl ? (
              <div className="aspect-[4/3] w-full bg-[#F2EFE9]">
                <img src={previewUrl} alt="Selected garment preview" className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="aspect-[4/3] flex flex-col items-center justify-center px-6 text-center">
                <Upload className="w-7 h-7 stroke-[1.4] text-[#1F4A38] mb-3" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#1B1F1C]">Choose a garment photo</p>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="upload-title" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                Garment title (optional)
              </label>
              <input
                id="upload-title"
                type="text"
                value={titleHint}
                onChange={(e) => setTitleHint(e.target.value)}
                placeholder="e.g., Linen Summer Blazer"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
              />
            </div>

            <div>
              <label htmlFor="upload-size" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                Size
              </label>
              <select
                id="upload-size"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
              >
                {['XS', 'S', 'M', 'L', 'XL', 'Free Size'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="upload-city" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                City
              </label>
              <input
                id="upload-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Mumbai"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="upload-notes" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                Condition notes or brand (optional)
              </label>
              <textarea
                id="upload-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mention purchase history, alterations, or any small marks..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38] resize-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={analyzing || !imageBase64}
              onClick={handleAnalyze}
              className="flex-1 py-3.5 px-5 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] disabled:bg-[#A9B3AD] disabled:cursor-not-allowed transition-colors rounded-md cursor-pointer"
            >
              {analyzing ? 'Submitting...' : 'Submit'}
            </button>
            {previewUrl && imageBase64 && (
              <button
                type="button"
                onClick={handleOpenRestyleDirectly}
                className="inline-flex items-center justify-center gap-2 py-3.5 px-5 text-sm font-semibold text-[#1F4A38] bg-[#EDF3EF] hover:bg-[#DFEAE3] border border-[#1F4A38] transition-colors rounded-md cursor-pointer whitespace-nowrap"
              >
                <Scissors className="w-4 h-4" aria-hidden="true" />
                <span>Restyle</span>
              </button>
            )}
          </div>
          {!user && (
            <p className="text-xs text-[#5A625B]">
              Publishing will sign you into the member demo workspace if you haven’t signed in yet.
            </p>
          )}
        </div>

        {/* Right column: Opportunity Hub Results */}
        <div className="lg:col-span-7">
          {analyzing ? (
            <div className="border border-[#E4DFD5] bg-white p-8 space-y-6 animate-pulse">
              <div className="h-4 w-36 bg-[#EAE5DC]" />
              <div className="h-8 w-2/3 bg-[#EAE5DC]" />
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#E4DFD5]">
                <div className="h-14 bg-[#F2EFE9]" />
                <div className="h-14 bg-[#F2EFE9]" />
                <div className="h-14 bg-[#F2EFE9]" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
                <div className="h-28 bg-[#F2EFE9]" />
                <div className="h-28 bg-[#F2EFE9]" />
                <div className="h-28 bg-[#F2EFE9]" />
                <div className="h-28 bg-[#F2EFE9]" />
              </div>
            </div>
          ) : !analysis ? (
            <div className="border border-[#E4DFD5] bg-white p-8 sm:p-10">
              <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">Your Opportunity Hub</h2>
              <p className="mt-2 text-sm text-[#5A625B] max-w-[54ch]">
                Once you analyze a photo, all four pathways unlock here side by side so you can compare earnings, impact, and restyling ideas before publishing.
              </p>
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-[#E4DFD5]">
                {pathways.map((p) => {
                  const Icon = p.icon;
                  const isSelected = selectedPathway === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectOptionButton(p.id)}
                      className={`p-5 text-left border rounded-md transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4A38] ${
                        isSelected
                          ? 'border-[#1F4A38] bg-[#EDF3EF]/60'
                          : 'border-[#E4DFD5] bg-[#FAF8F4] hover:border-[#1F4A38] hover:bg-[#EDF3EF]/40'
                      }`}
                    >
                      <div>
                        <Icon className="w-4 h-4 text-[#1F4A38] mb-2.5" aria-hidden="true" />
                        <h3 className="text-sm font-semibold text-[#1B1F1C]">{p.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#5A625B]">{p.subtitle}</p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F4A38]">
                        <span>Open {p.title}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="border border-[#E4DFD5] bg-white p-6 sm:p-8 space-y-8 animate-fade-up">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A625B]">
                  <span>
                    {analysis.category} <span aria-hidden="true">·</span> {analysis.fabric || analysis.fabricGuess} <span aria-hidden="true">·</span> {analysis.color}
                  </span>
                  <span className="font-medium text-[#1F4A38]">
                    Recommended: {pathways.find((p) => p.id === analysis.suggestedPathway)?.title}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-medium text-[#1B1F1C]">
                  {titleHint || analysis.title}
                </h2>
                <p className="mt-2 text-sm text-[#5A625B] leading-relaxed">{analysis.conditionNotes}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-5 border-y border-[#E4DFD5]">
                <div>
                  <p className="font-mono text-lg font-medium text-[#1B1F1C] tabular-nums">
                    {formatInr(analysis.suggestedPriceMin)}–{formatInr(analysis.suggestedPriceMax)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A625B]">Estimated value</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-medium text-[#1B1F1C] tabular-nums">
                    {analysis.conditionScore}/10
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A625B]">Condition score</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-medium text-[#1B1F1C] tabular-nums">
                    {analysis.waterSavedLiters.toLocaleString('en-IN')} L
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A625B]">Water preserved</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-medium text-[#1F4A38] tabular-nums">
                    {analysis.co2SavedKg.toFixed(1)} kg
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A625B]">CO2 avoided</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F2EFE9] p-4">
                <div>
                  <p className="text-xs font-semibold text-[#1B1F1C]">Set listing / reserve price (INR)</p>
                  <p className="text-xs text-[#5A625B] mt-0.5">{analysis.pathwayReason}</p>
                </div>
                <input
                  type="number"
                  min={100}
                  step={50}
                  value={askingPrice}
                  onChange={(e) => setAskingPrice(Number(e.target.value))}
                  aria-label="Asking price in INR"
                  className="w-32 px-3 py-2 font-mono text-sm font-medium bg-white border border-[#E4DFD5] rounded-md text-[#1B1F1C] tabular-nums focus:outline-none focus:border-[#1F4A38]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {pathways.map((p) => {
                  const Icon = p.icon;
                  const isRecommended = p.id === analysis.suggestedPathway;
                  const isSelected = p.id === selectedPathway;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPathway(p.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedPathway(p.id);
                      }}
                      className={`p-5 border transition-colors cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'border-[#1F4A38] bg-[#EDF3EF]/50'
                          : 'border-[#E4DFD5] bg-white hover:border-[#1F4A38]/50'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <Icon className="w-4 h-4 text-[#1F4A38]" aria-hidden="true" />
                          {isRecommended && (
                            <span className="text-[11px] font-medium text-[#1F4A38] inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" /> Suggested
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-[#1B1F1C]">{p.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#5A625B]">{p.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        disabled={publishing}
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePublish(p.id);
                        }}
                        className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] disabled:opacity-60 rounded-md cursor-pointer"
                      >
                        <span>{publishing && selectedPathway === p.id ? 'Publishing...' : p.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {analysis.restyleIdeas.length > 0 && (
                <div className="pt-6 border-t border-[#E4DFD5]">
                  <h3 className="text-sm font-semibold text-[#1B1F1C] mb-3">Previewed restyle concepts</h3>
                  <div className="divide-y divide-[#E4DFD5]">
                    {analysis.restyleIdeas.map((idea) => (
                      <div key={idea.title} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-[#1B1F1C]">{idea.title}</p>
                          <p className="text-xs text-[#5A625B] mt-0.5">{idea.summary}</p>
                        </div>
                        <span className="font-mono text-xs text-[#5A625B] whitespace-nowrap tabular-nums">
                          Est. {formatInr(idea.estimatedTailorCostInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
