import { useState } from "react";
import { ShieldCheck } from "lucide-react";

function LargeTrainIllustration() {
  return (
    <svg
      viewBox="0 0 760 360"
      className="w-full h-[clamp(190px,36vh,360px)] max-w-none drop-shadow-2xl select-none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Indian Railways Express Train Illustration"
    >
      <defs>
        <linearGradient id="trainBody2" x1="60" y1="85" x2="660" y2="260" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id="orangeStripe2" x1="60" y1="175" x2="680" y2="215" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6A00" />
          <stop offset="100%" stopColor="#FF8A1F" />
        </linearGradient>
        <linearGradient id="noseGrad2" x1="120" y1="95" x2="290" y2="250" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0B1B3A" />
          <stop offset="100%" stopColor="#1E3A70" />
        </linearGradient>
        <linearGradient id="swooshGrad" x1="140" y1="30" x2="760" y2="320" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6A00" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FF8A1F" stopOpacity="0.48" />
        </linearGradient>
      </defs>

      {/* Big Orange Swoosh Behind Train */}
      <path
        d="M120 265C220 120 430 45 760 55V305C560 320 270 315 120 265Z"
        fill="url(#swooshGrad)"
      />
      <path
        d="M210 285C325 180 515 115 760 125"
        stroke="#FF6A00"
        strokeOpacity="0.35"
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Signal Post on Left-Foreground */}
      <rect x="64" y="34" width="11" height="256" rx="5.5" fill="#0B1B3A" />
      <rect x="47" y="42" width="45" height="92" rx="18" fill="#11244B" stroke="#FFFFFF" strokeWidth="3" />
      <circle cx="69.5" cy="65" r="14" fill="#EF4444" fillOpacity="0.32" className="animate-signal-red" />
      <circle cx="69.5" cy="65" r="9.5" fill="#EF4444" className="animate-signal-red" />
      <circle cx="69.5" cy="88" r="9.5" fill="#F59E0B" opacity="0.22" />
      <circle cx="69.5" cy="111" r="14" fill="#22C55E" fillOpacity="0.32" className="animate-signal-green" />
      <circle cx="69.5" cy="111" r="9.5" fill="#22C55E" className="animate-signal-green" />
      {/* Signal ladder ticks */}
      <line x1="60" y1="158" x2="79" y2="158" stroke="#0B1B3A" strokeWidth="3" strokeLinecap="round" />
      <line x1="60" y1="184" x2="79" y2="184" stroke="#0B1B3A" strokeWidth="3" strokeLinecap="round" />
      <line x1="60" y1="210" x2="79" y2="210" stroke="#0B1B3A" strokeWidth="3" strokeLinecap="round" />

      {/* Track Bed & Rails bleeding off right edge */}
      <ellipse cx="445" cy="298" rx="345" ry="20" fill="#0B1B3A" fillOpacity="0.14" />
      <rect x="20" y="284" width="740" height="10" rx="5" fill="#0B1B3A" fillOpacity="0.88" />
      <rect x="35" y="294" width="725" height="5" rx="2.5" fill="#FF6A00" fillOpacity="0.7" />

      {/* Moving Express Train Facing Left, animating continuously right-to-left */}
      <g className="animate-train-rtl-svg">
        {/* Headlight beam */}
        <polygon points="118,212 10,192 10,242 118,224" fill="#FDE047" fillOpacity="0.18" />

        {/* Aerodynamic Express Train Body */}
        <path
          d="M760 96H286C222 96 144 134 106 192C92 214 98 250 128 256H760V96Z"
          fill="url(#trainBody2)"
          stroke="#0B1B3A"
          strokeWidth="4"
        />

        {/* Roof & Pantograph */}
        <rect x="305" y="84" width="455" height="13" rx="6.5" fill="#0B1B3A" />
        <path d="M510 84L486 52L458 84" stroke="#FF6A00" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="464" y1="52" x2="508" y2="52" stroke="#0B1B3A" strokeWidth="4.5" strokeLinecap="round" />

        {/* Vibrant Orange Stripe Along Body */}
        <path
          d="M114 196H760V226H118C108 220 107 206 114 196Z"
          fill="url(#orangeStripe2)"
        />

        {/* Sleek Nose Cone */}
        <path
          d="M286 98C226 98 148 136 110 194C100 209 104 234 122 242H260L286 98Z"
          fill="url(#noseGrad2)"
        />
        {/* Cab Windshield */}
        <path
          d="M266 115C226 118 175 144 143 184H253L266 115Z"
          fill="#38BDF8"
          fillOpacity="0.86"
        />
        {/* Twin Headlights */}
        <ellipse cx="127" cy="218" rx="11" ry="7" fill="#FDE047" />
        <circle cx="155" cy="222" r="5" fill="#FFFBEB" />

        {/* Coach Windows */}
        {[300, 380, 460, 540, 620, 700].map((x) => (
          <g key={x}>
            <rect x={x} y="124" width="60" height="46" rx="11" fill="#0B1B3A" />
            <rect x={x + 6} y="130" width="48" height="15" rx="5" fill="#93C5FD" fillOpacity="0.45" />
          </g>
        ))}

        {/* Bogies & Wheels */}
        <rect x="200" y="256" width="136" height="16" rx="8" fill="#0B1B3A" />
        <circle cx="230" cy="274" r="14" fill="#1E293B" stroke="#94A3B8" strokeWidth="4" />
        <circle cx="306" cy="274" r="14" fill="#1E293B" stroke="#94A3B8" strokeWidth="4" />

        <rect x="490" y="256" width="144" height="16" rx="8" fill="#0B1B3A" />
        <circle cx="524" cy="274" r="14" fill="#1E293B" stroke="#94A3B8" strokeWidth="4" />
        <circle cx="600" cy="274" r="14" fill="#1E293B" stroke="#94A3B8" strokeWidth="4" />
      </g>
    </svg>
  );
}

