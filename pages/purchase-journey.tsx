import { useState, useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Navbar } from '@/components/Layout/Navbar';
import { Footer } from '@/components/Layout/Footer';
import { ChatPanel } from '@/components/Chat/ChatPanel';
import { SurveySummary, SurveySummaryData, sortIssues, totalCostRange, urgencyStyles } from '@/components/Survey/SurveySummary';
import { StepDots } from '@/components/Layout/StepDots';
import { Message } from '@/types';
import { Calendar } from '@/components/Calendar/Calendar';

// Define journey steps
const journeySteps = [
  {
    id: 'goals',
    title: 'Goal Setting',
    description: 'Define your property requirements and budget'
  },
  {
    id: 'research',
    title: 'Area Research',
    description: "Explore the area and find the best property for you"
  },
  {
    id: 'viewings',
    title: 'Property Viewings',
    description: "Decided the best area for you? Let's start some viewings!"
  },
  {
    id: 'offer',
    title: 'Making an Offer',
    description: 'Found your dream property? We will help you make an offer'
  },
  {
    id: 'mortgage',
    title: 'Mortgage Process',
    description: 'We need to secure a mortgage to buy the property!'
  },
  {
    id: 'survey',
    title: 'House Survey',
    description: 'Buckle up! We want to make sure the property is in good condition'
  },
  {
    id: 'legal',
    title: 'Legal Process',
    description: 'Conveyancing and legal paperwork is a must!'
  },
  {
    id: 'exchange',
    title: 'Exchange & Completion',
    description: "We are almost there. Let's finalize it" 
  },
  {
    id: 'moving',
    title: 'Moving In',
    description: 'Hooray! Congratulations on your new home'
  }
];

type ViewingAppointment = {
  id: string;
  address: string;
  listingUrl?: string;
  date?: string;
  time?: string;
};

// Viewing time slots every 30 minutes from 08:00 to 20:00
const viewingTimeSlots = Array.from({ length: 25 }, (_, i) => {
  const totalMinutes = 8 * 60 + i * 30;
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
});

type AveragePriceResult = {
  postcode: string;
  count: number;
  total_listings: number;
  average_price: number | null;
  min_price: number | null;
  max_price: number | null;
};

type PriceSummary = {
  count: number;
  average_price: number | null;
  min_price: number | null;
  max_price: number | null;
};

type MarketListing = {
  id: string;
  price: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  property_type: string | null;
};

type MarketSummaryResult = {
  postcode: string;
  search_radius: number;
  total_on_market: number;
  all_listings: PriceSummary;
  matching_listings: PriceSummary;
  listing: MarketListing | null;
};

// Pull a UK postcode (e.g. "BR1 5NL") out of a free-text address
const extractPostcode = (address: string) => {
  const match = address.toUpperCase().match(/\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/);
  return match ? `${match[1]} ${match[2]}` : '';
};

// Pull the listing number out of a Rightmove link like https://www.rightmove.co.uk/properties/93565701
const extractRightmoveId = (url?: string) => {
  const match = url?.match(/rightmove\.co\.uk\/properties\/(\d+)/i);
  return match ? match[1] : '';
};

const formatGBP = (value: number) =>
  value.toLocaleString('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

// Parse a free-text budget like "450,000", "£450k" or "1.2m" into pounds
const parseBudget = (budget: string): number | null => {
  const match = budget.toLowerCase().replace(/[£,\s]/g, '').match(/^(\d+(?:\.\d+)?)([km]?)$/);
  if (!match) return null;
  const multiplier = match[2] === 'm' ? 1_000_000 : match[2] === 'k' ? 1_000 : 1;
  return Math.round(parseFloat(match[1]) * multiplier);
};

// Questions about the chosen property that move its value (adjustment) or the seller's
// willingness to negotiate (extraDiscount). Figures are rough rules of thumb, not a valuation.
type OfferFactorOption = { id: string; label: string; adjustment?: number; extraDiscount?: number };
type OfferFactor = { id: string; question: string; options: OfferFactorOption[] };

const offerFactors: OfferFactor[] = [
  {
    id: 'condition',
    question: 'Is it ready to move in, or does it need work?',
    options: [
      { id: 'ready', label: 'Ready to move in', adjustment: 0 },
      { id: 'cosmetic', label: 'Needs cosmetic updating (decor, kitchen, bathroom)', adjustment: -0.05 },
      { id: 'major', label: 'Needs major renovation (structural, roof, rewiring)', adjustment: -0.15 }
    ]
  },
  {
    id: 'transport',
    question: 'How far is it from a train, tube or tram station?',
    options: [
      { id: 'near', label: "Under 10 minutes' walk", adjustment: 0.03 },
      { id: 'medium', label: "10–20 minutes' walk", adjustment: 0 },
      { id: 'far', label: 'Over 20 minutes, or needs a bus or car', adjustment: -0.03 }
    ]
  },
  {
    id: 'schools',
    question: 'Is it in the catchment area of a good school?',
    options: [
      { id: 'good', label: 'Yes, an Ofsted Good or Outstanding school', adjustment: 0.05 },
      { id: 'no', label: 'No, or not sure', adjustment: 0 }
    ]
  },
  {
    id: 'tenure',
    question: 'Is it freehold or leasehold?',
    options: [
      { id: 'freehold', label: 'Freehold or share of freehold', adjustment: 0 },
      { id: 'long-lease', label: 'Leasehold, 80+ years left', adjustment: -0.03 },
      { id: 'short-lease', label: 'Leasehold, under 80 years left', adjustment: -0.1 }
    ]
  },
  {
    id: 'timeOnMarket',
    question: 'How long has it been on the market?',
    options: [
      { id: 'new', label: 'Under 1 month', extraDiscount: 0 },
      { id: 'months', label: '1–3 months', extraDiscount: 0.02 },
      { id: 'stale', label: 'Over 3 months', extraDiscount: 0.05 }
    ]
  }
];

type OfferAnswers = Record<string, string>;

const roundToThousand = (value: number) => Math.round(value / 1000) * 1000;

const formatPercent = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.round(Math.abs(value) * 100)}%`;

type OfferEstimate = {
  askingPrice: number | null;
  similarAverage: number | null;
  usedAllListings: boolean;
  baseline: number;
  valueAdjustment: number;
  estimatedValue: number;
  openingDiscount: number;
  openingOffer: number;
  walkAway: number;
  cappedBy: 'budget' | 'asking' | null;
  breakdown: { label: string; effect: string }[];
};

// Estimate what the chosen property is worth and where to open. The starting point is halfway
// between its asking price and the average asking price of similar homes nearby; the buyer's
// answers then adjust it, and local supply sets how far below to open.
const calculateOffer = (
  market: MarketSummaryResult,
  answers: OfferAnswers,
  budget: number | null,
  askingPrice: number | null
): OfferEstimate | null => {
  const usedAllListings = market.matching_listings.average_price === null;
  const similarAverage = usedAllListings ? market.all_listings.average_price : market.matching_listings.average_price;
  if (askingPrice === null && similarAverage === null) return null;

  const baseline = askingPrice !== null && similarAverage !== null
    ? (askingPrice + similarAverage) / 2
    : (askingPrice ?? similarAverage) as number;

  const breakdown: { label: string; effect: string }[] = [];
  let valueAdjustment = 0;
  let openingDiscount = market.total_on_market >= 30 ? 0.05 : market.total_on_market >= 10 ? 0.03 : 0.01;
  breakdown.push({
    label: `${market.total_on_market} homes for sale nearby`,
    effect: `open ${Math.round(openingDiscount * 100)}% below value`
  });

  for (const factor of offerFactors) {
    const option = factor.options.find((o) => o.id === answers[factor.id]);
    if (!option) continue;
    if (option.adjustment) {
      valueAdjustment += option.adjustment;
      breakdown.push({ label: option.label, effect: `${formatPercent(option.adjustment)} value` });
    }
    if (option.extraDiscount) {
      openingDiscount += option.extraDiscount;
      breakdown.push({ label: `On the market ${option.label.toLowerCase()}`, effect: `open a further ${Math.round(option.extraDiscount * 100)}% lower` });
    }
  }

  const estimatedValue = roundToThousand(baseline * (1 + valueAdjustment));

  // Never plan to pay more than the asking price or the buyer's budget
  let walkAway = estimatedValue;
  let cappedBy: OfferEstimate['cappedBy'] = null;
  if (askingPrice !== null && askingPrice < walkAway) {
    walkAway = askingPrice;
    cappedBy = 'asking';
  }
  if (budget !== null && budget < walkAway) {
    walkAway = budget;
    cappedBy = 'budget';
  }

  // Open below the walk-away price to leave room for counter-offers
  const openingOffer = roundToThousand(walkAway * (1 - openingDiscount));

  return {
    askingPrice, similarAverage, usedAllListings, baseline, valueAdjustment, estimatedValue,
    openingDiscount, openingOffer, walkAway, cappedBy, breakdown
  };
};

// Rule-based offer advice from local supply, the offer estimate and the buyer's answers
const buildOfferStrategy = (totalOnMarket: number, estimate: OfferEstimate, answers: OfferAnswers, budget: number | null): string[] => {
  const tips: string[] = [];

  if (totalOnMarket >= 30) {
    tips.push(`With ${totalOnMarket} homes for sale nearby, buyers have plenty of choice, which puts you in a good position to negotiate.`);
  } else if (totalOnMarket >= 10) {
    tips.push(`With ${totalOnMarket} homes for sale nearby, supply is moderate, so there is some room to negotiate.`);
  } else {
    tips.push(`Only ${totalOnMarket} homes are for sale nearby, so sellers have the upper hand — expect to offer close to the asking price and be ready to move quickly.`);
  }

  const startingPoint = estimate.askingPrice !== null && estimate.similarAverage !== null
    ? `Starting halfway between the asking price of ${formatGBP(estimate.askingPrice)} and similar homes averaging ${formatGBP(estimate.similarAverage)}`
    : estimate.askingPrice !== null
      ? `Starting from the asking price of ${formatGBP(estimate.askingPrice)}`
      : `Starting from similar homes averaging ${formatGBP(estimate.similarAverage as number)}`;
  tips.push(`${startingPoint} and adjusting for your answers, this home is worth around ${formatGBP(estimate.estimatedValue)}, so open at ${formatGBP(estimate.openingOffer)} and don't go above ${formatGBP(estimate.walkAway)}.`);

  if (estimate.askingPrice !== null && estimate.similarAverage !== null && estimate.askingPrice > estimate.similarAverage * 1.05) {
    const premium = Math.round((estimate.askingPrice / estimate.similarAverage - 1) * 100);
    tips.push(`The asking price is ${premium}% above similar homes nearby, which gives you firm grounds to negotiate.`);
  } else if (estimate.askingPrice !== null && estimate.similarAverage !== null && estimate.askingPrice < estimate.similarAverage * 0.95) {
    const discount = Math.round((1 - estimate.askingPrice / estimate.similarAverage) * 100);
    tips.push(`The asking price is ${discount}% below similar homes nearby, so it's keenly priced and may attract competition — don't open too low.`);
  }

  if (estimate.cappedBy === 'budget' && budget !== null) {
    tips.push(`Your budget of ${formatGBP(budget)} is below that estimate, so stick to your limit, even if that means walking away.`);
  }

  if (answers.condition === 'major') {
    tips.push('Get builder quotes before you offer, and share them with the agent to justify the lower figure.');
  } else if (answers.tenure === 'short-lease') {
    tips.push('A lease under 80 years is costly to extend, so ask for a quote and either reduce your offer by that amount or ask the seller to start the extension.');
  } else if (answers.timeOnMarket === 'stale') {
    tips.push("It's been on the market a while, so ask the agent whether it has had other offers and whether the seller is under pressure to move.");
  } else {
    tips.push('Leave room for one or two counter-offers, and back your offer with a mortgage in principle to show the seller you can proceed.');
  }

  return tips;
};

