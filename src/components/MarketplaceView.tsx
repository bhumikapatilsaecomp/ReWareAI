import { useState } from 'react';
import { Search } from 'lucide-react';
import { CATEGORIES, formatInr, PATHWAY_LABELS, type Garment, type GarmentPathway } from '../lib/types';
import { GarmentImage } from './GarmentImage';

interface MarketplaceViewProps {
  garments: Garment[];
  loading: boolean;
  onSelectGarment: (garment: Garment) => void;
  onOpenUpload: () => void;
}

const PATHWAY_FILTERS: Array<{ id: 'ALL' | GarmentPathway; label: string }> = [
  { id: 'ALL', label: 'All Pathways' },
  { id: 'SHOPKEEPER_AUCTION', label: 'Open for Shop Bids' },
  { id: 'SELL_P2P', label: 'Direct Resale' },
  { id: 'DONATE', label: 'Donation' },
  { id: 'RESTYLE', label: 'Restyle' },
];

export function MarketplaceView({ garments, loading, onSelectGarment, onOpenUpload }: MarketplaceViewProps) {
  const [pathwayFilter, setPathwayFilter] = useState<'ALL' | GarmentPathway>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [query, setQuery] = useState('');

  const filtered = garments.filter((item) => {
    if (pathwayFilter !== 'ALL' && item.chosenPathway !== pathwayFilter) return false;
    if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.fabric.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <section className="max-w-[1280px] mx-auto px-5 sm:px-8 py-14 sm:py-16">
      <div className="flex flex-col md:flex-row md:items-end justify-end gap-6 pb-8 border-b border-[#E4DFD5]">
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#5A625B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search silk, denim, city..."
            aria-label="Search garments"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E4DFD5] rounded-md text-[#1B1F1C] placeholder:text-[#8A918A] focus:outline-none focus:border-[#1F4A38]"
          />
        </div>
      </div>

      {/* Interactive segmented filter bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 py-6">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg w-fit">
          {PATHWAY_FILTERS.map((tab) => {
            const active = pathwayFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPathwayFilter(tab.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B] hover:text-[#1B1F1C]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="category-select" className="text-xs font-medium text-[#5A625B] whitespace-nowrap">
            Category
          </label>
          <select
            id="category-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-[#E4DFD5] rounded-md text-[#1B1F1C] focus:outline-none focus:border-[#1F4A38]"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-[4/3] bg-[#EAE5DC]" />
              <div className="mt-4 h-3 w-28 bg-[#EAE5DC]" />
              <div className="mt-2 h-5 w-48 bg-[#EAE5DC]" />
              <div className="mt-2 h-4 w-24 bg-[#EAE5DC]" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center border border-[#E4DFD5] bg-white">
          <p className="font-display text-xl text-[#1B1F1C]">No garments match this filter</p>
          <p className="mt-2 text-sm text-[#5A625B]">Try clearing your search or upload a new piece from your wardrobe.</p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-5 px-5 py-2.5 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] rounded-md cursor-pointer"
          >
            Upload a Garment
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-10">
          {filtered.map((item) => {
            const activeBids = item.offerCount || 0;
            const statusText =
              item.status !== 'AVAILABLE'
                ? item.status.replace('_', ' ').toLowerCase()
                : PATHWAY_LABELS[item.chosenPathway];

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectGarment(item)}
                className="group text-left flex flex-col h-full transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1F4A38]"
              >
                <div className="w-full border border-[#E4DFD5] bg-white">
                  <GarmentImage src={item.imageUrls[0]} alt={item.title} aspectClass="aspect-[4/3]" />
                </div>

                {/* Unboxed typographic metadata line (zero pill clutter) */}
                <div className="mt-3.5 flex items-center justify-between gap-3 text-xs text-[#5A625B]">
                  <span className="truncate">
                    {item.category} <span aria-hidden="true">·</span> {item.size} <span aria-hidden="true">·</span> {item.city}
                  </span>
                  <span className="whitespace-nowrap shrink-0 text-[#1F4A38] font-medium capitalize">
                    {statusText}
                  </span>
                </div>

                <h3 className="mt-1.5 font-sans text-[15px] font-semibold text-[#1B1F1C] group-hover:text-[#1F4A38] transition-colors">
                  {item.title}
                </h3>

                <div className="mt-auto pt-2 flex items-baseline justify-between gap-4 border-t border-[#E4DFD5]/70 mt-3">
                  <span className="font-mono text-sm font-medium text-[#1B1F1C] tabular-nums">
                    {formatInr(item.askingPrice)}
                  </span>
                  <span className="text-xs text-[#5A625B] tabular-nums whitespace-nowrap">
                    {activeBids > 0
                      ? `${activeBids} active ${activeBids === 1 ? 'bid' : 'bids'} · Top ${formatInr(item.highestOffer || 0)}`
                      : `Condition ${item.conditionScore}/10`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
