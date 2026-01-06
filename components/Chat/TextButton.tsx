import { FC, useState } from "react";

interface Props {
  onTextReceived: (text: string) => void;
}

export const TextButton: FC<Props> = ({ onTextReceived }) => {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    try {
      console.log('Total Cost button clicked');
      setLoading(true);
      const response = await fetch('/api/get-text');
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Error response:', errorData);
        throw new Error('Failed to fetch text');
      }

      const data = await response.json();
      console.log('Received data:', data);
      onTextReceived(data.greeting);
    } catch (error) {
      console.error('Error fetching text:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className="text-sm sm:text-base text-purple-600 font-semibold rounded-lg px-4 py-2 bg-white border-2 border-purple-600 hover:bg-purple-50 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors"
    >
      {loading ? 'Loading...' : 'Total Cost'}
    </button>
  );
}; 