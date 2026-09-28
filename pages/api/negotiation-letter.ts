import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Generate the negotiation letter with the Flask backend
    const response = await fetch('http://localhost:8000/negotiation-letter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req.body),
    });
    const data = await response.json();

    return res.status(response.status).json(data);
  } catch (error) {
    console.error('Negotiation letter API route error:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to generate negotiation letter'
    });
  }
}
