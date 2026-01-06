import { useState, useRef } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { Navbar } from '@/components/Layout/Navbar';
import { Footer } from '@/components/Layout/Footer';

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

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
      router.push('/house-info');
    } catch (error) {
      console.error('Upload error:', error);
      alert(error instanceof Error ? error.message : 'Failed to upload file. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <Head>
        <title>Upload PDF - SurveyAI</title>
        <meta name="description" content="Upload your PDF for analysis" />
      </Head>

      <div className="flex flex-col h-screen">
        <Navbar />
        
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 bg-white rounded-lg shadow-lg">
            <h1 className="text-2xl font-bold text-center mb-6">Upload PDF</h1>
            
            <form onSubmit={handleUpload} className="space-y-4">
              <div 
                className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-blue-500"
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
                    : 'bg-blue-500 hover:bg-blue-600'
                }`}
              >
                {uploading ? 'Uploading...' : 'Upload and Continue'}
              </button>
            </form>
          </div>
        </div>

        <Footer />
      </div>
    </>
  );
} 