// Points from Offer Sniper worth raising in an offer letter: only those that support the offer,
// never ones that argue for a higher price (e.g. a good school catchment)
const buildOfferLetterNotes = (market: MarketSummaryResult, estimate: OfferEstimate, answers: OfferAnswers): string[] => {
  const notes: string[] = [];

  if (answers.condition === 'cosmetic') {
    notes.push('The property needs cosmetic updating (decor, kitchen, bathroom), which we have factored into our offer.');
  } else if (answers.condition === 'major') {
    notes.push('The property needs major renovation work, which we have factored into our offer.');
  }
  if (answers.tenure === 'short-lease') {
    notes.push('The lease has under 80 years remaining and will need extending, which we have taken into account.');
  }
  if (answers.transport === 'far') {
    notes.push('The property is over 20 minutes from the nearest station, which we have taken into account.');
  }
  if (answers.timeOnMarket === 'stale') {
    notes.push('We note the property has been on the market for over 3 months, and we are ready to proceed quickly.');
  }

  // Comparables only help when the offer sits within their range; quoting them for a much
  // lower offer just highlights the gap
  const similar = market.matching_listings;
  if (
    similar.average_price !== null &&
    similar.min_price !== null &&
    estimate.openingOffer >= similar.min_price &&
    estimate.openingOffer <= similar.average_price
  ) {
    notes.push(`Similar homes nearby are listed from ${formatGBP(similar.min_price)}, with an average asking price of ${formatGBP(similar.average_price)}.`);
  }

  return notes;
};

const SURVEY_CHAT_WELCOME = "Hi! I've read your survey report. Ask me anything about it — what a finding means, how serious it is, or what to do next.";

type SurveySubStep = 'prepare' | 'analysis' | 'negotiate';

const surveySubSteps: { id: SurveySubStep; label: string }[] = [
  { id: 'prepare', label: 'Prepare' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'negotiate', label: 'Negotiate' }
];

type NegotiationRequest = 'reduction' | 'repairs';

const negotiationRequests: { id: NegotiationRequest; title: string; description: string }[] = [
  { id: 'reduction', title: 'Reduce the price', description: 'Ask for money off to cover the repairs yourself' },
  { id: 'repairs', title: 'Seller fixes first', description: 'Ask the seller to carry out the repairs before exchange' }
];

const negotiationModes: { id: 'warm' | 'professional'; title: string; description: string }[] = [
  { id: 'warm', title: 'Warm & collaborative', description: 'Stress you still want the home and want a fair solution' },
  { id: 'professional', title: 'Firm & factual', description: 'Set out the findings and your request plainly' }
];

const negotiationTips = [
  {
    title: 'Get 2–3 contractor quotes for the critical problems first',
    detail: "Ask roofers, structural engineers or damp specialists to inspect the urgent issues and quote. Real quotes carry far more weight than the survey's rough estimates."
  },
  {
    title: 'Attach the actual quotes to your email',
    detail: 'Send the quotes alongside the relevant pages of the survey report, so the agent and seller can see exactly where your figure comes from.'
  },
  {
    title: 'Focus on serious and unexpected defects',
    detail: "Sellers push back on wear you could have seen at the viewing or that's normal for the home's age. Stick to urgent, structural or costly items."
  },
  {
    title: 'Act quickly and keep it friendly',
    detail: 'Raise it as soon as you have the quotes, before exchange. A calm, evidence-based request is far more likely to be accepted than an ultimatum.'
  },
  {
    title: 'Think twice before letting the seller do the repairs',
    detail: "You can't control the quality of their work. A price reduction lets you choose your own contractor — if the seller does fix things, ask for receipts and guarantees."
  }
];

const surveyChatSuggestions = [
  'What are the most urgent repairs?',
  'Is there any damp or structural movement?',
  'What should I ask the seller about?',
  'Which issues could affect my mortgage?'
];

const mortgageTips = [
  {
    title: 'Get a mortgage in principle early',
    detail: 'It shows how much lenders may offer and tells agents and sellers you are a serious buyer. Most only need a soft credit check.'
  },
  {
    title: 'Tidy up your credit file',
    detail: 'Check your reports with Experian, Equifax and TransUnion, fix any errors, register on the electoral roll, and avoid new credit applications before you apply.'
  },
  {
    title: 'A bigger deposit unlocks better rates',
    detail: 'Rates improve at loan-to-value bands such as 90%, 85%, 75% and 60%, so even a small extra deposit that moves you down a band can save thousands.'
  },
  {
    title: 'Compare the total cost, not just the rate',
    detail: 'Add up arrangement fees, early repayment charges and cashback, and weigh a fixed rate against a tracker for how long you plan to stay.'
  },
  {
    title: 'Budget for the costs around the mortgage',
    detail: 'Leave room for stamp duty, solicitor and survey fees, and any broker fee. Lenders typically cap borrowing at around 4–4.5× your income.'
  }
];

const mortgageBrokers = [
  { name: 'L&C Mortgages', url: 'https://www.landc.co.uk/', description: 'Large fee-free broker' },
  { name: 'Habito', url: 'https://www.habito.com/', description: 'Online broker' },
  { name: 'Mojo Mortgages', url: 'https://mojomortgages.com/', description: 'Online broker' },
  { name: 'John Charcol', url: 'https://www.charcol.co.uk/', description: 'Whole-of-market broker' }
];

const surveyLevels = [
  {
    name: 'Level 1',
    title: 'Condition Report',
    bestFor: 'New-builds and modern homes in good condition',
    covers: 'A traffic-light rating of the condition of each part of the home, with no advice on repairs.',
    typicalCost: '£300–£500'
  },
  {
    name: 'Level 2',
    title: 'HomeBuyer Survey',
    bestFor: 'Conventional homes built in the last 80–100 years',
    covers: 'Everything in Level 1, plus visible defects such as damp, and advice on repairs and maintenance.',
    typicalCost: '£400–£900'
  },
  {
    name: 'Level 3',
    title: 'Building Survey',
    bestFor: 'Older, listed, unusual or altered homes, or ones you plan to renovate',
    covers: 'A detailed inspection of the structure and fabric, with likely causes, repair options and timescales.',
    typicalCost: '£600–£1,500+'
  }
];

const surveyTips = [
  {
    title: "Don't rely on the mortgage valuation",
    detail: "The lender's valuation only checks the home is worth what they are lending. It is not a survey and won't flag defects."
  },
  {
    title: 'Book as soon as your offer is accepted',
    detail: 'Good surveyors get booked up, and the results can change your offer, so arrange it early rather than waiting for the mortgage to complete.'
  },
  {
    title: 'Choose a RICS-regulated surveyor',
    detail: "RICS members follow professional standards and carry insurance, giving you a route to complain if something is missed."
  },
  {
    title: 'Tell the surveyor your plans and worries',
    detail: 'Mention extensions, loft conversions or anything you noticed at the viewing, such as cracks or damp, so they look closely at it.'
  },
  {
    title: 'Use the findings to renegotiate',
    detail: 'Get quotes for any serious repairs the survey finds, then ask the seller to reduce the price or fix them before exchange.'
  }
];

const surveyorDirectories = [
  { name: 'RICS Find a Surveyor', url: 'https://www.ricsfirms.com/', description: 'Official RICS directory of regulated firms' },
  { name: 'RPSA', url: 'https://www.rpsa.org.uk/', description: 'Residential Property Surveyors Association' },
  { name: 'reallymoving', url: 'https://www.reallymoving.com/surveyors', description: 'Compare quotes from local surveyors' }
];

type OfferLetterMode = 'warm' | 'professional';

const offerLetterModes: { id: OfferLetterMode; title: string; description: string }[] = [
  { id: 'warm', title: 'Warm & personal', description: 'A friendly letter with a personal touch about why you love the home' },
  { id: 'professional', title: 'Keep it professional', description: 'A concise, businesslike letter focused on your offer' }
];

type HouseType = 'detached' | 'semi-detached' | 'terraced' | 'flat' | 'bungalow';

const houseTypeOptions: { id: HouseType; label: string; icon: string }[] = [
  { id: 'detached', label: 'Detached', icon: '🏡' },
  { id: 'semi-detached', label: 'Semi-detached', icon: '🏠' },
  { id: 'terraced', label: 'Terraced', icon: '🏘️' },
  { id: 'flat', label: 'Flat', icon: '🏢' },
  { id: 'bungalow', label: 'Bungalow', icon: '🛖' }
];

const houseTypeLabel = (houseType: HouseType | '') =>
  houseTypeOptions.find((option) => option.id === houseType)?.label ?? '';

type PropertyGoal = {
  budget: string;
  bedrooms: string;
  bathrooms: string;
  houseType: HouseType | '';
};

