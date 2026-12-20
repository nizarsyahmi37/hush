import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Martian_Mono } from "next/font/google";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { WalletButton } from "@/components/WalletButton";
import { TickerStrip } from "@/components/market/TickerStrip";

const martian = Martian_Mono({ subsets: ["latin"], variable: "--font-martian", display: "swap", axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Hush: paper trading with hidden orders",
  description: "Learn to trade stocks with pretend money. Hidden orders, matched once a second on a MagicBlock private rollup on Solana devnet.",
};

export const viewport: Viewport = { themeColor: "#f6f7eb" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={martian.variable}>
      <body>
        <Providers>
          <TickerStrip />
          <div className="mx-auto flex min-h-dvh max-w-[74rem] flex-col px-5 sm:px-8">
            <header className="flex items-center justify-between pt-5 pb-2">
              <Link href="/" className="group flex items-center gap-3" aria-label="Hush, home">
                <span className="wide inline-flex h-9 items-center justify-center rounded-[10px] border-2 border-khaki bg-fern px-2.5 text-base font-extrabold shadow-[0_3px_0_var(--color-khaki)] transition-transform duration-200 group-hover:-rotate-3">hush<span className="text-ivory">.</span></span>
                <span className="hint hidden transition-colors group-hover:text-khaki sm:inline">paper trading with hidden orders</span>
              </Link>
              <WalletButton />
            </header>
            <main className="flex-1 pt-6 pb-24">{children}</main>
            <footer className="hint flex flex-wrap items-center justify-between gap-4 pb-10">
              <span>Test money on Solana devnet. Nothing here is real.</span>
              <span className="flex gap-6">
                <Link href="/#how" className="hover:text-khaki">how to play</Link>
                <Link href="/operator" className="hover:text-khaki">operator</Link>
              </span>
            </footer>
          </div>
        </Providers>
      </body>
    </html>
  );
}
