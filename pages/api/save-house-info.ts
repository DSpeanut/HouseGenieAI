import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const houseInfo = req.body;
    
    // Send the house info to the Flask backend
    const response = await fetch('http://localhost:8000/save-house-info', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(houseInfo),
    });

    if (!response.ok) {
      throw new Error('Failed to save house information');
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (error) {
    console.error('Save house info API route error:', error);
    return res.status(500).json({ 
      error: error instanceof Error ? error.message : 'Failed to save house information' 
    });
  }
} 