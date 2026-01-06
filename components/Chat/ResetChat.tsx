import { FC } from "react";

interface Props {
  onReset: () => void;
}

export const ResetChat: FC<Props> = ({ onReset }) => {
  return (
    <div className="flex flex-row items-center">
      <button
        className="text-sm sm:text-base text-purple-600 font-semibold rounded-lg px-4 py-2 bg-white border-2 border-purple-600 hover:bg-purple-50 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors"
        onClick={() => onReset()}
      >
        Reset
      </button>
    </div>
  );
};
;