export default function PurchaseJourney() {
  const router = useRouter();
  const [activeStep, setActiveStep] = useState('goals');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [surveySummary, setSurveySummary] = useState<SurveySummaryData | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [surveySubStep, setSurveySubStep] = useState<SurveySubStep>('prepare');

  // Negotiation letter; null address/price means "use the value from earlier steps"
  const [negSelected, setNegSelected] = useState<number[]>([]);
  const [negRequest, setNegRequest] = useState<NegotiationRequest>('reduction');
  const [negAddress, setNegAddress] = useState<string | null>(null);
  const [negAgreedPrice, setNegAgreedPrice] = useState<string | null>(null);
  const [negReduction, setNegReduction] = useState('');
  const [negMode, setNegMode] = useState<'warm' | 'professional'>('professional');
  const [negLetter, setNegLetter] = useState('');
  const [negLoading, setNegLoading] = useState(false);
  const [negError, setNegError] = useState<string | null>(null);
  const [negCopied, setNegCopied] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [propertyGoal, setPropertyGoal] = useState<PropertyGoal>({
    budget: '',
    bedrooms: '',
    bathrooms: '',
    houseType: ''
  });
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalSaved, setGoalSaved] = useState(false);

  const [viewingAppointments, setViewingAppointments] = useState<ViewingAppointment[]>([]);
  const [appointmentAddress, setAppointmentAddress] = useState('');
  const [appointmentListingUrl, setAppointmentListingUrl] = useState('');
  const [appointmentDate, setAppointmentDate] = useState<Date | null>(null);
  const [appointmentTime, setAppointmentTime] = useState('');
  const [appointmentError, setAppointmentError] = useState<string | null>(null);

  const [offerPropertyId, setOfferPropertyId] = useState<string | null>(null);
  const offerProperty = viewingAppointments.find((appt) => appt.id === offerPropertyId) ?? null;

  const [sniperPostcode, setSniperPostcode] = useState('');
  const [sniperResult, setSniperResult] = useState<MarketSummaryResult | null>(null);
  const [sniperLoading, setSniperLoading] = useState(false);
  const [sniperError, setSniperError] = useState<string | null>(null);
  const [offerAnswers, setOfferAnswers] = useState<OfferAnswers>({});
  const [askingPrice, setAskingPrice] = useState('');

  const [offerPrice, setOfferPrice] = useState('');
  const [letterMode, setLetterMode] = useState<OfferLetterMode>('warm');
  const [buyerName, setBuyerName] = useState('');
  const [personalNote, setPersonalNote] = useState('');
  const [insertedSniperNotes, setInsertedSniperNotes] = useState<string[]>([]);
  const [offerLetter, setOfferLetter] = useState('');
  const [letterLoading, setLetterLoading] = useState(false);
  const [letterError, setLetterError] = useState<string | null>(null);
  const [letterCopied, setLetterCopied] = useState(false);

  const handleSelectOfferProperty = (id: string) => {
    const appt = viewingAppointments.find((a) => a.id === id);
    setOfferPropertyId(appt ? appt.id : null);
    setSniperPostcode(appt ? extractPostcode(appt.address) : '');
    setSniperResult(null);
    setSniperError(null);
    setOfferAnswers({});
    setAskingPrice('');
    setOfferLetter('');
    setLetterError(null);
  };

  const handleGenerateOfferLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerProperty) return;

    const price = parseBudget(offerPrice);
    if (!price) {
      setLetterError('Please enter your target offer price, e.g. 415,000');
      return;
    }

    setLetterLoading(true);
    setLetterError(null);
    setLetterCopied(false);

    try {
      const response = await fetch('/api/offer-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: offerProperty.address,
          offer_price: price,
          mode: letterMode,
          buyer_name: buyerName,
          personal_note: personalNote,
          viewing_date: offerProperty.date
            ? new Date(offerProperty.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
            : ''
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate offer letter');
      }

      setOfferLetter(data.letter);
    } catch (error) {
      setLetterError(error instanceof Error ? error.message : 'Failed to generate offer letter');
    } finally {
      setLetterLoading(false);
    }
  };

  const sniperBudget = parseBudget(propertyGoal.budget);
  const sniperEstimate = sniperResult
    ? calculateOffer(sniperResult, offerAnswers, sniperBudget, parseBudget(askingPrice))
    : null;

  const handleUseOfferSniper = () => {
    if (!sniperResult || !sniperEstimate) return;

    setOfferPrice(sniperEstimate.openingOffer.toLocaleString('en-GB'));

    // Put the Offer Sniper points first, keeping anything the buyer has already written
    const sniperNotes = buildOfferLetterNotes(sniperResult, sniperEstimate, offerAnswers).map((note) => `- ${note}`);
    const ownNotes = personalNote
      .split('\n')
      .filter((line) => line.trim() && !insertedSniperNotes.includes(line.trim()) && !sniperNotes.includes(line.trim()));
    setPersonalNote([...sniperNotes, ...ownNotes].join('\n'));
    setInsertedSniperNotes(sniperNotes);
  };

  const handleCopyOfferLetter = async () => {
    try {
      await navigator.clipboard.writeText(offerLetter);
      setLetterCopied(true);
      setTimeout(() => setLetterCopied(false), 2000);
    } catch {
      setLetterError('Could not copy — please select the text and copy it manually');
    }
  };

  const handleOfferSniper = async (e: React.FormEvent) => {
    e.preventDefault();

    const postcode = sniperPostcode.trim();
    if (!postcode) {
      setSniperError('Please enter the property postcode');
      return;
    }

    setSniperLoading(true);
    setSniperError(null);
    setSniperResult(null);

    try {
      const params = new URLSearchParams({ postcode });
      if (propertyGoal.bedrooms) params.set('bedrooms', propertyGoal.bedrooms);
      if (propertyGoal.bathrooms) params.set('bathrooms', propertyGoal.bathrooms);
      if (propertyGoal.houseType) params.set('type', propertyGoal.houseType);
      const rightmoveId = extractRightmoveId(offerProperty?.listingUrl);
      if (rightmoveId) params.set('property_id', rightmoveId);

      const response = await fetch(`/api/market-summary?${params.toString()}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch market data');
      }

      setSniperResult(data);
      if (data.listing?.price) {
        setAskingPrice(data.listing.price.toLocaleString('en-GB'));
      }
    } catch (error) {
      setSniperError(error instanceof Error ? error.message : 'Failed to fetch market data');
    } finally {
      setSniperLoading(false);
    }
  };

  const [pricePostcode, setPricePostcode] = useState('');
  const [priceResult, setPriceResult] = useState<AveragePriceResult | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);

  const handleStepClick = (stepId: string) => {
    setActiveStep(stepId);
  };

  const handleSaveGoals = (e: React.FormEvent) => {
    e.preventDefault();

    if (!propertyGoal.budget.trim()) {
      setGoalError('Please enter your budget');
      return;
    }

    if (!propertyGoal.bedrooms.trim()) {
      setGoalError('Please select number of bedrooms');
      return;
    }

    if (!propertyGoal.houseType) {
      setGoalError('Please select a house type');
      return;
    }

    setGoalError(null);
    setGoalSaved(true);
  };

  const handleFetchAveragePrice = async (e: React.FormEvent) => {
    e.preventDefault();

    const postcode = pricePostcode.trim();
    if (!postcode) {
      setPriceError('Please enter a postcode');
      return;
    }

    setPriceLoading(true);
    setPriceError(null);
    setPriceResult(null);

    try {
      const params = new URLSearchParams({ postcode });
      if (propertyGoal.bedrooms) params.set('bedrooms', propertyGoal.bedrooms);
      if (propertyGoal.bathrooms) params.set('bathrooms', propertyGoal.bathrooms);
      if (propertyGoal.houseType) params.set('type', propertyGoal.houseType);

      const response = await fetch(`/api/average-price?${params.toString()}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch average price');
      }

      setPriceResult(data);
    } catch (error) {
      setPriceError(error instanceof Error ? error.message : 'Failed to fetch average price');
    } finally {
      setPriceLoading(false);
    }
  };

  const isValidHttpUrl =(value: string) => {
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const createViewingAppointmentId = () => {
    const maybeCrypto = (globalThis as unknown as { crypto?: Crypto }).crypto;
    if (maybeCrypto?.randomUUID) return maybeCrypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  };

  const handleAddViewingAppointment = (e: React.FormEvent) => {
    e.preventDefault();

    const address = appointmentAddress.trim();
    const listingUrlRaw = appointmentListingUrl.trim();

    if (!address) {
      setAppointmentError('Address is required.');
      return;
    }

    if (listingUrlRaw && !isValidHttpUrl(listingUrlRaw)) {
      setAppointmentError('Please enter a valid http(s) URL (e.g. https://...).');
      return;
    }

    const newAppointment: ViewingAppointment = {
      id: createViewingAppointmentId(),
      address,
      ...(listingUrlRaw ? { listingUrl: listingUrlRaw } : {}),
      ...(appointmentDate ? { date: appointmentDate.toISOString() } : {}),
      ...(appointmentDate && appointmentTime ? { time: appointmentTime } : {})
    };

    setViewingAppointments((prev) => [newAppointment, ...prev]);
    setAppointmentAddress('');
    setAppointmentListingUrl('');
    setAppointmentDate(null);
    setAppointmentTime('');
    setAppointmentError(null);
  };

  const handleRemoveViewingAppointment = (id: string) => {
    setViewingAppointments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.type === 'application/pdf') {
        setFile(selectedFile);
      } else {
        alert('Please select a PDF file');
      }
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('pdf', file);

    try {
      console.log('Uploading file:', file.name);
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Upload error response:', errorData);
        throw new Error(errorData.error || 'Upload failed');
      }

      const data = await response.json();
      console.log('Upload success:', data);
      setUploadSuccess(true);
      
      // Initialize chat with welcome message
      setMessages([{ role: "assistant", content: SURVEY_CHAT_WELCOME }]);

      // Set active step to survey for context
      setActiveStep('survey');
      setSurveySubStep('analysis');
      setNegLetter('');
      setNegReduction('');
      fetchSurveySummary();
    } catch (error) {
      console.error('Upload error:', error);
      alert(error instanceof Error ? error.message : 'Failed to upload file. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async (message: Message) => {
    const updatedMessages = [...messages, message];

    setMessages(updatedMessages);
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: updatedMessages
        })
      });

      if (!response.ok) {
        // Try to get the error message from response
        let errorMessage = `Error: ${response.status} ${response.statusText}`;
        try {
          const errorData = await response.json();
          if (errorData.error) {
            errorMessage = errorData.error;
          }
        } catch (e) {
          // If we can't parse the JSON, just use the status text
        }

        // Add error message to chat
        setMessages((prevMessages) => [
          ...prevMessages,
          {
            role: "assistant",
            content: `Sorry, I encountered an error: ${errorMessage}. Please make sure you've uploaded a PDF and try again.`
          }
        ]);
        setLoading(false);
        return;
      }

      const data = response.body;

      if (!data) {
        setMessages((prevMessages) => [
          ...prevMessages,
          {
            role: "assistant",
            content: "Sorry, I didn't receive any response. Please try again."
          }
        ]);
        setLoading(false);
        return;
      }

      setLoading(false);

      const reader = data.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let isFirst = true;

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        const chunkValue = decoder.decode(value);

        if (isFirst) {
          isFirst = false;
          setMessages((messages) => [
            ...messages,
            {
              role: "assistant",
              content: chunkValue
            }
          ]);
        } else {
          setMessages((messages) => {
            const lastMessage = messages[messages.length - 1];
            const updatedMessage = {
              ...lastMessage,
              content: lastMessage.content + chunkValue
            };
            return [...messages.slice(0, -1), updatedMessage];
          });
        }
      }
    } catch (error) {
      console.error("Error in chat:", error);
      setMessages((prevMessages) => [
        ...prevMessages,
        {
          role: "assistant",
          content: "Sorry, something went wrong. Please try again."
        }
      ]);
      setLoading(false);
    }
  };

  const handleReset = () => {
    setMessages([{ role: "assistant", content: SURVEY_CHAT_WELCOME }]);
  };

  const fetchSurveySummary = async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    setSurveySummary(null);

    try {
      const response = await fetch('/api/survey-summary', { method: 'POST' });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to analyse survey report');
      }

      setSurveySummary(data);
      setNegSelected(
        sortIssues(data.issues).flatMap((issue, index) => (issue.urgency === 'monitor' ? [] : [index]))
      );
    } catch (error) {
      setSummaryError(error instanceof Error ? error.message : 'Failed to analyse survey report');
    } finally {
      setSummaryLoading(false);
    }
  };

  const sortedSurveyIssues = sortIssues(surveySummary?.issues);
  const negSelectedIssues = negSelected.map((index) => sortedSurveyIssues[index]).filter(Boolean);
  const negCostRange = totalCostRange(negSelectedIssues);
  // Suggest the middle of the repair estimates, rounded to the nearest £500
  const negSuggestedReduction = negCostRange ? Math.round((negCostRange.low + negCostRange.high) / 2 / 500) * 500 : null;
  const negotiationAddress = negAddress ?? (offerProperty?.address || surveySummary?.property_address || '');
  const negotiationAgreedPrice = negAgreedPrice ?? offerPrice;

  const toggleNegIssue = (index: number) => {
    setNegSelected((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b)));
  };

  const handleGenerateNegotiationLetter = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!negotiationAddress.trim()) {
      setNegError('Please enter the property address');
      return;
    }
    if (negSelectedIssues.length === 0) {
      setNegError('Please select at least one survey finding to raise');
      return;
    }
    const agreedPrice = negotiationAgreedPrice ? parseBudget(negotiationAgreedPrice) : null;
    if (negotiationAgreedPrice && !agreedPrice) {
      setNegError('Please enter a valid agreed price, e.g. 410,000');
      return;
    }
    const reduction = parseBudget(negReduction);
    if (negRequest === 'reduction' && !reduction) {
      setNegError('Please enter the price reduction you want to ask for');
      return;
    }

    setNegLoading(true);
    setNegError(null);
    setNegCopied(false);

    try {
      const response = await fetch('/api/negotiation-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: negotiationAddress,
          agreed_price: agreedPrice,
          request_type: negRequest,
          reduction_amount: negRequest === 'reduction' ? reduction : null,
          mode: negMode,
          buyer_name: buyerName,
          issues: negSelectedIssues.map(({ title, detail, estimated_cost }) => ({ title, detail, estimated_cost })),
          total_estimate: negCostRange ? `${formatGBP(negCostRange.low)}–${formatGBP(negCostRange.high)}` : ''
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate negotiation letter');
      }

      setNegLetter(data.letter);
    } catch (error) {
      setNegError(error instanceof Error ? error.message : 'Failed to generate negotiation letter');
    } finally {
      setNegLoading(false);
    }
  };

  const handleCopyNegotiationLetter = async () => {
    try {
      await navigator.clipboard.writeText(negLetter);
      setNegCopied(true);
      setTimeout(() => setNegCopied(false), 2000);
    } catch {
      setNegError('Could not copy — please select the text and copy it manually');
    }
  };

  // Render upload interface or chat based on upload status
  const renderSurveyContent = () => {
    const titles: Record<SurveySubStep, string> = {
      prepare: 'House Survey',
      analysis: 'Survey Analysis',
      negotiate: 'Negotiate with the Seller'
    };

    return (
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold text-gray-900">{titles[surveySubStep]}</h2>
            {surveySubStep === 'prepare' && (
              <p className="text-gray-700 mt-2">
                A house survey is a detailed inspection of a property&apos;s condition. It helps identify any issues that might affect the property&apos;s value or require future repair.
              </p>
            )}
            {surveySubStep === 'analysis' && (
              <p className="text-sm text-gray-500">
                {file ? `${file.name} · ` : ''}
                <button type="button" onClick={() => setSurveySubStep('prepare')} className="text-purple-700 hover:underline">
                  Upload a different report
                </button>
              </p>
            )}
            {surveySubStep === 'negotiate' && (
              <p className="text-sm text-gray-500">Turn the survey findings into a letter to the estate agent.</p>
            )}
          </div>
          <StepDots
            steps={surveySubSteps}
            current={surveySubStep}
            isEnabled={(id) => id === 'prepare' || uploadSuccess}
            onSelect={(id) => setSurveySubStep(id as SurveySubStep)}
          />
        </div>

        {surveySubStep === 'prepare' && (
          <div className="space-y-6">
            <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
              <h3 className="text-lg font-semibold text-purple-800 mb-2">Why it&apos;s important</h3>
              <p className="text-gray-700">
                A thorough survey helps you avoid unexpected costs and negotiate a better price if issues are found.
              </p>
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-1">📋 Which survey do you need?</h3>
              <p className="text-sm text-gray-600 mb-4">
                RICS Home Surveys come in three levels. The older or more unusual the home, the more detail you need.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {surveyLevels.map((level) => (
                  <div key={level.name} className="rounded-lg border border-gray-200 p-3 flex flex-col">
                    <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">{level.name}</p>
                    <p className="font-semibold text-gray-900">{level.title}</p>
                    <p className="text-sm text-gray-600 mt-2">
                      <span className="font-medium text-gray-700">Best for:</span> {level.bestFor}
                    </p>
                    <p className="text-sm text-gray-600 mt-1 flex-1">{level.covers}</p>
                    <p className="text-sm font-medium text-gray-900 mt-3">Typically {level.typicalCost}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-3">Costs are a rough guide and vary with the home&apos;s size, value and location.</p>
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">💡 Survey Tips</h3>
              <ul className="space-y-3">
                {surveyTips.map((tip) => (
                  <li key={tip.title} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-600" aria-hidden="true" />
                    <p className="text-sm text-gray-700">
                      <span className="font-medium text-gray-900">{tip.title}.</span> {tip.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <h3 className="text-lg font-semibold text-gray-900 mb-1">🔍 Find a Surveyor</h3>
              <p className="text-sm text-gray-600 mb-4">
                Compare a few quotes, and check the surveyor knows the local area and type of property.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {surveyorDirectories.map((directory) => (
                  <a
                    key={directory.name}
                    href={directory.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 hover:border-purple-400 hover:bg-purple-50 transition-colors"
                  >
                    <span>
                      <span className="block font-medium text-gray-900">{directory.name}</span>
                      <span className="block text-xs text-gray-500">{directory.description}</span>
                    </span>
                    <span className="text-purple-700" aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </div>
          
            <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
              <h3 className="text-lg font-semibold text-purple-800 mb-2">Upload your survey report</h3>
              <p className="text-gray-700 mb-4">
                Upload your survey report to get instant analysis and cost estimates for potential repairs.
              </p>
              {uploadSuccess && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-md border border-purple-200 px-3 py-2 mb-4">
                  <p className="text-sm text-gray-700">
                    Current report: <span className="font-medium">{file?.name ?? 'uploaded'}</span>. Upload another to replace it.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSurveySubStep('analysis')}
                    className="text-sm font-medium text-purple-700 hover:underline"
                  >
                    Go to analysis →
                  </button>
                </div>
              )}
            
              <form onSubmit={handleUpload} className="space-y-4">
                <div 
                  className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-purple-500"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="application/pdf"
                    className="hidden"
                  />
                  {file ? (
                    <p className="text-green-600">{file.name}</p>
                  ) : (
                    <p className="text-gray-500">Click to select a PDF file</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!file || uploading}
                  className={`w-full py-2 px-4 rounded-md text-white font-medium ${
                    !file || uploading
                      ? 'bg-gray-400'
                      : 'bg-purple-600 hover:bg-purple-700'
                  }`}
                >
                  {uploading ? 'Uploading...' : 'Upload and Analyze'}
                </button>
              </form>
            </div>
          </div>
        )}

        {surveySubStep === 'analysis' && uploadSuccess && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2">
              {summaryLoading && (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center">
                  <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-purple-200 border-t-purple-600" />
                  <p className="font-medium text-gray-900">Analysing your survey report…</p>
                  <p className="text-sm text-gray-500 mt-1">Long reports can take a minute or two. You can start asking questions meanwhile.</p>
                </div>
              )}

              {summaryError && (
                <div className="bg-red-50 rounded-lg border border-red-200 p-4">
                  <p className="text-sm text-red-700 mb-2">{summaryError}</p>
                  <button
                    type="button"
                    onClick={fetchSurveySummary}
                    className="text-sm font-medium text-purple-700 hover:underline"
                  >
                    Try again
                  </button>
                </div>
              )}

              {surveySummary && (
                <>
                  <SurveySummary summary={surveySummary} />
                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setSurveySubStep('negotiate')}
                      className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                    >
                      Use these findings to negotiate →
                    </button>
                  </div>
                </>
              )}
            </div>

            <ChatPanel
              title="💬 Ask about your survey"
              messages={messages}
              loading={loading}
              suggestions={surveyChatSuggestions}
              onSend={handleSend}
              onReset={handleReset}
              className="h-[560px] lg:h-[calc(100vh-8rem)] lg:max-h-[720px] lg:sticky lg:top-4"
            />
          </div>
        )}

        {surveySubStep === 'negotiate' && uploadSuccess && (
          <div className="space-y-6">
            <div className="bg-purple-50 rounded-lg border border-purple-200 p-4">
              <h3 className="text-lg font-semibold text-purple-800 mb-3">💡 Before you negotiate</h3>
              <ul className="space-y-3">
                {negotiationTips.map((tip) => (
                  <li key={tip.title} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-600" aria-hidden="true" />
                    <p className="text-sm text-gray-700">
                      <span className="font-medium text-gray-900">{tip.title}.</span> {tip.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            {!surveySummary ? (
              <div className="bg-gray-50 p-6 rounded-lg border border-dashed border-gray-300 text-center">
                <p className="text-gray-600 mb-3">
                  {summaryLoading
                    ? "Your survey is still being analysed — the findings will appear here when it's ready."
                    : 'Analyse your survey report first to pick the findings to raise.'}
                </p>
                <button
                  type="button"
                  onClick={() => setSurveySubStep('analysis')}
                  className="text-sm font-medium text-purple-700 hover:underline"
                >
                  ← Back to analysis
                </button>
              </div>
            ) : (
              <form onSubmit={handleGenerateNegotiationLetter} className="space-y-6">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-1">1. Which findings do you want to raise?</h3>
                  <p className="text-sm text-gray-600 mb-3">
                    Urgent and repair-soon items are selected for you. Minor items rarely justify renegotiating.
                  </p>
                  <ul className="space-y-2">
                    {sortedSurveyIssues.map((issue, index) => {
                      const style = urgencyStyles[issue.urgency] ?? urgencyStyles.monitor;
                      return (
                        <li key={`${issue.title}-${index}`}>
                          <label
                            className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                              negSelected.includes(index) ? 'border-purple-400 bg-purple-50' : 'border-gray-200 hover:border-purple-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={negSelected.includes(index)}
                              onChange={() => toggleNegIssue(index)}
                              className="mt-1 accent-purple-600"
                            />
                            <span className="flex-1 min-w-0">
                              <span className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-gray-900">{issue.title}</span>
                                <span className="flex items-center gap-2">
                                  {issue.estimated_cost && <span className="text-sm text-gray-700">{issue.estimated_cost}</span>}
                                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style.pill}`}>{style.label}</span>
                                </span>
                              </span>
                              <span className="block text-sm text-gray-600 mt-0.5">{issue.detail}</span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="text-sm text-gray-700 mt-3">
                    {negSelectedIssues.length === 0
                      ? 'No findings selected.'
                      : `${negSelectedIssues.length} finding${negSelectedIssues.length === 1 ? '' : 's'} selected${
                          negCostRange ? `, estimated at ${formatGBP(negCostRange.low)}–${formatGBP(negCostRange.high)} in total` : ''
                        }.`}
                  </p>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900">2. What do you want to ask for?</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {negotiationRequests.map((option) => (
                      <label
                        key={option.id}
                        className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                          negRequest === option.id ? 'border-purple-500 bg-purple-50 ring-1 ring-purple-500' : 'border-gray-200 hover:border-purple-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="negRequest"
                          checked={negRequest === option.id}
                          onChange={() => setNegRequest(option.id)}
                          className="mt-1 accent-purple-600"
                        />
                        <span>
                          <span className="block font-medium text-gray-900">{option.title}</span>
                          <span className="block text-sm text-gray-600">{option.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label htmlFor="negAddress" className="block text-sm font-medium text-gray-700 mb-1">
                        Property address <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="negAddress"
                        type="text"
                        value={negotiationAddress}
                        onChange={(e) => setNegAddress(e.target.value)}
                        className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="negAgreedPrice" className="block text-sm font-medium text-gray-700 mb-1">
                        Agreed price
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">£</span>
                        <input
                          id="negAgreedPrice"
                          type="text"
                          inputMode="numeric"
                          value={negotiationAgreedPrice}
                          onChange={(e) => setNegAgreedPrice(e.target.value)}
                          placeholder="e.g. 410,000"
                          className="w-full rounded-md border border-gray-300 pl-7 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                      </div>
                    </div>
                    {negRequest === 'reduction' && (
                      <div>
                        <label htmlFor="negReduction" className="block text-sm font-medium text-gray-700 mb-1">
                          Reduction to ask for <span className="text-red-600">*</span>
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">£</span>
                          <input
                            id="negReduction"
                            type="text"
                            inputMode="numeric"
                            value={negReduction}
                            onChange={(e) => setNegReduction(e.target.value)}
                            placeholder={negSuggestedReduction ? negSuggestedReduction.toLocaleString('en-GB') : 'e.g. 10,000'}
                            className="w-full rounded-md border border-gray-300 pl-7 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                          />
                        </div>
                        {negSuggestedReduction !== null && (
                          <button
                            type="button"
                            onClick={() => setNegReduction(negSuggestedReduction.toLocaleString('en-GB'))}
                            className="text-xs text-purple-700 hover:underline mt-1"
                          >
                            Use {formatGBP(negSuggestedReduction)} (middle of the repair estimates)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {negRequest === 'reduction' && parseBudget(negotiationAgreedPrice) && parseBudget(negReduction) && (
                    <p className="text-sm text-gray-700">
                      New price:{' '}
                      <span className="font-semibold">
                        {formatGBP((parseBudget(negotiationAgreedPrice) as number) - (parseBudget(negReduction) as number))}
                      </span>
                    </p>
                  )}
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-4">
                  <h3 className="text-lg font-semibold text-gray-900">3. Write your letter</h3>
                  <fieldset>
                    <legend className="block text-sm font-medium text-gray-700 mb-2">Tone</legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {negotiationModes.map((mode) => (
                        <label
                          key={mode.id}
                          className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                            negMode === mode.id ? 'border-purple-500 bg-purple-50 ring-1 ring-purple-500' : 'border-gray-200 hover:border-purple-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name="negMode"
                            checked={negMode === mode.id}
                            onChange={() => setNegMode(mode.id)}
                            className="mt-1 accent-purple-600"
                          />
                          <span>
                            <span className="block font-medium text-gray-900">{mode.title}</span>
                            <span className="block text-sm text-gray-600">{mode.description}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div>
                    <label htmlFor="negBuyerName" className="block text-sm font-medium text-gray-700 mb-1">
                      Your name(s)
                    </label>
                    <input
                      id="negBuyerName"
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="e.g. Sam and Alex Taylor"
                      className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  {negError && <p className="text-sm text-red-600">{negError}</p>}

                  <button
                    type="submit"
                    disabled={negLoading}
                    className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-60"
                  >
                    {negLoading ? 'Writing…' : negLetter ? 'Regenerate letter' : 'Generate letter'}
                  </button>

                  {negLetter && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="negLetter" className="text-sm font-medium text-gray-700">
                          Your letter <span className="font-normal text-gray-500">(edit before sending)</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleCopyNegotiationLetter}
                          className="text-sm text-purple-700 font-medium hover:underline"
                        >
                          {negCopied ? 'Copied ✓' : 'Copy'}
                        </button>
                      </div>
                      <textarea
                        id="negLetter"
                        rows={16}
                        value={negLetter}
                        onChange={(e) => setNegLetter(e.target.value)}
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <Head>
        <title>Property Purchase Journey - SurveyAI</title>
        <meta
          name="description"
          content="Track your progress through the property purchase journey"
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="flex flex-col min-h-screen">
        <Navbar />

        <main className="flex-grow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <h1 className="text-3xl font-bold text-gray-900 mb-8 text-center">
              Your Property Purchase Journey
            </h1>
            
            <div className="bg-purple-50 p-6 rounded-xl shadow-sm border border-purple-200 mb-8 text-center">
              <h2 className="text-2xl font-semibold text-purple-800 mb-2">New to property buying?</h2>
              <p className="text-gray-700 mb-4">
                This guide will help you understand the entire property purchase process. Explore each step to learn what to expect.
              </p>
              <button
                onClick={() => setActiveStep('goals')}
                className="bg-purple-600 text-white font-medium py-2 px-6 rounded-lg hover:bg-purple-700 transition-colors"
              >
                Start from the beginning
              </button>
            </div>
            
            <div className="flex flex-col md:flex-row gap-8">
              {/* Left side - Timeline */}
              <div className="md:w-1/3 lg:w-1/4">
                <div className="bg-white rounded-xl shadow-md p-6">
                  <h2 className="text-lg font-semibold text-gray-900 mb-6">Journey Progress</h2>
                  
                  <div className="relative">
                    {/* Vertical line */}
                    <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>
                    
                    {/* Timeline steps */}
                    <div className="space-y-8">
                      {journeySteps.map((step, index) => (
                        <div 
                          key={step.id}
                          className="relative pl-10 cursor-pointer"
                          onClick={() => handleStepClick(step.id)}
                        >
                          {/* Timeline dot */}
                          <div 
                            className={`absolute left-0 w-8 h-8 rounded-full flex items-center justify-center border-2 ${
                              step.id === activeStep
                                ? 'bg-purple-600 border-purple-600 text-white'
                                : index < journeySteps.findIndex(s => s.id === activeStep)
                                  ? 'bg-green-500 border-green-500 text-white'
                                  : 'bg-white border-gray-300 text-gray-500'
                            }`}
                          >
                            {index < journeySteps.findIndex(s => s.id === activeStep) ? (
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                              </svg>
                            ) : (
                              <span>{index + 1}</span>
                            )}
                          </div>
                          
                          {/* Step content */}
                          <div className={`${step.id === activeStep ? 'text-purple-600 font-semibold' : 'text-gray-700'}`}>
                            <h3 className="text-base font-medium">{step.title}</h3>
                            <p className="text-sm text-gray-500">{step.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Right side - Content */}
              <div className="md:w-2/3 lg:w-3/4">
                <div className="bg-white rounded-xl shadow-md p-6 h-full">
                  {activeStep === 'goals' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Goal Setting</h2>
                      <p className="text-gray-700 mb-6">
                        Let&apos;s define your property requirements to help you find the perfect home.
                      </p>

                      <div className="space-y-6">
                        <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                          <h3 className="text-lg font-semibold text-purple-800 mb-2">Your Property Goals</h3>
                          <p className="text-gray-700">
                            Setting clear goals helps narrow down your property search and makes the process more efficient.
                          </p>
                        </div>

                        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                          <form onSubmit={handleSaveGoals} className="space-y-4">
                            <div>
                              <label htmlFor="budget" className="block text-sm font-medium text-gray-700 mb-1">
                                Budget <span className="text-red-600">*</span>
                              </label>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">£</span>
                                <input
                                  id="budget"
                                  type="text"
                                  value={propertyGoal.budget}
                                  onChange={(e) => setPropertyGoal({ ...propertyGoal, budget: e.target.value })}
                                  placeholder="e.g. 500,000"
                                  className="w-full rounded-md border border-gray-300 pl-8 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                              </div>
                            </div>

                            <div>
                              <label htmlFor="bedrooms" className="block text-sm font-medium text-gray-700 mb-1">
                                Number of Bedrooms <span className="text-red-600">*</span>
                              </label>
                              <select
                                id="bedrooms"
                                value={propertyGoal.bedrooms}
                                onChange={(e) => setPropertyGoal({ ...propertyGoal, bedrooms: e.target.value })}
                                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              >
                                <option value="">Select bedrooms</option>
                                <option value="1">1 Bedroom</option>
                                <option value="2">2 Bedrooms</option>
                                <option value="3">3 Bedrooms</option>
                                <option value="4">4 Bedrooms</option>
                                <option value="5+">5+ Bedrooms</option>
                              </select>
                            </div>

                            <div>
                              <label htmlFor="bathrooms" className="block text-sm font-medium text-gray-700 mb-1">
                                Number of Bathrooms
                              </label>
                              <select
                                id="bathrooms"
                                value={propertyGoal.bathrooms}
                                onChange={(e) => setPropertyGoal({ ...propertyGoal, bathrooms: e.target.value })}
                                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              >
                                <option value="">Any</option>
                                <option value="1">1 Bathroom</option>
                                <option value="2">2 Bathrooms</option>
                                <option value="3+">3+ Bathrooms</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                House Type <span className="text-red-600">*</span>
                              </label>
                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                {houseTypeOptions.map((option) => (
                                  <button
                                    key={option.id}
                                    type="button"
                                    onClick={() => setPropertyGoal({ ...propertyGoal, houseType: option.id })}
                                    aria-pressed={propertyGoal.houseType === option.id}
                                    className={`py-3 px-2 rounded-lg border-2 font-medium transition-colors ${
                                      propertyGoal.houseType === option.id
                                        ? 'border-purple-600 bg-purple-50 text-purple-700'
                                        : 'border-gray-200 text-gray-700 hover:border-purple-300'
                                    }`}
                                  >
                                    <span className="block text-xl" aria-hidden="true">{option.icon}</span>
                                    {option.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {goalError && (
                              <p className="text-sm text-red-600">{goalError}</p>
                            )}

                            {goalSaved && (
                              <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                                <p className="text-sm text-green-700">
                                  ✓ Goals saved successfully! Continue to the next step.
                                </p>
                              </div>
                            )}

                            <div className="flex gap-3">
                              <button
                                type="submit"
                                className="flex-1 bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                              >
                                {goalSaved ? 'Update Goals' : 'Save Goals'}
                              </button>
                              {goalSaved && (
                                <button
                                  type="button"
                                  onClick={() => setActiveStep('research')}
                                  className="flex-1 bg-green-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-green-700 transition-colors"
                                >
                                  Continue to Research →
                                </button>
                              )}
                            </div>
                          </form>
                        </div>

                        {goalSaved && (
                          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                            <h3 className="text-lg font-semibold text-gray-900 mb-3">Your Goals Summary</h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                              <div className="text-center p-3 bg-gray-50 rounded-lg">
                                <p className="text-sm text-gray-500">Budget</p>
                                <p className="text-lg font-semibold text-gray-900">£{propertyGoal.budget}</p>
                              </div>
                              <div className="text-center p-3 bg-gray-50 rounded-lg">
                                <p className="text-sm text-gray-500">Bedrooms</p>
                                <p className="text-lg font-semibold text-gray-900">{propertyGoal.bedrooms}</p>
                              </div>
                              <div className="text-center p-3 bg-gray-50 rounded-lg">
                                <p className="text-sm text-gray-500">Bathrooms</p>
                                <p className="text-lg font-semibold text-gray-900">{propertyGoal.bathrooms || 'Any'}</p>
                              </div>
                              <div className="text-center p-3 bg-gray-50 rounded-lg">
                                <p className="text-sm text-gray-500">Type</p>
                                <p className="text-lg font-semibold text-gray-900">{houseTypeLabel(propertyGoal.houseType)}</p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {activeStep === 'research' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Property Research</h2>
                      <p className="text-gray-700 mb-6">
                        The first step in your property buying journey is research. This involves understanding the market, identifying areas you&apos;re interested in, setting a budget, and deciding on your requirements.
                      </p>

                      <div className="space-y-6">
                        <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                          <h3 className="text-lg font-semibold text-purple-800 mb-2">Key Research Activities</h3>
                          <ul className="list-disc list-inside text-gray-700 space-y-2">
                            <li>Define your budget and get a mortgage in principle</li>
                            <li>Research different areas and property types</li>
                            <li>Create a list of must-haves and nice-to-haves</li>
                            <li>Start browsing property listings online</li>
                            <li>Learn about the house survey process and costs</li>
                          </ul>
                        </div>

                        <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                          <h3 className="text-lg font-semibold text-purple-800 mb-2">Browse Listings</h3>
                          <p className="text-gray-700 mb-4">
                            Search for properties and explore areas on the UK&apos;s major property portals.
                          </p>
                          <div className="flex flex-wrap gap-3">
                            <a
                              href="https://www.zoopla.co.uk/"
                              target="_blank"
                              rel="noreferrer"
                              className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                            >
                              Go to Zoopla ↗
                            </a>
                            <a
                              href="https://www.rightmove.co.uk/"
                              target="_blank"
                              rel="noreferrer"
                              className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                            >
                              Go to Rightmove ↗
                            </a>
                          </div>
                        </div>

                        <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                          <h3 className="text-lg font-semibold text-purple-800 mb-2">Average Asking Price</h3>
                          <p className="text-gray-700 mb-4">
                            {propertyGoal.bedrooms || propertyGoal.bathrooms || propertyGoal.houseType ? (
                              <>
                                Average Rightmove asking price near a postcode for{' '}
                                <span className="font-medium">
                                  {[
                                    propertyGoal.bedrooms && `${propertyGoal.bedrooms} bed`,
                                    propertyGoal.bathrooms && `${propertyGoal.bathrooms} bath`,
                                    houseTypeLabel(propertyGoal.houseType).toLowerCase()
                                  ].filter(Boolean).join(', ')}
                                </span>{' '}
                                properties, based on your goals.
                              </>
                            ) : (
                              <>
                                Average Rightmove asking price near a postcode. Set your goals first to match your bedrooms, bathrooms and house type.
                              </>
                            )}
                          </p>
                          <form onSubmit={handleFetchAveragePrice} className="flex flex-wrap gap-3">
                            <input
                              type="text"
                              value={pricePostcode}
                              onChange={(e) => setPricePostcode(e.target.value.toUpperCase())}
                              placeholder="e.g. BR1 5NL"
                              aria-label="Postcode"
                              className="flex-1 min-w-0 rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                            />
                            <button
                              type="submit"
                              disabled={priceLoading}
                              className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-60"
                            >
                              {priceLoading ? 'Searching…' : 'Get average price'}
                            </button>
                          </form>

                          {priceError && (
                            <p className="text-sm text-red-600 mt-3">{priceError}</p>
                          )}

                          {priceResult && (
                            <div className="mt-4 bg-white rounded-lg border border-purple-200 p-4">
                              {priceResult.average_price !== null ? (
                                <>
                                  <p className="text-sm text-gray-500">Average asking price near {priceResult.postcode}</p>
                                  <p className="text-3xl font-bold text-purple-700">{formatGBP(priceResult.average_price)}</p>
                                  <p className="text-sm text-gray-600 mt-2">
                                    Range {formatGBP(priceResult.min_price as number)} – {formatGBP(priceResult.max_price as number)}
                                  </p>
                                  <p className="text-xs text-gray-500 mt-1">
                                    Based on {priceResult.count} matching of {priceResult.total_listings} listings within 0.5 miles, added in the last 14 days.
                                  </p>
                                </>
                              ) : (
                                <p className="text-gray-700">
                                  No matching listings near {priceResult.postcode} ({priceResult.total_listings} listings found in total). Try a nearby postcode.
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                          <h3 className="text-lg font-semibold text-purple-800 mb-2">Next Steps</h3>
                          <p className="text-gray-700 mb-4">
                            Once you&apos;ve done your initial research, you&apos;ll be ready to start viewing properties and narrowing down your options.
                          </p>
                          <div className="flex gap-3">
                            <button
                              onClick={() => setActiveStep('goals')}
                              className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                            >
                              ← Back to Goals
                            </button>
                            <button
                              onClick={() => setActiveStep('viewings')}
                              className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                            >
                              Continue to Property Viewings
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {activeStep === 'viewings' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Property Viewings</h2>

                      <div className="space-y-6">
                        <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                          <h3 className="text-lg font-semibold text-purple-800 mb-2">Create a viewing appointment</h3>
                          <p className="text-gray-700">
                            Add the property details and select a date and time for your viewing.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                            <form onSubmit={handleAddViewingAppointment} className="space-y-4">
                              <div>
                                <label htmlFor="viewingAddress" className="block text-sm font-medium text-gray-700 mb-1">
                                  Address <span className="text-red-600">*</span>
                                </label>
                                <input
                                  id="viewingAddress"
                                  type="text"
                                  value={appointmentAddress}
                                  onChange={(e) => setAppointmentAddress(e.target.value)}
                                  placeholder="e.g. Flat 12, 10 Example Street, London"
                                  className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                              </div>

                              <div>
                                <label htmlFor="viewingListingUrl" className="block text-sm font-medium text-gray-700 mb-1">
                                  Listing URL (Zoopla / Rightmove)
                                </label>
                                <input
                                  id="viewingListingUrl"
                                  type="url"
                                  value={appointmentListingUrl}
                                  onChange={(e) => setAppointmentListingUrl(e.target.value)}
                                  placeholder="https://www.rightmove.co.uk/..."
                                  className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                              </div>

                              {appointmentError && (
                                <p className="text-sm text-red-600">{appointmentError}</p>
                              )}

                              <button
                                type="submit"
                                className="w-full bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                              >
                                Add appointment
                              </button>
                            </form>
                          </div>

                          <div>
                            <h4 className="text-sm font-medium text-gray-700 mb-2">Select viewing date</h4>
                            <Calendar
                              selectedDate={appointmentDate}
                              onDateSelect={setAppointmentDate}
                              markedDates={viewingAppointments
                                .filter((appt) => appt.date)
                                .map((appt) => new Date(appt.date as string))}
                              className="w-full"
                            />

                            <label htmlFor="viewingTime" className="block text-sm font-medium text-gray-700 mt-4 mb-1">
                              Select viewing time
                            </label>
                            <select
                              id="viewingTime"
                              value={appointmentTime}
                              onChange={(e) => setAppointmentTime(e.target.value)}
                              disabled={!appointmentDate}
                              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100 disabled:text-gray-400"
                            >
                              <option value="">{appointmentDate ? 'Choose a time' : 'Select a date first'}</option>
                              {viewingTimeSlots.map((slot) => (
                                <option key={slot} value={slot}>{slot}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                          <h3 className="text-lg font-semibold text-gray-900 mb-3">Your appointments</h3>

                          {viewingAppointments.length === 0 ? (
                            <p className="text-gray-500">No appointments yet.</p>
                          ) : (
                            <ul className="space-y-3">
                              {viewingAppointments.map((appt) => (
                                <li key={appt.id} className="flex items-start justify-between gap-4 border border-gray-200 rounded-lg p-3">
                                  <div className="min-w-0">
                                    <p className="font-medium text-gray-900 break-words">{appt.address}</p>
                                    {appt.listingUrl ? (
                                      <a
                                        href={appt.listingUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-sm text-purple-700 hover:underline break-words"
                                      >
                                        {appt.listingUrl}
                                      </a>
                                    ) : (
                                      <p className="text-sm text-gray-500">No listing link</p>
                                    )}
                                    {appt.date && (
                                      <p className="text-sm text-purple-600 mt-1">
                                        📅 {new Date(appt.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                                        {appt.time && ` · 🕒 ${appt.time}`}
                                      </p>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleRemoveViewingAppointment(appt.id)}
                                    className="text-sm text-red-600 hover:underline whitespace-nowrap"
                                  >
                                    Remove
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="flex gap-3">
                          <button
                            onClick={() => setActiveStep('research')}
                            className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                          >
                            ← Back to Research
                          </button>
                          <button
                            onClick={() => setActiveStep('offer')}
                            className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                          >
                            Continue to Making an Offer →
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeStep === 'offer' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Making an Offer</h2>

                      <div className="bg-purple-50 p-4 rounded-lg border border-purple-200 mb-6">
                        <h3 className="text-lg font-semibold text-purple-800 mb-2">Making an Offer</h3>
                        <p className="text-gray-700">
                          Once you&apos;ve found a property you love, it&apos;s time to make an offer. This is an exciting step!
                        </p>
                      </div>

                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-1">Select the property you want to offer on</h3>
                        <p className="text-sm text-gray-600 mb-4">Choose from the properties you&apos;ve booked viewings for.</p>

                        {viewingAppointments.length === 0 ? (
                          <div className="bg-gray-50 p-6 rounded-lg border border-dashed border-gray-300 text-center">
                            <p className="text-gray-500 mb-3">You haven&apos;t added any viewing appointments yet.</p>
                            <button
                              onClick={() => setActiveStep('viewings')}
                              className="text-sm text-purple-700 font-medium hover:underline"
                            >
                              Add a viewing appointment →
                            </button>
                          </div>
                        ) : (
                          <>
                            <label htmlFor="offerProperty" className="block text-sm font-medium text-gray-700 mb-1">
                              Property
                            </label>
                            <select
                              id="offerProperty"
                              value={offerPropertyId ?? ''}
                              onChange={(e) => handleSelectOfferProperty(e.target.value)}
                              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                            >
                              <option value="">Choose a property ({viewingAppointments.length} viewed)</option>
                              {viewingAppointments.map((appt) => (
                                <option key={appt.id} value={appt.id}>
                                  {appt.address}
                                  {appt.date && ` — ${new Date(appt.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}
                                  {appt.date && appt.time && ` ${appt.time}`}
                                </option>
                              ))}
                            </select>
                          </>
                        )}

                        {offerProperty && (
                          <div className="mt-4 bg-purple-50 border border-purple-200 rounded-lg p-3">
                            <p className="text-sm text-purple-800">
                              <span className="font-medium">Making an offer on:</span> {offerProperty.address}
                            </p>
                            {offerProperty.date && (
                              <p className="text-sm text-gray-600 mt-1">
                                Viewed {new Date(offerProperty.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                                {offerProperty.time && ` at ${offerProperty.time}`}
                              </p>
                            )}
                            {offerProperty.listingUrl && (
                              <a
                                href={offerProperty.listingUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sm text-purple-700 hover:underline break-words"
                              >
                                View listing ↗
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-1">🎯 Offer Sniper</h3>
                        <p className="text-sm text-gray-600 mb-4">
                          See how many homes are on the market around your chosen property and what they&apos;re asking, so you can pitch your offer.
                        </p>

                        {!offerProperty ? (
                          <p className="text-sm text-gray-500">Select a property above to check its local market.</p>
                        ) : (
                          <>
                            <form onSubmit={handleOfferSniper} className="flex flex-wrap gap-3">
                              <input
                                type="text"
                                value={sniperPostcode}
                                onChange={(e) => setSniperPostcode(e.target.value.toUpperCase())}
                                placeholder="Property postcode, e.g. BR1 5NL"
                                aria-label="Property postcode"
                                className="flex-1 min-w-0 rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                              <button
                                type="submit"
                                disabled={sniperLoading}
                                className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-60"
                              >
                                {sniperLoading ? 'Checking…' : 'Check market'}
                              </button>
                            </form>
                            {!extractPostcode(offerProperty.address) && !sniperPostcode && (
                              <p className="text-xs text-gray-500 mt-2">No postcode found in the address — please type it in.</p>
                            )}

                            {sniperError && (
                              <p className="text-sm text-red-600 mt-3">{sniperError}</p>
                            )}

                            {sniperResult && (() => {
                              const goalDescription = [
                                propertyGoal.bedrooms && `${propertyGoal.bedrooms} bed`,
                                propertyGoal.bathrooms && `${propertyGoal.bathrooms} bath`,
                                houseTypeLabel(propertyGoal.houseType).toLowerCase()
                              ].filter(Boolean).join(', ');
                              const similar = sniperResult.matching_listings;
                              const budget = sniperBudget;
                              const estimate = sniperEstimate;

                              return (
                                <div className="mt-4">
                                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                                    <p className="text-sm text-gray-500">
                                      {goalDescription ? `Homes like yours for sale nearby (${goalDescription})` : 'Homes for sale nearby'}
                                    </p>
                                    <p className="text-3xl font-bold text-purple-700">{similar.count}</p>
                                    {similar.average_price !== null ? (
                                      <p className="text-sm text-gray-600 mt-1">
                                        Average asking {formatGBP(similar.average_price)}
                                        {' · '}
                                        Range {formatGBP(similar.min_price as number)} – {formatGBP(similar.max_price as number)}
                                      </p>
                                    ) : (
                                      <p className="text-sm text-gray-600 mt-1">
                                        No similar homes for sale nearby, so the estimate below uses all homes nearby.
                                      </p>
                                    )}
                                    <p className="text-xs text-gray-500 mt-2">
                                      Out of {sniperResult.total_on_market} Rightmove listings within {sniperResult.search_radius} miles of {sniperResult.postcode}.
                                      {!goalDescription && ' Set your goals to compare against homes like yours.'}
                                    </p>
                                  </div>

                                  <div className="mt-4">
                                    <h4 className="text-sm font-semibold text-gray-900 mb-1">Tell us about this property</h4>
                                    <p className="text-xs text-gray-500 mb-3">Your answers adjust the suggested offer below.</p>
                                    <div className="mb-3">
                                      <label htmlFor="askingPrice" className="block text-sm font-medium text-gray-700 mb-1">
                                        What is the asking price?
                                      </label>
                                      <div className="relative sm:w-1/2">
                                        <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">£</span>
                                        <input
                                          id="askingPrice"
                                          type="text"
                                          inputMode="numeric"
                                          value={askingPrice}
                                          onChange={(e) => setAskingPrice(e.target.value)}
                                          placeholder="e.g. 425,000"
                                          className="w-full rounded-md border border-gray-300 pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                        />
                                      </div>
                                      <p className="text-xs text-gray-500 mt-1">
                                        {sniperResult.listing
                                          ? '✓ Found from your Rightmove link.'
                                          : extractRightmoveId(offerProperty.listingUrl)
                                            ? "Couldn't find this listing near the postcode — please enter the asking price."
                                            : 'Enter the asking price from the listing. Rightmove links are filled in automatically.'}
                                      </p>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      {offerFactors.map((factor) => (
                                        <div key={factor.id}>
                                          <label htmlFor={`factor-${factor.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                                            {factor.question}
                                          </label>
                                          <select
                                            id={`factor-${factor.id}`}
                                            value={offerAnswers[factor.id] ?? ''}
                                            onChange={(e) => setOfferAnswers({ ...offerAnswers, [factor.id]: e.target.value })}
                                            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                                          >
                                            <option value="">Select…</option>
                                            {factor.options.map((option) => (
                                              <option key={option.id} value={option.id}>{option.label}</option>
                                            ))}
                                          </select>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {estimate && (
                                    <>
                                      <div className="mt-4 bg-white border-2 border-purple-200 rounded-lg p-4">
                                        <h4 className="text-sm font-semibold text-gray-900 mb-3">Suggested offer</h4>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                                          <div className="bg-gray-50 rounded-lg p-3">
                                            <p className="text-xs text-gray-500">Estimated value</p>
                                            <p className="text-lg font-semibold text-gray-900">{formatGBP(estimate.estimatedValue)}</p>
                                          </div>
                                          <div className="bg-purple-50 rounded-lg p-3">
                                            <p className="text-xs text-gray-500">Opening offer</p>
                                            <p className="text-lg font-bold text-purple-700">{formatGBP(estimate.openingOffer)}</p>
                                          </div>
                                          <div className="bg-gray-50 rounded-lg p-3">
                                            <p className="text-xs text-gray-500">Walk-away price</p>
                                            <p className="text-lg font-semibold text-gray-900">{formatGBP(estimate.walkAway)}</p>
                                            {estimate.cappedBy && (
                                              <p className="text-xs text-gray-500">
                                                {estimate.cappedBy === 'budget' ? 'capped at your budget' : 'capped at the asking price'}
                                              </p>
                                            )}
                                          </div>
                                        </div>

                                        <ul className="mt-3 text-xs text-gray-600 space-y-1">
                                          {estimate.askingPrice !== null && (
                                            <li className="flex justify-between gap-3">
                                              <span>Asking price</span>
                                              <span className="whitespace-nowrap">{formatGBP(estimate.askingPrice)}</span>
                                            </li>
                                          )}
                                          {estimate.similarAverage !== null && (
                                            <li className="flex justify-between gap-3">
                                              <span>{estimate.usedAllListings ? 'Average of all homes nearby' : 'Average of similar homes nearby'}</span>
                                              <span className="whitespace-nowrap">{formatGBP(estimate.similarAverage)}</span>
                                            </li>
                                          )}
                                          {estimate.askingPrice !== null && estimate.similarAverage !== null && (
                                            <li className="flex justify-between gap-3 font-medium text-gray-700">
                                              <span>Starting point (halfway between)</span>
                                              <span className="whitespace-nowrap">{formatGBP(roundToThousand(estimate.baseline))}</span>
                                            </li>
                                          )}
                                          {estimate.breakdown.map((item) => (
                                            <li key={item.label} className="flex justify-between gap-3">
                                              <span>{item.label}</span>
                                              <span className="whitespace-nowrap">{item.effect}</span>
                                            </li>
                                          ))}
                                        </ul>

                                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                          <p className="text-xs text-gray-500">Rough guide based on rules of thumb, not a valuation.</p>
                                          <button
                                            type="button"
                                            onClick={() => setOfferPrice(estimate.openingOffer.toLocaleString('en-GB'))}
                                            className="text-sm text-purple-700 font-medium hover:underline"
                                          >
                                            Use {formatGBP(estimate.openingOffer)} in offer letter ↓
                                          </button>
                                        </div>
                                      </div>

                                      <div className="mt-4">
                                        <h4 className="text-sm font-semibold text-gray-900 mb-1">Offer strategy</h4>
                                        <p className="text-sm text-gray-700 leading-relaxed">
                                          {buildOfferStrategy(sniperResult.total_on_market, estimate, offerAnswers, budget).join(' ')}
                                        </p>
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })()}
                          </>
                        )}
                      </div>

                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                        <div className="flex items-start justify-between gap-3 mb-1">
                          <h3 className="text-lg font-semibold text-gray-900">✉️ Create an offer letter</h3>
                          {offerProperty && (
                            <button
                              type="button"
                              onClick={handleUseOfferSniper}
                              disabled={!sniperEstimate}
                              title={sniperEstimate ? 'Fill in the offer price and talking points from Offer Sniper' : 'Run Offer Sniper above first'}
                              className="shrink-0 text-sm font-medium py-1.5 px-3 rounded-lg border border-purple-300 text-purple-700 hover:bg-purple-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                            >
                              🎯 Use Offer Sniper
                            </button>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 mb-4">
                          Enter your target offer and choose a style, and we&apos;ll draft a letter to send to the estate agent.
                        </p>

                        {!offerProperty ? (
                          <p className="text-sm text-gray-500">Select a property above to write an offer letter.</p>
                        ) : (
                          <form onSubmit={handleGenerateOfferLetter} className="space-y-4">
                            <div>
                              <label htmlFor="offerPrice" className="block text-sm font-medium text-gray-700 mb-1">
                                Target offer price <span className="text-red-600">*</span>
                              </label>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">£</span>
                                <input
                                  id="offerPrice"
                                  type="text"
                                  inputMode="numeric"
                                  value={offerPrice}
                                  onChange={(e) => setOfferPrice(e.target.value)}
                                  placeholder="e.g. 415,000"
                                  className="w-full rounded-md border border-gray-300 pl-7 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                              </div>
                            </div>

                            <fieldset>
                              <legend className="block text-sm font-medium text-gray-700 mb-2">Letter style</legend>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {offerLetterModes.map((mode) => (
                                  <label
                                    key={mode.id}
                                    className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                                      letterMode === mode.id
                                        ? 'border-purple-500 bg-purple-50 ring-1 ring-purple-500'
                                        : 'border-gray-200 hover:border-purple-300'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name="letterMode"
                                      value={mode.id}
                                      checked={letterMode === mode.id}
                                      onChange={() => setLetterMode(mode.id)}
                                      className="mt-1 accent-purple-600"
                                    />
                                    <span>
                                      <span className="block font-medium text-gray-900">{mode.title}</span>
                                      <span className="block text-sm text-gray-600">{mode.description}</span>
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </fieldset>

                            <div>
                              <label htmlFor="buyerName" className="block text-sm font-medium text-gray-700 mb-1">
                                Your name(s)
                              </label>
                              <input
                                id="buyerName"
                                type="text"
                                value={buyerName}
                                onChange={(e) => setBuyerName(e.target.value)}
                                placeholder="e.g. Sam and Alex Taylor"
                                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                            </div>

                            <div>
                              <label htmlFor="personalNote" className="block text-sm font-medium text-gray-700 mb-1">
                                Anything you&apos;d like to mention
                              </label>
                              <textarea
                                id="personalNote"
                                rows={3}
                                value={personalNote}
                                onChange={(e) => setPersonalNote(e.target.value)}
                                placeholder={letterMode === 'warm'
                                  ? 'e.g. First-time buyers, loved the garden for our dog, mortgage in principle ready'
                                  : 'e.g. Chain-free, mortgage in principle ready, flexible on completion date'}
                                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              />
                              <p className="text-xs text-gray-500 mt-1">The letter only uses what you write here, so add anything that strengthens your offer.</p>
                            </div>

                            {letterError && (
                              <p className="text-sm text-red-600">{letterError}</p>
                            )}

                            <button
                              type="submit"
                              disabled={letterLoading}
                              className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-60"
                            >
                              {letterLoading ? 'Writing…' : offerLetter ? 'Regenerate letter' : 'Generate letter'}
                            </button>

                            {offerLetter && (
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label htmlFor="offerLetter" className="text-sm font-medium text-gray-700">
                                    Your letter <span className="font-normal text-gray-500">(edit before sending)</span>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={handleCopyOfferLetter}
                                    className="text-sm text-purple-700 font-medium hover:underline"
                                  >
                                    {letterCopied ? 'Copied ✓' : 'Copy'}
                                  </button>
                                </div>
                                <textarea
                                  id="offerLetter"
                                  rows={14}
                                  value={offerLetter}
                                  onChange={(e) => setOfferLetter(e.target.value)}
                                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                              </div>
                            )}
                          </form>
                        )}
                      </div>

                      <div className="flex gap-3">
                        <button
                          onClick={() => setActiveStep('viewings')}
                          className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                        >
                          ← Back to Viewings
                        </button>
                        <button
                          onClick={() => setActiveStep('mortgage')}
                          className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                        >
                          Continue to Mortgage Process →
                        </button>
                      </div>
                    </div>
                  )}

                  {activeStep === 'mortgage' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Mortgage Process</h2>

                      <div className="bg-purple-50 p-4 rounded-lg border border-purple-200 mb-6">
                        <h3 className="text-lg font-semibold text-purple-800 mb-2">Securing Your Mortgage</h3>
                        <p className="text-gray-700">
                          Getting a mortgage is a crucial part of buying a property. Let&apos;s guide you through it.
                        </p>
                      </div>

                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-3">💡 Mortgage Tips</h3>
                        <ul className="space-y-3">
                          {mortgageTips.map((tip) => (
                            <li key={tip.title} className="flex gap-3">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-purple-600" aria-hidden="true" />
                              <p className="text-sm text-gray-700">
                                <span className="font-medium text-gray-900">{tip.title}.</span> {tip.detail}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-1">🤝 Mortgage Brokers</h3>
                        <p className="text-sm text-gray-600 mb-4">
                          A broker can compare deals across many lenders and handle the application for you.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {mortgageBrokers.map((broker) => (
                            <a
                              key={broker.name}
                              href={broker.url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 hover:border-purple-400 hover:bg-purple-50 transition-colors"
                            >
                              <span>
                                <span className="block font-medium text-gray-900">{broker.name}</span>
                                <span className="block text-xs text-gray-500">{broker.description}</span>
                              </span>
                              <span className="text-purple-700" aria-hidden="true">↗</span>
                            </a>
                          ))}
                        </div>
                        <p className="text-xs text-gray-500 mt-3">
                          Links open the broker&apos;s own website. Check fees and whether they search the whole market before you commit.
                        </p>
                      </div>

                      <div className="flex gap-3">
                        <button
                          onClick={() => setActiveStep('offer')}
                          className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                        >
                          ← Back to Making an Offer
                        </button>
                        <button
                          onClick={() => setActiveStep('survey')}
                          className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                        >
                          Continue to House Survey →
                        </button>
                      </div>
                    </div>
                  )}

                  {activeStep === 'survey' && (
                    <div>
                      {renderSurveyContent()}

                      <div className="mt-6 flex gap-3">
                        <button
                          onClick={() => setActiveStep('mortgage')}
                          className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                        >
                          ← Back to Mortgage Process
                        </button>
                        <button
                          onClick={() => setActiveStep('legal')}
                          className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                        >
                          Continue to Legal Process →
                        </button>
                      </div>
                    </div>
                  )}

                  {activeStep === 'legal' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Legal Process</h2>

                      <div className="bg-purple-50 p-4 rounded-lg border border-purple-200 mb-6">
                        <h3 className="text-lg font-semibold text-purple-800 mb-2">Conveyancing</h3>
                        <p className="text-gray-700">
                          The legal process involves checks, searches, and paperwork to transfer ownership.
                        </p>
                      </div>

                      <div className="bg-gray-50 p-6 rounded-lg border border-dashed border-gray-300 text-center mb-6">
                        <p className="text-gray-500">Content for Legal Process stage will appear here</p>
                      </div>

                      <div className="flex gap-3">
                        <button
                          onClick={() => setActiveStep('survey')}
                          className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                        >
                          ← Back to House Survey
                        </button>
                        <button
                          onClick={() => setActiveStep('exchange')}
                          className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                        >
                          Continue to Exchange & Completion →
                        </button>
                      </div>
                    </div>
                  )}

                  {activeStep === 'exchange' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Exchange & Completion</h2>

                      <div className="bg-purple-50 p-4 rounded-lg border border-purple-200 mb-6">
                        <h3 className="text-lg font-semibold text-purple-800 mb-2">Final Steps</h3>
                        <p className="text-gray-700">
                          You&apos;re almost there! Exchange contracts and complete the purchase.
                        </p>
                      </div>

                      <div className="bg-gray-50 p-6 rounded-lg border border-dashed border-gray-300 text-center mb-6">
                        <p className="text-gray-500">Content for Exchange & Completion stage will appear here</p>
                      </div>

                      <div className="flex gap-3">
                        <button
                          onClick={() => setActiveStep('legal')}
                          className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                        >
                          ← Back to Legal Process
                        </button>
                        <button
                          onClick={() => setActiveStep('moving')}
                          className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                        >
                          Continue to Moving In →
                        </button>
                      </div>
                    </div>
                  )}

                  {activeStep === 'moving' && (
                    <div>
                      <h2 className="text-2xl font-bold text-gray-900 mb-4">Moving In</h2>

                      <div className="bg-green-50 p-6 rounded-lg border border-green-200 mb-6 text-center">
                        <div className="text-5xl mb-4">🎉</div>
                        <h3 className="text-xl font-semibold text-green-800 mb-2">Congratulations!</h3>
                        <p className="text-gray-700">
                          You&apos;ve completed your property purchase journey. Welcome to your new home!
                        </p>
                      </div>

                      <div className="bg-gray-50 p-6 rounded-lg border border-dashed border-gray-300 text-center mb-6">
                        <p className="text-gray-500">Content for Moving In stage will appear here</p>
                      </div>

                      <div className="flex gap-3 justify-center">
                        <button
                          onClick={() => setActiveStep('exchange')}
                          className="bg-gray-200 text-gray-700 font-medium py-2 px-4 rounded-lg hover:bg-gray-300 transition-colors"
                        >
                          ← Back to Exchange & Completion
                        </button>
                        <button
                          onClick={() => setActiveStep('goals')}
                          className="bg-purple-600 text-white font-medium py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors"
                        >
                          Start New Journey
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="mt-12 text-center">
              <p className="text-gray-600 mb-4">Ready to analyze your survey report?</p>
              <button
                onClick={() => setActiveStep('survey')}
                className="bg-purple-600 text-white font-medium py-3 px-6 rounded-lg hover:bg-purple-700 transition-colors"
              >
                Continue to Upload Survey
              </button>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
} 