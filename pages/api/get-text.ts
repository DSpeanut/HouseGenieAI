import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    console.log('Fetching text from backend...');
    const response = await fetch('http://localhost:8000/get-text');
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('Backend error:', errorData);
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    console.log('Received from backend:', data);
    return res.status(200).json(data);
  } catch (error) {
    console.error('Get text API route error:', error);
    return res.status(500).json({ 
      error: error instanceof Error ? error.message : 'Failed to get text' 
    });
  }
} 