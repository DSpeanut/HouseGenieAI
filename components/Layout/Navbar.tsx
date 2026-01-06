import { FC } from "react";
import Link from "next/link";

export const Navbar: FC = () => {
  return (
    <div className="flex h-[50px] sm:h-[60px] border-b border-neutral-300 py-2 px-2 sm:px-8 items-center justify-between">
      <Link href="/" className="font-bold text-3xl flex items-center cursor-pointer">
        <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-violet-300">
          HouseGenie
        </span>
      </Link>
    </div>
  );
};
