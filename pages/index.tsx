import { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Navbar } from '@/components/Layout/Navbar';
import { Footer } from '@/components/Layout/Footer';

export default function Home() {
  const router = useRouter();

  return (
    <>
      <Head>
        <title>SurveyAI - Smart House Survey Analysis</title>
        <meta
          name="description"
          content="Upload your house survey report and get instant, AI-powered analysis and insights."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="flex flex-col min-h-screen">
        <Navbar />

        <main className="flex-grow">
          {/* Hero Section */}
          <div className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
              <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight mb-4">
                Analyze Your House Survey with AI
              </h1>
              <p className="text-lg sm:text-xl md:text-2xl mb-8 text-purple-100">
                Get instant insights and cost estimates from your house survey report
              </p>
              <button
                onClick={() => router.push('/journey-selection')}
                className="bg-white text-purple-600 px-8 py-3 rounded-lg text-lg font-semibold hover:bg-purple-50 transition-colors"
              >
                Start Analysis
              </button>
            </div>
          </div>

          {/* Features Section */}
          <div className="py-16 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-12">
                <h2 className="text-3xl font-bold text-gray-900">How It Works</h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Step 1 */}
                <div className="text-center p-6">
                  <div className="bg-purple-100 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-purple-600 text-xl font-bold">1</span>
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">Upload Survey</h3>
                  <p className="text-gray-600">Upload your house survey report in PDF format</p>
                </div>

                {/* Step 2 */}
                <div className="text-center p-6">
                  <div className="bg-purple-100 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-purple-600 text-xl font-bold">2</span>
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">Enter Details</h3>
                  <p className="text-gray-600">Provide basic information about your property</p>
                </div>

                {/* Step 3 */}
                <div className="text-center p-6">
                  <div className="bg-purple-100 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-purple-600 text-xl font-bold">3</span>
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">Get Insights</h3>
                  <p className="text-gray-600">Receive detailed analysis and cost estimates</p>
                </div>
              </div>
            </div>
          </div>

          {/* Benefits Section */}
          <div className="py-16 bg-gray-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-12">
                <h2 className="text-3xl font-bold text-gray-900">Why Use SurveyAI?</h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                {/* Benefit 1 */}
                <div className="bg-white p-6 rounded-lg shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Instant Analysis</h3>
                  <p className="text-gray-600">Get immediate insights from your survey report</p>
                </div>

                {/* Benefit 2 */}
                <div className="bg-white p-6 rounded-lg shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Cost Estimates</h3>
                  <p className="text-gray-600">Understand potential repair and maintenance costs</p>
                </div>

                {/* Benefit 3 */}
                <div className="bg-white p-6 rounded-lg shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">AI-Powered</h3>
                  <p className="text-gray-600">Advanced AI technology for accurate assessments</p>
                </div>

                {/* Benefit 4 */}
                <div className="bg-white p-6 rounded-lg shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Easy to Use</h3>
                  <p className="text-gray-600">Simple process with clear, actionable insights</p>
                </div>
              </div>
            </div>
          </div>

          {/* CTA Section */}
          <div className="bg-purple-600 text-white py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
              <h2 className="text-3xl font-bold mb-4">Ready to Analyze Your Survey?</h2>
              <p className="text-xl mb-8">Get started in minutes with our easy-to-use platform</p>
              <button
                onClick={() => router.push('/journey-selection')}
                className="bg-white text-purple-600 px-8 py-3 rounded-lg text-lg font-semibold hover:bg-purple-50 transition-colors"
              >
                Start Now
              </button>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}
