import { useState } from 'react';
import { Star } from 'lucide-react';

type ReviewRole = 'ALL' | 'USER' | 'BUYER' | 'NGO' | 'SHOPKEEPER';

interface CommunityReview {
  id: string;
  role: Exclude<ReviewRole, 'ALL'>;
  roleLabel: string;
  name: string;
  experience: string;
  city: string;
  rating: number;
  quote: string;
  highlight: string;
  featured?: boolean;
  imageUrl?: string;
  imageAlt?: string;
}

const REVIEWS: CommunityReview[] = [
  // ── USERS (5) ─────────────────────────────────────────────
  {
    id: 'user-1',
    role: 'USER',
    roleLabel: 'User',
    name: 'Ananya Deshmukh',
    experience: 'Member for 8 months · Sold 14 pieces & restyled 2 sarees',
    city: 'Pune',
    rating: 5,
    quote:
      'Uploading one photo gave me every option in seconds—I sold my linen blazer directly, got fair offers from local boutiques, and turned an heirloom silk saree into clear tailoring steps.',
    highlight: 'One-upload Opportunity Hub & Restyle',
    featured: true,
    imageUrl: '/src/assets/images/review_user_seller_1798267775404.jpg',
    imageAlt: 'Ananya Deshmukh smiling in a sunlit room holding a folded cream linen blazer',
  },
  {
    id: 'user-2',
    role: 'USER',
    roleLabel: 'User',
    name: 'Priya Sharma',
    experience: 'Member for 5 months · Decluttered 19 garments',
    city: 'Delhi',
    rating: 5,
    quote:
      'Before ReWear, old winter coats just sat in my cupboard. The condition appraisal gave me realistic INR pricing right away, and I cleared half my closet in one weekend.',
    highlight: 'Accurate pricing & fast decluttering',
  },
  {
    id: 'user-3',
    role: 'USER',
    roleLabel: 'User',
    name: 'Kavita Menon',
    experience: 'Member for 6 months · Donated 12 pieces & restyled 3 kurtas',
    city: 'Kochi',
    rating: 5,
    quote:
      'The pointwise restyling suggestions for my old cotton kurtas were so practical. My neighborhood tailor followed the exact steps and turned them into everyday camp-collar shirts.',
    highlight: 'Practical pointwise tailoring steps',
  },
  {
    id: 'user-4',
    role: 'USER',
    roleLabel: 'User',
    name: 'Sneha Joshi',
    experience: 'Member for 4 months · Accepted 6 shopkeeper bids',
    city: 'Ahmedabad',
    rating: 5,
    quote:
      'I avoided dozens of lowball messages simply by opening my occasion wear to Partner Shops. Two boutiques placed competitive offers within a day and handled pickup from home.',
    highlight: 'Stress-free shop bidding & pickup',
  },
  {
    id: 'user-5',
    role: 'USER',
    roleLabel: 'User',
    name: 'Ritika Verma',
    experience: 'Member for 7 months · Tracked 28,000 L water saved',
    city: 'Bengaluru',
    rating: 5,
    quote:
      'Seeing the water and CO2 impact of every piece I rehome keeps me motivated. Everything lives cleanly in my Account tab—from active offers to donation confirmations.',
    highlight: 'Clear impact tracking & organized closet',
  },

  // ── BUYERS (5) ────────────────────────────────────────────
  {
    id: 'buyer-1',
    role: 'BUYER',
    roleLabel: 'Buyer',
    name: 'Rohan Kulkarni',
    experience: 'Buyer for 9 months · 11 pre-loved purchases',
    city: 'Bengaluru',
    rating: 5,
    quote:
      'The fabric details, condition scores, and honest pricing made buying secondhand effortless. My vintage denim jacket arrived exactly as described, and I love seeing the water saved.',
    highlight: 'Verified condition & transparent pricing',
    featured: true,
    imageUrl: '/src/assets/images/review_buyer_fashion_1798267773368.jpg',
    imageAlt: 'Rohan Kulkarni smiling outdoors wearing a vintage indigo denim jacket',
  },
  {
    id: 'buyer-2',
    role: 'BUYER',
    roleLabel: 'Buyer',
    name: 'Arjun Mehta',
    experience: 'Buyer for 6 months · 7 outerwear & workwear finds',
    city: 'Mumbai',
    rating: 5,
    quote:
      'Filtering by city, fabric, and condition helped me find tailored linen blazers at nearly a third of retail cost. Every garment felt thoughtfully vetted before listing.',
    highlight: 'Smart filters & great value',
  },
  {
    id: 'buyer-3',
    role: 'BUYER',
    roleLabel: 'Buyer',
    name: 'Nisha Patel',
    experience: 'Buyer for 5 months · 9 festive & saree purchases',
    city: 'Surat',
    rating: 5,
    quote:
      'I found a gorgeous handloom silk piece for a family wedding without buying fast fashion. The clear garment notes told me exact measurements and fabric weave beforehand.',
    highlight: 'Heirloom ethnic finds with clear details',
  },
  {
    id: 'buyer-4',
    role: 'BUYER',
    roleLabel: 'Buyer',
    name: 'Karan Malhotra',
    experience: 'Buyer for 4 months · 5 knitwear & denim orders',
    city: 'Chandigarh',
    rating: 5,
    quote:
      'Unlike chaotic resale feeds, ReWear feels calm and trustworthy. Searching by fabric weight and size took under a minute, and checkout was completely straightforward.',
    highlight: 'Clean, trustworthy buying experience',
  },
  {
    id: 'buyer-5',
    role: 'BUYER',
    roleLabel: 'Buyer',
    name: 'Divya Iyer',
    experience: 'Buyer for 10 months · 16 everyday wardrobe upgrades',
    city: 'Chennai',
    rating: 5,
    quote:
      'I replaced almost all my new shopping with ReWear pieces this year. Knowing my purchases extend garment life and support local sellers makes every order feel worthwhile.',
    highlight: 'Sustainable quality for everyday wear',
  },

  // ── ORGANIZATIONS / NGOs (5) ──────────────────────────────
  {
    id: 'ngo-1',
    role: 'NGO',
    roleLabel: 'Organization / NGO',
    name: 'Meera Nair',
    experience: 'Director, Aashray Community Wardrobe · 320+ garments received',
    city: 'Mumbai',
    rating: 5,
    quote:
      'Having 100% free donations with unit counts and a simple choice between visiting our center or sending by post has cut coordination time in half and brought clean, needed clothing directly to families.',
    highlight: 'Free NGO donations by visit or post',
    featured: true,
    imageUrl: '/src/assets/images/review_ngo_director_1798267774342.jpg',
    imageAlt: 'Meera Nair smiling inside a bright community donation center beside neatly folded sweaters',
  },
  {
    id: 'ngo-2',
    role: 'NGO',
    roleLabel: 'Organization / NGO',
    name: 'Rajeshwari Rao',
    experience: 'Coordinator, Umeed Textile Drive · 190+ winter units received',
    city: 'Hyderabad',
    rating: 5,
    quote:
      'Donors see our exact address, phone number, and active needs upfront. We no longer waste hours sorting unsuitable scraps—almost every parcel matches our seasonal drive.',
    highlight: 'Direct address & seasonal coordination',
  },
  {
    id: 'ngo-3',
    role: 'NGO',
    roleLabel: 'Organization / NGO',
    name: 'Sanjay Bhosale',
    experience: 'Trustee, Seva Vastra Foundation · 240+ family kits distributed',
    city: 'Nagpur',
    rating: 5,
    quote:
      'The postal drop-off option let supporters from neighboring cities send neatly counted bundles of clothing at zero platform fee. It has doubled our monthly reach.',
    highlight: 'Postal donations expand regional reach',
  },
  {
    id: 'ngo-4',
    role: 'NGO',
    roleLabel: 'Organization / NGO',
    name: 'Farhana Siddiqui',
    experience: 'Program Lead, Neev Shelter Care · 150+ children’s sets received',
    city: 'Lucknow',
    rating: 5,
    quote:
      'Knowing exactly how many units are coming before a donor visits helps our small volunteer team stay organized. It is the smoothest donation workflow we have used.',
    highlight: 'Advance unit counts for volunteers',
  },
  {
    id: 'ngo-5',
    role: 'NGO',
    roleLabel: 'Organization / NGO',
    name: 'Dr. Harish Gokhale',
    experience: 'Secretary, Sahyog Trust · 280+ garments circulated',
    city: 'Pune',
    rating: 5,
    quote:
      'Because the entire donation flow is 100% free with transparent confirmation logs, both first-time donors and recurring community partners trust the process immediately.',
    highlight: 'Zero-fee, transparent donation records',
  },

  // ── PARTNER SHOPKEEPERS (5) ───────────────────────────────
  {
    id: 'shop-1',
    role: 'SHOPKEEPER',
    roleLabel: 'Partner Shopkeeper',
    name: 'Vikram Rathore',
    experience: 'Founder, Loom & Revival Vintage · 48 pieces sourced',
    city: 'Jaipur',
    rating: 5,
    quote:
      'Instead of endless messages, sellers list appraised pieces open for bidding. We make transparent cash or store-credit offers, pick up locally, and curate higher-quality racks every week.',
    highlight: 'Competitive partner shop bidding',
    featured: true,
    imageUrl: '/src/assets/images/review_shopkeeper_owner_1798267776031.jpg',
    imageAlt: 'Vikram Rathore smiling beside a wooden rack of vintage silk sarees and tailored jackets',
  },
  {
    id: 'shop-2',
    role: 'SHOPKEEPER',
    roleLabel: 'Partner Shopkeeper',
    name: 'Neha Kapoor',
    experience: 'Owner, Archive & Thread Boutique · 36 curated buys',
    city: 'Delhi',
    rating: 5,
    quote:
      'The AI condition breakdown saves our sourcing team hours every week. We can place fair offers with confidence and keep our boutique stocked with authentic natural fabrics.',
    highlight: 'Faster sourcing with condition notes',
  },
  {
    id: 'shop-3',
    role: 'SHOPKEEPER',
    roleLabel: 'Partner Shopkeeper',
    name: 'Imran Qureshi',
    experience: 'Co-founder, Cotton & Loom Thrift · 54 garments acquired',
    city: 'Mumbai',
    rating: 5,
    quote:
      'Offering store credit alongside cash bids lets us build repeat relationships with local sellers. Many of them return to shop our curated racks the same month.',
    highlight: 'Cash & store-credit bidding flexibility',
  },
  {
    id: 'shop-4',
    role: 'SHOPKEEPER',
    roleLabel: 'Partner Shopkeeper',
    name: 'Shruti Banerjee',
    experience: 'Curator, Heritage Drape Collective · 29 silk sarees sourced',
    city: 'Kolkata',
    rating: 5,
    quote:
      'Finding well-kept regional weaves used to depend purely on word of mouth. ReWear brings verified heritage pieces straight to our bidding dashboard with clear photos.',
    highlight: 'Direct access to heritage weaves',
  },
  {
    id: 'shop-5',
    role: 'SHOPKEEPER',
    roleLabel: 'Partner Shopkeeper',
    name: 'Devansh Chatterjee',
    experience: 'Manager, Second Story Menswear · 41 jackets & blazers bought',
    city: 'Bengaluru',
    rating: 5,
    quote:
      'Everything from reviewing the garment photo to scheduling pickup runs cleanly from our shopkeeper account. Our monthly inventory turnover improved noticeably.',
    highlight: 'Streamlined bidding & local pickup',
  },
];

