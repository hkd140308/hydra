import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Your data in Hydra", description: "What Hydra stores, where it goes, and how to delete it." };

const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-9 font-display text-lg font-semibold text-ink">{children}</h2>;

export default function Privacy() {
  return (
    <main className="h-[100dvh] overflow-y-auto bg-abyss-1 text-ink">
      <div className="mx-auto max-w-2xl px-5 py-12 text-[16px] leading-relaxed text-ink-dim [&_li]:mt-1.5 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
        <Link href="/" className="text-sm text-glow hover:underline">
          Back to Hydra
        </Link>
        <h1 className="mt-6 font-display text-3xl font-semibold text-ink">Your data in Hydra</h1>
        <p className="mt-3">This page describes how the app works today, in plain words. It is not legal advice or a certification.</p>

        <H>What is stored, and where</H>
        <ul>
          <li>On your device: chats, study packs, research, missions, documents, memories and settings.</li>
          <li>In your account, only if you sign in: the same things, so they appear on your other devices. They are kept in a Supabase database where each account can read only its own rows.</li>
          <li>Hydra does not save private chats. They disappear when you close or reload it. The exception is anything you share or open in Canvas yourself, which keeps a copy.</li>
          <li>Signing out removes all of it from that device.</li>
        </ul>

        <H>What is sent to other companies</H>
        <ul>
          <li>Your messages, the memories relevant to them, and voice recordings go to Groq, which runs the AI models. Its own <a className="text-glow underline" href="https://groq.com/privacy-policy">privacy policy</a> covers what happens there.</li>
          <li>Photos of notes go to Groq to be read. PDFs are read on your device, and their text is sent.</li>
          <li>Small website icons beside sources load from Google, which can see which site the icon is for.</li>
          <li>Python runs in your browser and is downloaded from the jsDelivr network the first time.</li>
          <li>Vercel hosts Hydra and handles every request, including your IP address.</li>
        </ul>

        <H>What Hydra does not do</H>
        <ul>
          <li>It has no adverts and no analytics or tracking scripts.</li>
          <li>Its server logs record errors, not your conversations.</li>
        </ul>

        <H>Shared answers</H>
        <p className="mt-2">If you press Share, a copy of that question and answer becomes public to anyone with the link. There is currently no button to take a shared page down.</p>

        <H>Seeing and deleting your data</H>
        <ul>
          <li>Settings has Download my data, which saves everything in one file.</li>
          <li>Settings also has Erase everything, which deletes it from this device and, if you are signed in, from your account.</li>
          <li>Erasing does not remove the sign-in itself (your email address), or answers you already shared.</li>
        </ul>
      </div>
    </main>
  );
}
