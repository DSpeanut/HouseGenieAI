import { Message } from "@/types";

export const config = {
  runtime: "edge"
};

const handler = async (req: Request): Promise<Response> => {
  try {
    const { messages } = (await req.json()) as {
      messages: Message[];
    };

    // Forward the request to the Flask backend
    const response = await fetch('http://localhost:8000/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        question: messages[messages.length - 1].content,
        // Earlier turns, so follow-up questions like "how much would that cost?" make sense
        history: messages.slice(0, -1),
      }),
    });

    if (!response.ok) {
      throw new Error(`Flask backend error: ${response.status}`);
    }

    // Get the response from Flask
    const data = await response.json();

    // Return the response as a stream to match the expected format
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(data.response));
        controller.close();
      }
    });

    return new Response(stream);
  } catch (error: any) {
    console.error('Chat API error:', error);
    return new Response(JSON.stringify({ error: error.message }), { 
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      } 
    });
  }
};

export default handler;