export default function HeroSection() {
  const [imgError, setImgError] = useState(false);

  return (
    <section
      id="top"
      className="no-print relative overflow-hidden pt-6 pb-20 sm:pb-24"
    >
      {/* Large soft orange swoosh ambient glow */}
      <div className="pointer-events-none absolute -top-24 -right-16 h-[380px] w-[420px] rounded-full bg-gradient-to-br from-[#FF6A00]/20 to-[#FF8A1F]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-24 h-[240px] w-[240px] rounded-full bg-[#FF8A1F]/10 blur-3xl" />

      <div className="relative w-full px-4 sm:px-8 lg:px-12 grid grid-cols-1 md:grid-cols-12 items-center gap-4 lg:gap-8">
        {/* Left Hero Typography */}
        <div className="md:col-span-6 lg:col-span-6 space-y-[clamp(0.5rem,1.4vh,1.1rem)] z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/90 dark:bg-[#111827]/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F97316] shadow-sm border border-orange-100 dark:border-white/10">
            <ShieldCheck className="h-3.5 w-3.5" />
            G&amp;SR Forensic Verification Engine
          </div>

          <h1 className="text-[clamp(1.85rem,3.6vw,3.85rem)] font-extrabold tracking-tight leading-[1.06] text-[#0F172A] dark:text-[#F8FAFC]">
            Audit Every Minute.
            <span className="block orange-text-gradient mt-0.5">Cite Every Rule.</span>
          </h1>

          {/* Sub row with orange dot separators */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[clamp(0.8rem,1.1vw,1rem)] font-semibold text-slate-600 dark:text-slate-300">
            <span>Evidence-Backed</span>
            <span className="h-2 w-2 rounded-full bg-[#F97316]" />
            <span>Fast</span>
            <span className="h-2 w-2 rounded-full bg-[#F97316]" />
            <span>Traceable</span>
          </div>

          <p className="text-[clamp(0.85rem,1.15vw,1.05rem)] italic font-medium text-slate-500 dark:text-slate-400">
            The AI Third Umpire for Indian Railways
          </p>
        </div>

        {/* Right Hero Visual: NO card, bleeds off right edge with big orange swoosh */}
        <div className="md:col-span-6 lg:col-span-6 relative flex items-center justify-end overflow-visible">
          <div className="relative w-[112%] sm:w-[115%] md:w-[122%] -mr-4 sm:-mr-8 lg:-mr-12 translate-x-2 md:translate-x-6">
            {!imgError ? (
              <div className="relative flex justify-end items-center overflow-hidden">
                <div className="pointer-events-none absolute inset-y-4 right-0 w-[92%] rounded-l-full bg-gradient-to-l from-[#FF6A00]/25 via-[#FF8A1F]/15 to-transparent blur-xl" />
                <img
                  src="/hero-train.png"
                  alt="Indian Railways train"
                  onError={() => setImgError(true)}
                  className="animate-train-rtl-img relative w-full h-[clamp(190px,36vh,360px)] object-contain object-right drop-shadow-2xl"
                />
              </div>
            ) : (
              <LargeTrainIllustration />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
