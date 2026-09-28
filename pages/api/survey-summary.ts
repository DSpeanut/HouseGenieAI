import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Summarise the uploaded survey report with the Flask backend (can take a minute for long reports)
    const response = await fetch('http://localhost:8000/survey-summary', { method: 'POST' });
    const data = await response.json();

    return res.status(response.status).json(data);
  } catch (error) {
    console.error('Survey summary API route error:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to analyse survey report'
    });
  }
}
