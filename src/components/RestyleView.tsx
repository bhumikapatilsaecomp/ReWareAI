import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { MapPin, Scissors, Upload, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  formatInr,
  type Garment,
  type PublicUser,
  type RestyleBooking,
  type RestyleIdea,
  type TailorProfile,
} from '../lib/types';
import { GarmentImage } from './GarmentImage';

export interface RestyleDraft {
  previewUrl: string;
  imageBase64: string;
  mimeType: string;
  titleHint: string;
}

interface RestyleViewProps {
  user: PublicUser | null;
  garments: Garment[];
  preselectedGarmentId?: string | null;
  uploadedDraft: RestyleDraft | null;
  onUpdateDraft: (draft: RestyleDraft | null) => void;
  onDemoSignIn: (role: 'USER' | 'SHOPKEEPER' | 'NGO') => Promise<void>;
}

const STYLE_DIRECTIONS = [
  'Modern Casual',
  'Festive Fusion',
  'Minimalist Everyday',
  'Structured Workwear',
  'Statement Accessories',
];

const RESTYLE_REFERENCE_IMAGES = [
  {
    src: '/src/assets/images/restyle_saree_jacket_1798267118231.jpg',
    label: 'Tailored silk jacket reference',
    keywords: ['saree', 'silk', 'banarasi', 'jacket', 'nehru', 'festive', 'blazer', 'vest', 'ethnic', 'brocade'],
  },
  {
    src: '/src/assets/images/restyle_denim_sashiko_1798267118182.jpg',
    label: 'Sashiko denim rework reference',
    keywords: ['denim', 'jean', 'indigo', 'stitch', 'sashiko', 'patch', 'mend', 'outerwear', 'coat', 'utility'],
  },
  {
    src: '/src/assets/images/restyle_kurta_shirt_1798267118518.jpg',
    label: 'Cropped boxy shirt reference',
    keywords: ['kurta', 'shirt', 'cotton', 'linen', 'crop', 'camp', 'boxy', 'tunic', 'block', 'dress', 'casual'],
  },
];

function assignReferenceImages(ideas: RestyleIdea[], contextText: string): Array<{ src: string; label: string }> {
  const used = new Set<number>();
  return ideas.map((idea, idx) => {
    const haystack = `${idea.title} ${idea.summary} ${contextText}`.toLowerCase();
    let bestIdx = -1;
    let bestScore = -1;

    RESTYLE_REFERENCE_IMAGES.forEach((img, i) => {
      if (used.has(i) && ideas.length <= RESTYLE_REFERENCE_IMAGES.length) return;
      const score = img.keywords.reduce((acc, kw) => (haystack.includes(kw) ? acc + 1 : acc), 0);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    });

    if (bestIdx === -1) {
      bestIdx = idx % RESTYLE_REFERENCE_IMAGES.length;
    }
    used.add(bestIdx);
    return {
      src: RESTYLE_REFERENCE_IMAGES[bestIdx].src,
      label: RESTYLE_REFERENCE_IMAGES[bestIdx].label,
    };
  });
}

