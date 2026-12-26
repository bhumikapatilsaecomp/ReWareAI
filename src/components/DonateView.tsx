import { useEffect, useState } from 'react';
import { Building2, Check, MapPin, Minus, Package, Plus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { DonationFormat, DonationRecord, Garment, NgoProfile, PublicUser } from '../lib/types';

interface DonateViewProps {
  user: PublicUser | null;
  garments: Garment[];
  preselectedGarmentId?: string | null;
  onDemoSignIn: (role: 'USER' | 'SHOPKEEPER' | 'NGO') => Promise<void>;
  onGlobalRefresh: () => Promise<void>;
}

export function DonateView({
  user,
  garments,
  preselectedGarmentId,
  onDemoSignIn,
  onGlobalRefresh,
}: DonateViewProps) {
  const [ngos, setNgos] = useState<NgoProfile[]>([]);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedNgoId, setSelectedNgoId] = useState<string>('');
  const [clothingUnits, setClothingUnits] = useState<number>(1);
  const [donationFormat, setDonationFormat] = useState<DonationFormat>('VISIT');
  const [selectedGarmentId, setSelectedGarmentId] = useState<string>(preselectedGarmentId || '');
  const [itemSummary, setItemSummary] = useState<string>('');
  const [donationDate, setDonationDate] = useState<string>('2026-12-30');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadNgos = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ ngos: NgoProfile[]; donations: DonationRecord[] }>('/api/ngos');
      setNgos(res.ngos);
      setDonations(res.donations);
      if (!selectedNgoId && res.ngos[0]) {
        setSelectedNgoId(res.ngos[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load organizations.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNgos();
  }, []);

  useEffect(() => {
    if (preselectedGarmentId) {
      setSelectedGarmentId(preselectedGarmentId);
      const match = garments.find((g) => g.id === preselectedGarmentId);
      if (match) setItemSummary(match.title);
    }
  }, [preselectedGarmentId, garments]);

  const selectedNgo = ngos.find((n) => n.id === selectedNgoId) || null;

  const handleSubmitDonation = async () => {
    if (!selectedNgo) {
      setFeedback({ type: 'err', text: 'Please select an organization or NGO first.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      if (!user) await onDemoSignIn('USER');
      await apiRequest('/api/donations', {
        method: 'POST',
        body: JSON.stringify({
          garmentId: selectedGarmentId || '',
          itemSummary: itemSummary.trim(),
          ngoId: selectedNgo.id,
          clothingUnits: Math.max(1, Math.round(clothingUnits)),
          donationFormat,
          pickupDate: donationDate,
          pickupAddress: selectedNgo.address || `${selectedNgo.orgName}, ${selectedNgo.city}`,
          notes: notes.trim(),
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Free donation of ${clothingUnits} clothing ${clothingUnits === 1 ? 'unit' : 'units'} confirmed with ${selectedNgo.orgName} (${
          donationFormat === 'VISIT' ? 'Visit Organization' : 'Send by Post'
        }).`,
      });
      setItemSummary('');
      setNotes('');
      setClothingUnits(1);
      await loadNgos();
      await onGlobalRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not submit donation.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-12 animate-fade-up">
      <div className="pb-8 border-b border-[#E4DFD5]">
        <p className="text-xs font-semibold text-[#1F4A38] mb-2">100% Free Donation</p>
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1B1F1C] tracking-tight text-balance">
          Donate clothes directly to any organization or NGO.
        </h1>
        <p className="mt-2 text-sm text-[#5A625B] max-w-[60ch]">
          Every donation is completely free. Pick any available organization, enter how many clothing units you are giving, and choose to visit in person or send them by post.
        </p>
      </div>

      {feedback && (
        <div
          className={`mt-6 p-4 text-sm border inline-flex items-center gap-2 w-full ${
            feedback.type === 'ok'
              ? 'bg-[#EDF3EF] border-[#C6DDD0] text-[#1F4A38]'
              : 'bg-[#FBF3E8] border-[#E5C9A3] text-[#7A440A]'
          }`}
        >
          {feedback.type === 'ok' && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Choose any Organization / NGO */}
        <div className="lg:col-span-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#1B1F1C]">1. Select an organization / NGO</h2>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 bg-[#EAE5DC] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {ngos.map((ngo) => {
                const isSelected = ngo.id === selectedNgoId;
                return (
                  <button
                    key={ngo.id}
                    type="button"
                    onClick={() => setSelectedNgoId(ngo.id)}
                    className={`w-full text-left p-5 border rounded-md transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1F4A38] bg-[#EDF3EF]/60'
                        : 'border-[#E4DFD5] bg-white hover:border-[#1F4A38]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#1B1F1C]">{ngo.orgName}</p>
                        <p className="mt-1 text-xs text-[#5A625B] inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{ngo.address || ngo.city}</span>
                        </p>
                      </div>
                      {isSelected && (
                        <span className="text-xs font-semibold text-[#1F4A38] shrink-0">Selected</span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#5A625B] leading-relaxed">{ngo.description}</p>
                    {ngo.phone && (
                      <p className="mt-2 text-xs font-mono text-[#5A625B] tabular-nums">{ngo.phone}</p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Free Donation Form */}
        <div className="lg:col-span-6 bg-white border border-[#E4DFD5] p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-[#1B1F1C]">2. Donation details (Free)</h2>
            <p className="mt-1 text-xs text-[#5A625B]">
              {selectedNgo
                ? `Sending to ${selectedNgo.orgName}, ${selectedNgo.city}`
                : 'Select an organization on the left'}
            </p>
          </div>

          {/* Clothing units stepper */}
          <div>
            <label htmlFor="don-units" className="block text-xs font-medium text-[#5A625B] mb-2">
              Number of clothing units to donate
            </label>
            <div className="inline-flex items-center border border-[#E4DFD5] rounded-md bg-[#FAF8F4]">
              <button
                type="button"
                aria-label="Decrease clothing units"
                onClick={() => setClothingUnits((prev) => Math.max(1, prev - 1))}
                className="w-10 h-10 flex items-center justify-center text-[#1B1F1C] hover:bg-[#F2EFE9] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                id="don-units"
                type="number"
                min={1}
                max={500}
                value={clothingUnits}
                onChange={(e) => setClothingUnits(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 h-10 text-center font-mono text-sm font-semibold text-[#1B1F1C] bg-white border-x border-[#E4DFD5] tabular-nums focus:outline-none"
              />
              <button
                type="button"
                aria-label="Increase clothing units"
                onClick={() => setClothingUnits((prev) => Math.min(500, prev + 1))}
                className="w-10 h-10 flex items-center justify-center text-[#1B1F1C] hover:bg-[#F2EFE9] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Donation Format: Visit or Post */}
          <div>
            <p className="text-xs font-medium text-[#5A625B] mb-2">Donation format</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDonationFormat('VISIT')}
                className={`p-4 text-left border rounded-md transition-colors cursor-pointer ${
                  donationFormat === 'VISIT'
                    ? 'border-[#1F4A38] bg-[#EDF3EF]/60'
                    : 'border-[#E4DFD5] bg-[#FAF8F4] hover:border-[#1F4A38]/50'
                }`}
              >
                <Building2 className="w-4 h-4 text-[#1F4A38] mb-2" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#1B1F1C]">Visit Organization</p>
                <p className="mt-1 text-xs text-[#5A625B]">Drop off your clothes directly in person.</p>
              </button>

              <button
                type="button"
                onClick={() => setDonationFormat('POST')}
                className={`p-4 text-left border rounded-md transition-colors cursor-pointer ${
                  donationFormat === 'POST'
                    ? 'border-[#1F4A38] bg-[#EDF3EF]/60'
                    : 'border-[#E4DFD5] bg-[#FAF8F4] hover:border-[#1F4A38]/50'
                }`}
              >
                <Package className="w-4 h-4 text-[#1F4A38] mb-2" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#1B1F1C]">Send by Post</p>
                <p className="mt-1 text-xs text-[#5A625B]">Mail or courier the parcel to their address.</p>
              </button>
            </div>

            {selectedNgo && (
              <div className="mt-3 p-3.5 bg-[#FAF8F4] border border-[#E4DFD5] text-xs text-[#5A625B]">
                <span className="font-semibold text-[#1B1F1C]">
                  {donationFormat === 'VISIT' ? 'Visit address: ' : 'Postal address: '}
                </span>
                <span>{selectedNgo.address || `${selectedNgo.orgName}, ${selectedNgo.city}`}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="don-summary" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                Clothes description (optional)
              </label>
              <input
                id="don-summary"
                type="text"
                value={itemSummary}
                onChange={(e) => setItemSummary(e.target.value)}
                placeholder="e.g., 3 cotton shirts, 2 winter sweaters"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
              />
            </div>
            <div>
              <label htmlFor="don-date" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                {donationFormat === 'VISIT' ? 'Planned visit date' : 'Planned dispatch date'}
              </label>
              <input
                id="don-date"
                type="date"
                value={donationDate}
                onChange={(e) => setDonationDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
              />
            </div>
            <div>
              <label htmlFor="don-note" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                Note (optional)
              </label>
              <input
                id="don-note"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Washed & packed"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DFD5] rounded-md focus:outline-none focus:border-[#1F4A38]"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={submitting || !selectedNgo}
            onClick={handleSubmitDonation}
            className="w-full py-3.5 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] disabled:opacity-50 rounded-md cursor-pointer"
          >
            {submitting ? 'Confirming...' : `Confirm Free Donation (${clothingUnits} ${clothingUnits === 1 ? 'unit' : 'units'})`}
          </button>
        </div>
      </div>

      {/* Donations history table */}
      {donations.length > 0 && (
        <div className="mt-14 pt-10 border-t border-[#E4DFD5]">
          <h2 className="font-display text-2xl font-medium text-[#1B1F1C]">Submitted donations</h2>
          <div className="mt-5 bg-white border border-[#E4DFD5] overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="border-b border-[#E4DFD5] text-[#5A625B] font-medium">
                <tr>
                  <th className="px-5 py-3.5">Items</th>
                  <th className="px-5 py-3.5">Organization / NGO</th>
                  <th className="px-5 py-3.5">Units</th>
                  <th className="px-5 py-3.5">Format</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DFD5]">
                {donations.map((d) => (
                  <tr key={d.id}>
                    <td className="px-5 py-3.5 font-medium text-[#1B1F1C]">{d.garmentTitle}</td>
                    <td className="px-5 py-3.5 text-[#5A625B]">{d.ngoName}</td>
                    <td className="px-5 py-3.5 font-mono text-[#1B1F1C] tabular-nums">
                      {d.clothingUnits || 1}
                    </td>
                    <td className="px-5 py-3.5 text-[#5A625B]">
                      {d.donationFormat === 'POST' ? 'Send by Post' : 'Visit Organization'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[#5A625B] tabular-nums">{d.pickupDate}</td>
                    <td className="px-5 py-3.5 capitalize text-[#1F4A38] font-medium">
                      {d.status.toLowerCase().replace('_', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
