import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { postcode, bedrooms, bathrooms, type, property_id } = req.query;
    const params = new URLSearchParams();
    if (typeof postcode === 'string') params.set('postcode', postcode);
    if (typeof bedrooms === 'string' && bedrooms) params.set('bedrooms', bedrooms);
    if (typeof bathrooms === 'string' && bathrooms) params.set('bathrooms', bathrooms);
    if (typeof type === 'string' && type) params.set('type', type);
    if (typeof property_id === 'string' && property_id) params.set('property_id', property_id);

    // Fetch listings count and asking prices from the Flask backend
    const response = await fetch(`http://localhost:8000/market-summary?${params.toString()}`);
    const data = await response.json();

    return res.status(response.status).json(data);
  } catch (error) {
    console.error('Market summary API route error:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch market summary'
    });
  }
}
