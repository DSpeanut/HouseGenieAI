import { useState, useRef, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Navbar } from '@/components/Layout/Navbar';
import { Footer } from '@/components/Layout/Footer';
import { Chat } from '@/components/Chat/Chat';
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

type MarketSummaryResult = {
  postcode: string;
  search_radius: number;
  total_on_market: number;
  all_listings: PriceSummary;
  matching_listings: PriceSummary;
};

// Pull a UK postcode (e.g. "BR1 5NL") out of a free-text address
const extractPostcode = (address: string) => {
  const match = address.toUpperCase().match(/\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/);
  return match ? `${match[1]} ${match[2]}` : '';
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

// Rule-based offer advice from local supply, asking prices and the buyer's budget
const buildOfferStrategy = (totalOnMarket: number, prices: PriceSummary, budget: number | null): string[] => {
  const tips: string[] = [];

  if (totalOnMarket >= 30) {
    tips.push(`With ${totalOnMarket} homes for sale nearby, buyers have plenty of choice, which puts you in a good position to negotiate — opening 5–10% below the asking price is reasonable.`);
  } else if (totalOnMarket >= 10) {
    tips.push(`With ${totalOnMarket} homes for sale nearby, supply is moderate, so an opening offer around 3–5% below the asking price is a sensible starting point.`);
  } else {
    tips.push(`Only ${totalOnMarket} homes are for sale nearby, so sellers have the upper hand — expect to offer close to the asking price and be ready to move quickly.`);
  }

  if (prices.average_price !== null) {
    tips.push(`If the asking price is above the local average of ${formatGBP(prices.average_price)}, point to cheaper comparable listings to justify a lower offer; if it's below, it may already be keenly priced and a small discount is more realistic.`);
  }

  if (budget !== null && prices.average_price !== null) {
    if (budget < prices.average_price) {
      tips.push(`Your budget of ${formatGBP(budget)} is below the local average, so there's little room to go higher — stick to your limit, even if that means walking away.`);
    } else {
      tips.push(`Your budget of ${formatGBP(budget)} gives you headroom, but set a walk-away price before you offer and never reveal your maximum to the agent.`);
    }
  }

  tips.push('Leave room below your ceiling for one or two counter-offers, and back your offer with a mortgage in principle to show the seller you can proceed.');

  return tips;
};

type OfferLetterMode = 'warm' | 'professional';

const offerLetterModes: { id: OfferLetterMode; title: string; description: string }[] = [
  { id: 'warm', title: 'Warm & personal', description: 'A friendly letter with a personal touch about why you love the home' },
  { id: 'professional', title: 'Keep it professional', description: 'A concise, businesslike letter focused on your offer' }
];

type PropertyGoal = {
  budget: string;
  bedrooms: string;
  houseType: 'house' | 'flat' | '';
};

export default function PurchaseJourney() {
  const router = useRouter();
  const [activeStep, setActiveStep] = useState('goals');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [propertyGoal, setPropertyGoal] = useState<PropertyGoal>({
    budget: '',
    bedrooms: '',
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

  const [offerPrice, setOfferPrice] = useState('');
  const [letterMode, setLetterMode] = useState<OfferLetterMode>('warm');
  const [buyerName, setBuyerName] = useState('');
  const [personalNote, setPersonalNote] = useState('');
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
      const response = await fetch(`/api/market-summary?${params.toString()}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch market data');
      }

      setSniperResult(data);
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
      setMessages([
        {
          role: "assistant",
          content: `I've analyzed your survey report. What would you like to know about it?`
        }
      ]);
      
      // Set active step to survey for context
      setActiveStep('survey');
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
    setMessages([
      {
        role: "assistant",
        content: `I've analyzed your survey report. What would you like to know about it?`
      }
    ]);
  };

  // Add scrollToBottom function
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  
  // Add effect to scroll down when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Render upload interface or chat based on upload status
  const renderSurveyContent = () => {
    if (uploadSuccess) {
      return (
        <div>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Survey Analysis</h2>
          <p className="text-gray-700 mb-4">
            Your survey report has been uploaded successfully. You can now ask questions about it.
          </p>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 max-h-[500px] overflow-y-auto">
            <Chat
              messages={messages}
              loading={loading}
              onSend={handleSend}
              onReset={handleReset}
            />
            <div ref={messagesEndRef} />
          </div>
        </div>
      );
    }
    
    return (
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-4">House Survey</h2>
        <p className="text-gray-700 mb-6">
          A house survey is a detailed inspection of a property&apos;s condition. It helps identify any issues that might affect the property&apos;s value or require future repair.
        </p>
        
        <div className="space-y-6">
          <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
            <h3 className="text-lg font-semibold text-purple-800 mb-2">Why it&apos;s important</h3>
            <p className="text-gray-700">
              A thorough survey helps you avoid unexpected costs and negotiate a better price if issues are found.
            </p>
          </div>
          
          <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
            <h3 className="text-lg font-semibold text-purple-800 mb-2">Upload your survey report</h3>
            <p className="text-gray-700 mb-4">
              Upload your survey report to get instant analysis and cost estimates for potential repairs.
            </p>
            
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
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                House Type <span className="text-red-600">*</span>
                              </label>
                              <div className="grid grid-cols-2 gap-3">
                                <button
                                  type="button"
                                  onClick={() => setPropertyGoal({ ...propertyGoal, houseType: 'house' })}
                                  className={`py-3 px-4 rounded-lg border-2 font-medium transition-colors ${
                                    propertyGoal.houseType === 'house'
                                      ? 'border-purple-600 bg-purple-50 text-purple-700'
                                      : 'border-gray-200 text-gray-700 hover:border-purple-300'
                                  }`}
                                >
                                  🏠 House
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPropertyGoal({ ...propertyGoal, houseType: 'flat' })}
                                  className={`py-3 px-4 rounded-lg border-2 font-medium transition-colors ${
                                    propertyGoal.houseType === 'flat'
                                      ? 'border-purple-600 bg-purple-50 text-purple-700'
                                      : 'border-gray-200 text-gray-700 hover:border-purple-300'
                                  }`}
                                >
                                  🏢 Flat / Apartment
                                </button>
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
                            <div className="grid grid-cols-3 gap-4">
                              <div className="text-center p-3 bg-gray-50 rounded-lg">
                                <p className="text-sm text-gray-500">Budget</p>
                                <p className="text-lg font-semibold text-gray-900">£{propertyGoal.budget}</p>
                              </div>
                              <div className="text-center p-3 bg-gray-50 rounded-lg">
                                <p className="text-sm text-gray-500">Bedrooms</p>
                                <p className="text-lg font-semibold text-gray-900">{propertyGoal.bedrooms}</p>
                              </div>
                              <div className="text-center p-3 bg-gray-50 rounded-lg">
                                <p className="text-sm text-gray-500">Type</p>
                                <p className="text-lg font-semibold text-gray-900">{propertyGoal.houseType === 'house' ? 'House' : 'Flat'}</p>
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
                          <h3 className="text-lg font-semibold text-purple-800 mb-2">Average Asking Price</h3>
                          <p className="text-gray-700 mb-4">
                            {propertyGoal.bedrooms || propertyGoal.houseType ? (
                              <>
                                Average Rightmove asking price near a postcode for{' '}
                                <span className="font-medium">
                                  {[
                                    propertyGoal.bedrooms && `${propertyGoal.bedrooms} bed`,
                                    propertyGoal.houseType
                                  ].filter(Boolean).join(' ')}
                                </span>{' '}
                                properties, based on your goals.
                              </>
                            ) : (
                              <>
                                Average Rightmove asking price near a postcode. Set your goals first to match your bedrooms and house type.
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

                            {sniperResult && (
                              <div className="mt-4">
                                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                                  <p className="text-sm text-gray-500">Homes for sale nearby</p>
                                  <p className="text-3xl font-bold text-purple-700">{sniperResult.total_on_market}</p>
                                  {sniperResult.all_listings.average_price !== null && (
                                    <p className="text-sm text-gray-600 mt-1">
                                      Average asking {formatGBP(sniperResult.all_listings.average_price)}
                                      {' · '}
                                      Range {formatGBP(sniperResult.all_listings.min_price as number)} – {formatGBP(sniperResult.all_listings.max_price as number)}
                                    </p>
                                  )}
                                  <p className="text-xs text-gray-500 mt-2">
                                    Rightmove listings within {sniperResult.search_radius} miles of {sniperResult.postcode}.
                                  </p>
                                </div>

                                <div className="mt-4">
                                  <h4 className="text-sm font-semibold text-gray-900 mb-1">Offer strategy</h4>
                                  <p className="text-sm text-gray-700 leading-relaxed">
                                    {buildOfferStrategy(
                                      sniperResult.total_on_market,
                                      sniperResult.all_listings,
                                      parseBudget(propertyGoal.budget)
                                    ).join(' ')}
                                  </p>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-1">✉️ Create an offer letter</h3>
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

                      <div className="bg-gray-50 p-6 rounded-lg border border-dashed border-gray-300 text-center mb-6">
                        <p className="text-gray-500">Content for Mortgage Process stage will appear here</p>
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