const ROLE_FILTERS: Array<{ id: ReviewRole; label: string }> = [
  { id: 'ALL', label: 'All Voices' },
  { id: 'USER', label: 'Users' },
  { id: 'BUYER', label: 'Buyers' },
  { id: 'NGO', label: 'Organizations / NGOs' },
  { id: 'SHOPKEEPER', label: 'Shopkeepers' },
];

function getInitials(name: string): string {
  const parts = name.replace(/^Dr\.\s*/i, '').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function CommunityReviewsSection() {
  const [filter, setFilter] = useState<ReviewRole>('ALL');
  const [showAllOnOverview, setShowAllOnOverview] = useState(false);

  const countFor = (role: ReviewRole) =>
    role === 'ALL' ? REVIEWS.length : REVIEWS.filter((r) => r.role === role).length;

  const visibleReviews =
    filter === 'ALL'
      ? showAllOnOverview
        ? REVIEWS
        : REVIEWS.filter((r) => r.featured)
      : REVIEWS.filter((r) => r.role === filter);

  return (
    <section className="border-b border-[#E4DFD5] bg-white">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 py-14 sm:py-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E4DFD5]">
          <div>
            <p className="text-xs font-medium text-[#1F4A38] tracking-wide mb-2">
              Community reviews
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-medium text-[#1B1F1C] tracking-tight text-balance">
              Trusted by users, buyers, shops, and NGOs.
            </h2>
            <p className="mt-2.5 text-sm text-[#5A625B] max-w-[58ch]">
              5 verified experiences in every section—from everyday sellers and buyers to partner shops and community organizations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F2EFE9] rounded-lg w-fit shrink-0">
            {ROLE_FILTERS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFilter(tab.id);
                    if (tab.id !== 'ALL') setShowAllOnOverview(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    active ? 'bg-white text-[#1B1F1C] shadow-xs' : 'text-[#5A625B] hover:text-[#1B1F1C]'
                  }`}
                >
                  {tab.label} ({countFor(tab.id)})
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`mt-10 grid grid-cols-1 gap-6 ${
            filter === 'ALL' && !showAllOnOverview
              ? 'md:grid-cols-2 lg:grid-cols-4'
              : 'md:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {visibleReviews.map((review) => (
            <article
              key={review.id}
              className="flex flex-col h-full bg-[#FAF8F4] border border-[#E4DFD5]"
            >
              {review.imageUrl && (
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#EAE5DC] border-b border-[#E4DFD5]">
                  <img
                    src={review.imageUrl}
                    alt={review.imageAlt || review.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              )}

              <div className="p-5 flex flex-col flex-1">
                <div className="flex items-center justify-between gap-2 text-xs text-[#5A625B]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {!review.imageUrl && (
                      <span
                        aria-hidden="true"
                        className="w-8 h-8 shrink-0 inline-flex items-center justify-center bg-[#EDF3EF] text-[#1F4A38] border border-[#C6DDD0] font-display text-xs font-medium"
                      >
                        {getInitials(review.name)}
                      </span>
                    )}
                    <span className="font-semibold text-[#1F4A38] truncate">{review.roleLabel}</span>
                  </div>
                  <span className="whitespace-nowrap shrink-0">{review.city}</span>
                </div>

                <div className="mt-3 flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                  {Array.from({ length: review.rating }).map((_, idx) => (
                    <Star
                      key={idx}
                      className="w-3.5 h-3.5 fill-[#1F4A38] text-[#1F4A38]"
                      aria-hidden="true"
                    />
                  ))}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#1B1F1C] flex-1">
                  “{review.quote}”
                </p>

                <p className="mt-3 text-[11px] font-medium text-[#1F4A38]">
                  {review.highlight}
                </p>

                <div className="mt-4 pt-3.5 border-t border-[#E4DFD5]">
                  <p className="text-sm font-semibold text-[#1B1F1C]">{review.name}</p>
                  <p className="text-xs text-[#5A625B] mt-0.5 leading-snug">{review.experience}</p>
                </div>
              </div>
            </article>
          ))}
        </div>

        {filter === 'ALL' && (
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllOnOverview((prev) => !prev)}
              className="px-5 py-2.5 text-xs font-semibold text-[#1F4A38] bg-[#FAF8F4] hover:bg-[#EDF3EF] border border-[#1F4A38] rounded-md transition-colors cursor-pointer"
            >
              {showAllOnOverview ? 'Show featured 4 reviews' : `View all ${REVIEWS.length} reviews`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