export function RestyleView({
  user,
  garments,
  preselectedGarmentId,
  uploadedDraft,
  onUpdateDraft,
  onDemoSignIn,
}: RestyleViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState<string>(preselectedGarmentId || garments[0]?.id || '');
  const [stylePref, setStylePref] = useState<string>(STYLE_DIRECTIONS[0]);
  const [ideas, setIdeas] = useState<RestyleIdea[]>([]);
  const [generating, setGenerating] = useState(false);

  const [tailors, setTailors] = useState<TailorProfile[]>([]);
  const [bookings, setBookings] = useState<RestyleBooking[]>([]);
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('All');
  const [bookTarget, setBookTarget] = useState<TailorProfile | null>(null);
  const [conceptTitle, setConceptTitle] = useState('');
  const [bookNotes, setBookNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedGarment = garments.find((g) => g.id === selectedId) || garments[0];
  const isUsingDraft = Boolean(uploadedDraft?.previewUrl && uploadedDraft?.imageBase64);

  useEffect(() => {
    if (preselectedGarmentId) setSelectedId(preselectedGarmentId);
  }, [preselectedGarmentId]);

  useEffect(() => {
    if (isUsingDraft) {
      setIdeas([]);
      return;
    }
    if (selectedGarment?.aiAnalysis?.restyleIdeas) {
      setIdeas(selectedGarment.aiAnalysis.restyleIdeas);
    } else {
      setIdeas([]);
    }
  }, [selectedId, garments, isUsingDraft]);

  const loadTailors = async () => {
    try {
      const res = await apiRequest<{ tailors: TailorProfile[]; bookings: RestyleBooking[] }>('/api/tailors');
      setTailors(res.tailors);
      setBookings(res.bookings);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load tailors.' });
    }
  };

  useEffect(() => {
    loadTailors();
  }, []);

  const handleUploadPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFeedback({ type: 'err', text: 'Please choose a JPEG, PNG, or WebP garment photograph.' });
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setFeedback({ type: 'err', text: 'Photograph must be smaller than 6 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.split(',')[1] || '';
      onUpdateDraft({
        previewUrl: result,
        imageBase64: base64,
        mimeType: file.type,
        titleHint: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
      });
      setIdeas([]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRestyle = async () => {
    if (!isUsingDraft && !selectedGarment) {
      setFeedback({ type: 'err', text: 'Upload a garment photo or pick a garment from your closet first.' });
      return;
    }
    setGenerating(true);
    setFeedback(null);
    try {
      const payload = isUsingDraft && uploadedDraft
        ? {
            imageBase64: uploadedDraft.imageBase64,
            mimeType: uploadedDraft.mimeType,
            titleHint: uploadedDraft.titleHint || undefined,
            stylePreference: stylePref,
          }
        : {
            garmentId: selectedGarment!.id,
            stylePreference: stylePref,
          };

      const res = await apiRequest<{ ideas: RestyleIdea[] }>('/api/ai/restyle', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setIdeas(res.ideas);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to generate restyle options.' });
    } finally {
      setGenerating(false);
    }
  };

  const handleBookTailor = async () => {
    const targetGarmentId = selectedGarment?.id || garments[0]?.id;
    if (!bookTarget || !targetGarmentId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      if (!user) await onDemoSignIn('USER');
      await apiRequest('/api/tailors/bookings', {
        method: 'POST',
        body: JSON.stringify({
          garmentId: targetGarmentId,
          tailorId: bookTarget.id,
          conceptTitle: conceptTitle.trim() || ideas[0]?.title || 'Custom Alteration',
          estimatedCostInr: ideas[0]?.estimatedTailorCostInr || bookTarget.startingPriceInr,
          notes: bookNotes,
        }),
      });
      setFeedback({ type: 'ok', text: `Consultation requested with ${bookTarget.studioName}.` });
      setBookTarget(null);
      setBookNotes('');
      await loadTailors();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not book tailor.' });
    } finally {
      setSubmitting(false);
    }
  };

  const specialties = ['All', ...Array.from(new Set(tailors.map((t) => t.specialty)))];
  const filteredTailors =
    specialtyFilter === 'All' ? tailors : tailors.filter((t) => t.specialty === specialtyFilter);

  const referenceImages = assignReferenceImages(
    ideas,
    isUsingDraft ? uploadedDraft?.titleHint || '' : `${selectedGarment?.title || ''} ${selectedGarment?.category || ''} ${selectedGarment?.fabric || ''}`
  );

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12 animate-fade-up">
      <div className="pb-8 border-b border-[#E4DFD5]">
        <p className="text-xs font-medium text-[#1F4A38] mb-2">AI Restyle Studio</p>
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1B1F1C] tracking-tight text-balance">
          Reimagine cherished fabrics with independent tailors.
        </h1>
        <p className="mt-2.5 text-sm text-[#5A625B] max-w-[60ch]">
          Use your uploaded garment photo or pick a closet piece, click Restyle, and explore pointwise styling options paired with visual concept references.
        </p>
      </div>

      {feedback && (
        <div
          className={`mt-6 p-4 text-sm border ${
            feedback.type === 'ok'
              ? 'bg-[#EDF3EF] border-[#C6DDD0] text-[#1F4A38]'
              : 'bg-[#FBF3E8] border-[#E5C9A3] text-[#7A440A]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Uploaded image / Garment selector + Restyle action */}
        <div className="lg:col-span-5 bg-white border border-[#E4DFD5] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[#1B1F1C]">
              {isUsingDraft ? 'Uploaded garment photo' : 'Garment to restyle'}
            </p>
            <div className="flex items-center gap-3">
              {isUsingDraft && (
                <button
                  type="button"
                  onClick={() => onUpdateDraft(null)}
                  className="text-xs text-[#5A625B] hover:text-[#1B1F1C] underline cursor-pointer"
                >
                  Use closet item
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F4A38] hover:text-[#163628] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isUsingDraft ? 'Change photo' : 'Upload photo'}</span>
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleUploadPhoto}
            className="hidden"
          />

          {isUsingDraft && uploadedDraft ? (
            <div className="border border-[#E4DFD5]">
              <div className="aspect-[4/3] w-full bg-[#F2EFE9] overflow-hidden">
                <img
                  src={uploadedDraft.previewUrl}
                  alt={uploadedDraft.titleHint || 'Uploaded garment'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 text-xs text-[#5A625B] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1B1F1C] truncate">
                    {uploadedDraft.titleHint || 'Uploaded garment'}
                  </p>
                  <p className="mt-0.5">Ready — click Restyle below for pointwise options</p>
                </div>
              </div>
            </div>
          ) : selectedGarment ? (
            <div className="space-y-4">
              <div className="border border-[#E4DFD5]">
                <GarmentImage src={selectedGarment.imageUrls[0]} alt={selectedGarment.title} aspectClass="aspect-[4/3]" />
                <div className="p-4 text-xs text-[#5A625B]">
                  <p className="text-sm font-semibold text-[#1B1F1C]">{selectedGarment.title}</p>
                  <p className="mt-1">
                    {selectedGarment.fabric} · {selectedGarment.color} · Condition {selectedGarment.conditionScore}/10
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="restyle-garment" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                  Or switch garment from catalog
                </label>
                <select
                  id="restyle-garment"
                  value={selectedId}
                  onChange={(e) => {
                    onUpdateDraft(null);
                    setSelectedId(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md"
                >
                  {garments.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} · {g.fabric}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className="aspect-[4/3] border border-dashed border-[#C7C0B3] bg-[#FAF8F4] flex flex-col items-center justify-center px-6 text-center cursor-pointer hover:border-[#1F4A38]"
            >
              <Upload className="w-6 h-6 text-[#1F4A38] mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#1B1F1C]">Upload a garment photo</p>
              <p className="mt-1 text-xs text-[#5A625B]">JPEG, PNG, or WebP up to 6 MB</p>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-[#5A625B] mb-2">Style direction</p>
            <div className="flex flex-wrap gap-1.5">
              {STYLE_DIRECTIONS.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setStylePref(dir)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
                    stylePref === dir
                      ? 'bg-[#1F4A38] text-white border-[#1F4A38]'
                      : 'bg-[#FAF8F4] text-[#5A625B] border-[#E4DFD5] hover:text-[#1B1F1C]'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={generating || (!isUsingDraft && !selectedGarment)}
            onClick={handleRestyle}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] disabled:opacity-50 rounded-md cursor-pointer"
          >
            <Scissors className="w-4 h-4" aria-hidden="true" />
            <span>{generating ? 'Restyling...' : 'Restyle'}</span>
          </button>
        </div>

        {/* Right column: Pointwise Styling Options with Visual Reference Images */}
        <div className="lg:col-span-7 space-y-5">
          {generating ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-56 bg-[#EAE5DC] animate-pulse" />
              ))}
            </div>
          ) : ideas.length === 0 ? (
            <div className="bg-white border border-[#E4DFD5] p-10 text-center">
              <Scissors className="w-6 h-6 text-[#1F4A38]/60 mx-auto mb-3" aria-hidden="true" />
              <p className="font-display text-xl text-[#1B1F1C]">Click Restyle to view styling options</p>
              <p className="mt-1.5 text-sm text-[#5A625B] max-w-[44ch] mx-auto">
                We will generate 3 pointwise restyling concepts with materials, alteration steps, tailor estimates, and visual preview images.
              </p>
            </div>
          ) : (
            ideas.map((idea, idx) => {
              const refImg = referenceImages[idx];
              return (
                <article key={idea.title} className="bg-white border border-[#E4DFD5] overflow-hidden">
                  <div className="grid grid-cols-1 md:grid-cols-12">
                    {/* Visual Concept Reference Image */}
                    <div className="md:col-span-4 bg-[#F2EFE9] border-b md:border-b-0 md:border-r border-[#E4DFD5] flex flex-col">
                      <div className="aspect-[4/3] md:aspect-auto md:flex-1 w-full overflow-hidden">
                        <img
                          src={refImg.src}
                          alt={`${idea.title} visual reference`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="px-3 py-2 text-[11px] text-[#5A625B] bg-[#FAF8F4] border-t border-[#E4DFD5]">
                        {refImg.label}
                      </p>
                    </div>

                    {/* Pointwise Styling Details */}
                    <div className="md:col-span-8 p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#5A625B] tabular-nums">
                            0{idx + 1} <span aria-hidden="true">·</span> {idea.difficulty}
                          </p>
                          <h2 className="mt-1 font-display text-2xl font-medium text-[#1B1F1C]">{idea.title}</h2>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className="font-mono text-base font-medium text-[#1F4A38] tabular-nums">
                            Est. {formatInr(idea.estimatedTailorCostInr)}
                          </p>
                          <p className="text-xs text-[#5A625B]">tailoring estimate</p>
                        </div>
                      </div>

                      <p className="text-sm text-[#5A625B] leading-relaxed">{idea.summary}</p>

                      <div className="pt-4 border-t border-[#E4DFD5] space-y-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#1B1F1C] mb-1.5">Styling steps</p>
                          <ul className="space-y-1.5 text-[#5A625B] list-disc list-inside">
                            {idea.steps.map((step) => (
                              <li key={step} className="leading-relaxed">
                                {step}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <p className="font-semibold text-[#1B1F1C] mb-1.5">Materials needed</p>
                          <ul className="space-y-1 text-[#5A625B] list-disc list-inside">
                            {idea.materials.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConceptTitle(idea.title);
                            if (tailors[0]) setBookTarget(tailors[0]);
                          }}
                          className="text-xs font-semibold text-[#1F4A38] border-b border-[#1F4A38] pb-0.5 cursor-pointer"
                        >
                          Book a tailor for this option
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Local Tailor Directory */}
      <div className="mt-16 pt-10 border-t border-[#E4DFD5]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">Local tailor directory</h2>
            <p className="mt-1 text-sm text-[#5A625B]">Skilled craftspeople specializing in upcycling, saree conversion, and visible mending.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {specialties.map((spec) => (
              <button
                key={spec}
                type="button"
                onClick={() => setSpecialtyFilter(spec)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
                  specialtyFilter === spec
                    ? 'bg-[#1F4A38] text-white border-[#1F4A38]'
                    : 'bg-white text-[#5A625B] border-[#E4DFD5]'
                }`}
              >
                {spec}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredTailors.map((t) => (
            <div key={t.id} className="bg-white border border-[#E4DFD5] p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs text-[#1F4A38] font-medium">{t.specialty}</p>
                <h3 className="mt-1.5 text-base font-semibold text-[#1B1F1C]">{t.studioName}</h3>
                <p className="text-xs text-[#5A625B] mt-0.5 inline-flex items-center gap-1">
                  {t.name} · <MapPin className="w-3 h-3" aria-hidden="true" /> {t.city}
                </p>
                <p className="mt-3 text-xs leading-relaxed text-[#5A625B]">{t.bio}</p>
              </div>
              <div className="mt-5 pt-4 border-t border-[#E4DFD5]">
                <div className="flex items-baseline justify-between text-xs text-[#5A625B] tabular-nums mb-3">
                  <span>From {formatInr(t.startingPriceInr)}</span>
                  <span>{t.turnaroundDays}d turnaround · {t.rating.toFixed(1)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBookTarget(t);
                    setConceptTitle(ideas[0]?.title || 'Custom Alteration');
                  }}
                  className="w-full py-2 text-xs font-semibold text-[#1B1F1C] bg-[#FAF8F4] border border-[#E4DFD5] hover:border-[#1F4A38] rounded-md cursor-pointer"
                >
                  Request Booking
                </button>
              </div>
            </div>
          ))}
        </div>

        {bookings.length > 0 && (
          <div className="mt-10 bg-white border border-[#E4DFD5] p-5">
            <h3 className="text-sm font-semibold text-[#1B1F1C] mb-3">Your recent tailor requests</h3>
            <div className="divide-y divide-[#E4DFD5] text-xs">
              {bookings.map((b) => (
                <div key={b.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <span className="font-medium text-[#1B1F1C]">
                    {b.conceptTitle} · {b.garmentTitle}
                  </span>
                  <span className="text-[#5A625B] tabular-nums">
                    {b.tailorName} · Est. {formatInr(b.estimatedCostInr)} · {b.status.toLowerCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Book Tailor Modal */}
      {bookTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setBookTarget(null)}
        >
          <div
            className="w-full max-w-md bg-[#FAF8F4] border border-[#E4DFD5] p-6 space-y-4 relative animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setBookTarget(null)}
              aria-label="Close booking dialog"
              className="absolute top-4 right-4 text-[#5A625B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div>
              <p className="text-xs font-medium text-[#1F4A38]">Request consultation</p>
              <h3 className="mt-1 font-display text-xl font-medium text-[#1B1F1C]">{bookTarget.studioName}</h3>
              <p className="text-xs text-[#5A625B]">{bookTarget.name} · {bookTarget.contactInfo}</p>
            </div>
            <div>
              <label htmlFor="bk-concept" className="block text-xs font-medium text-[#5A625B] mb-1">
                Restyle concept
              </label>
              <input
                id="bk-concept"
                type="text"
                value={conceptTitle}
                onChange={(e) => setConceptTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4DFD5] rounded-md"
              />
            </div>
            <div>
              <label htmlFor="bk-notes" className="block text-xs font-medium text-[#5A625B] mb-1">
                Fit or fabric preferences
              </label>
              <textarea
                id="bk-notes"
                rows={3}
                value={bookNotes}
                onChange={(e) => setBookNotes(e.target.value)}
                placeholder="Include measurements or preferred pickup day..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4DFD5] rounded-md resize-none"
              />
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleBookTailor}
              className="w-full py-3 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Sending request...' : 'Send Tailor Request'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
