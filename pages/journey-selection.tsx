import { useRouter } from 'next/router';
import Head from 'next/head';
import { Navbar } from '@/components/Layout/Navbar';
import { Footer } from '@/components/Layout/Footer';

export default function JourneySelection() {
  const router = useRouter();

  const handleJustStarted = () => {
    // Redirect to purchase journey page for users just starting their journey
    router.push('/purchase-journey');
  };

  const handleMiddleJourney = () => {
    // Redirect to house-info for users in the middle of their journey
    router.push('/house-info');
  };

  return (
    <>
      <Head>
        <title>Select Your Journey - SurveyAI</title>
        <meta
          name="description"
          content="Select your house buying journey stage"
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="flex flex-col min-h-screen">
        <Navbar />

        <main className="flex-grow flex items-center justify-center bg-gray-50">
          <div className="max-w-4xl w-full mx-auto px-4 py-16 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 mb-4">
                Where are you in your house buying journey?
              </h1>
              <p className="text-xl text-gray-600">
                Select the option that best describes your current situation
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto">
              {/* Just started option */}
              <div 
                onClick={handleJustStarted}
                className="bg-white p-8 rounded-xl shadow-md border-2 border-transparent hover:border-purple-500 transition-all cursor-pointer flex flex-col items-center text-center h-full"
              >
                <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mb-6">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-10 h-10 text-purple-600">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21v-8.25M15.75 21v-8.25M8.25 21v-8.25M3 9l9-6 9 6m-1.5 12V10.332A48.36 48.36 0 0012 9.75c-2.551 0-5.056.2-7.5.582V21M3 21h18M12 6.75h.008v.008H12V6.75z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-gray-900 mb-3">I just started house searching!</h2>
                <p className="text-gray-600 mb-6">I&apos;m in the early stages of looking for a property and want to understand what to look for in a survey.</p>
                <div className="mt-auto">
                  <button className="bg-purple-600 text-white font-medium py-3 px-6 rounded-lg hover:bg-purple-700 transition-colors">
                    Start here
                  </button>
                </div>
              </div>

              {/* Middle of journey option */}
              <div 
                onClick={handleMiddleJourney}
                className="bg-white p-8 rounded-xl shadow-md border-2 border-transparent hover:border-purple-500 transition-all cursor-pointer flex flex-col items-center text-center h-full"
              >
                <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mb-6">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-10 h-10 text-purple-600">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-gray-900 mb-3">I&apos;m already in the middle of journey</h2>
                <p className="text-gray-600 mb-6">I have a survey report and want to analyze it for issues and understand potential costs.</p>
                <div className="mt-auto">
                  <button className="bg-purple-600 text-white font-medium py-3 px-6 rounded-lg hover:bg-purple-700 transition-colors">
                    Continue here
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
} 