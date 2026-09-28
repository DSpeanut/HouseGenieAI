import { Message } from "@/types";
import { FC, useEffect, useRef } from "react";
import { ChatInput } from "./ChatInput";
import { ChatLoader } from "./ChatLoader";

interface Props {
  title: string;
  messages: Message[];
  loading: boolean;
  suggestions?: string[];
  onSend: (message: Message) => void;
  onReset: () => void;
  className?: string;
}

// A compact chat that scrolls inside its own box, for use in a side panel
export const ChatPanel: FC<Props> = ({ title, messages, loading, suggestions = [], onSend, onReset, className = "" }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view without scrolling the whole page
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading]);

  const showSuggestions = !loading && messages.filter((m) => m.role === "user").length === 0;

  return (
    <div className={`flex flex-col bg-white rounded-lg shadow-sm border border-gray-200 ${className}`}>
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-200">
        <h3 className="font-semibold text-gray-900">{title}</h3>
        <button
          type="button"
          onClick={onReset}
          className="text-xs text-gray-500 hover:text-purple-700"
        >
          Clear chat
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {messages.map((message, index) => (
          <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`rounded-2xl px-3 py-2 text-sm max-w-[88%] whitespace-pre-wrap ${
                message.role === "user" ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-800"
              }`}
              style={{ overflowWrap: "anywhere" }}
            >
              {message.content}
            </div>
          </div>
        ))}

        {loading && <ChatLoader />}

        {showSuggestions && suggestions.length > 0 && (
          <div className="pt-2 space-y-2">
            <p className="text-xs text-gray-500">Try asking:</p>
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onSend({ role: "user", content: suggestion })}
                className="block w-full text-left text-sm rounded-lg border border-purple-200 px-3 py-2 text-purple-800 hover:bg-purple-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-gray-200 p-3">
        <ChatInput onSend={onSend} />
      </div>
    </div>
  );
};
