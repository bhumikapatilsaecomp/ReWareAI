import { Upload } from 'lucide-react';
import type { AppView, OverviewResponse } from '../lib/types';

interface HeroLandingProps {
  overview: OverviewResponse | null;
  onNavigate: (view: AppView) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_circular_wardrobe_1798262799979.jpg';

export function HeroLanding({ onNavigate }: HeroLandingProps) {
  return (
    <section className="border-b border-[#E4DFD5]">
      {/* Asymmetric sunlit editorial hero split */}
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#1F4A38] tracking-wide mb-4">
              Circular fashion marketplace
            </p>
            <h1 className="font-display text-[clamp(2.4rem,4.2vw,3.8rem)] leading-[1.08] font-medium text-[#1B1F1C] tracking-tight text-balance">
              Rewear it. Revalue it. Give every piece a second life.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#5A625B] max-w-[46ch]">
              Your closet holds untapped value—sell to buyers, accept shop offers, donate with purpose, or restyle into something new.
            </p>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] transition-colors duration-150 rounded-md whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4A38]"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Upload Garment</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="w-full aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[420px] overflow-hidden bg-[#F2EFE9] border border-[#E4DFD5]">
              <img
                src={HERO_IMAGE}
                alt="Curated linen blazer, emerald silk dress, denim jacket, and ivory cotton kurta hanging on a sunlit oak wardrobe rack"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
