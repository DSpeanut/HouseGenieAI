import type { NextApiRequest, NextApiResponse } from 'next';
import formidable from 'formidable';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const form = formidable({});
    const [fields, files] = await new Promise<[formidable.Fields, formidable.Files]>((resolve, reject) => {
      form.parse(req, (err, fields, files) => {
        if (err) reject(err);
        resolve([fields, files]);
      });
    });

    const file = files.pdf?.[0] || files.pdf;
    if (!file) {
      return res.status(400).json({ error: 'No PDF file uploaded' });
    }

    // Create form data with the file
    const formData = new FormData();
    const fileStream = fs.createReadStream(file.filepath);
    const chunks: Buffer[] = [];

    // Read the file into a buffer
    for await (const chunk of fileStream) {
      chunks.push(Buffer.from(chunk));
    }
    const fileBuffer = Buffer.concat(chunks);

    // Create a Blob from the buffer
    const blob = new Blob([fileBuffer], { type: 'application/pdf' });
    formData.append('pdf', blob, file.originalFilename || 'document.pdf');

    // Forward to Flask backend
    const response = await fetch('http://localhost:8000/upload', {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || `HTTP error! status: ${response.status}`);
    }

    // Clean up the temporary file
    fs.unlink(file.filepath, (err) => {
      if (err) console.error('Error deleting temporary file:', err);
    });

    return res.status(200).json(data);
  } catch (error) {
    console.error('Upload API route error:', error);
    return res.status(500).json({ 
      error: error instanceof Error ? error.message : 'Failed to upload file' 
    });
  }
} 