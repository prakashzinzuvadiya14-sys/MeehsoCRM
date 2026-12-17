import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Database,
  FileSpreadsheet,
  Layers,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  buildWhatsappQuoteUrl,
  validateQuoteRequest,
  WHATSAPP_DISPLAY_NUMBER,
  type QuoteRequestInput,
} from '../utils/quoteWhatsapp';

interface LandingPageProps {
  isAuthenticated: boolean;
  isAuthorized: boolean;
  userEmail?: string | null;
  isSigningIn: boolean;
  authError: string | null;
  onGoogleSignIn: () => void;
  onOpenCrm: () => void;
  onSignOut: () => void;
}

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.5-2.2 3.2l3.4 2.6c2-1.8 2.5-4.6 2.5-8.1z"
      />
      <path
        fill="#FBBC05"
        d="M6 14.1c-.2-.6-.4-1.4-.4-2.1s.1-1.5.4-2.1L2.6 7.3C1.9 8.7 1.5 10.3 1.5 12s.4 3.3 1.1 4.7L6 14.1z"
      />
      <path
        fill="#34A853"
        d="M12 21.5c2.6 0 4.8-.9 6.5-2.4l-3.4-2.6c-.9.6-2 .9-3.1.9-2.4 0-4.5-1.6-5.2-3.8l-3.4 2.6c1.6 3.2 4.9 5.3 8.6 5.3z"
      />
    </svg>
  );
}

interface ResilientImageProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
  eager?: boolean;
}

function ResilientImage({
  src,
  alt,
  fallbackTitle,
  className = '',
  eager = false,
}: ResilientImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-slate-100 via-rose-50/40 to-slate-200 flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <PackageCheck className="w-8 h-8 text-[#8B1E5C] mb-2" aria-hidden="true" />
        <span className="text-xs font-semibold text-slate-700">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setHasError(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}

const SELLER_STRUGGLES_SOLVED = [
  {
    icon: TrendingUp,
    kicker: 'Actual Profit Clarity',
    title: 'Built for Meesho Sellers Struggling to Calculate Real Profit',
    description:
      'Seeing daily orders rise does not guarantee profit. MeeshoLedger automatically subtracts reverse shipping, RTO losses, Ads spend (with 18% GST), platform recoveries, and your per-SKU cost (COGS) from bank settlements so you know exact profit.',
  },
  {
    icon: Award,
    kicker: 'Winning vs Loss Catalogs',
    title: 'Spot Which Catalog Is a Winning Catalog and Which Drains Cash',
    description:
      'Group performance by Catalog ID and SKU to compare delivered order rate against Customer Return and RTO ratios. Double down on high-margin winning catalogs and pause SKUs whose return shipping erodes your margin.',
  },
  {
    icon: MapPin,
    kicker: 'State-Wise Demand & Returns',
    title: 'See Which States Drive Order Growth and Which Drive Returns',
    description:
      'Extract Customer State directly from your Meesho order sheets to uncover top-performing regions alongside states generating elevated Customer Returns or RTOs—helping you sharpen ad targeting and stock planning.',
  },
  {
    icon: Layers,
    kicker: 'Zero-Duplicate Time Trends',
    title: 'Day, Week, Month & Custom Growth With Full Database Backup',
    description:
      'Switch effortlessly between daily, weekly, monthly, and custom date comparisons. Every unique Sub Order, settlement entry, ad invoice, and SKU unit cost is stored cleanly in Cloud Firestore for one-click Excel/CSV downloads.',
  },
] as const;

const OPERATIONS_HIGHLIGHTS = [
  {
    id: 'dispatch',
    kicker: 'Order Lifecycle Accuracy',
    title: 'Track Every Dispatch, Return & RTO Without Duplicate Rows',
    description:
      'Meesho CSV and Excel exports often repeat Sub Order entries across status updates. MeeshoLedger deduplicates strictly on Sub Order No and SKU so Delivered, Shipped, Ready to Ship, Cancelled, Customer Return, and RTO counts stay exact.',
    image: '/src/assets/images/ecommerce_dispatch_fulfillment_1797413474497.jpg',
    alt: 'Stacked e-commerce courier shipping boxes and neatly wrapped apparel packages on a sunlit limestone packing table',
  },
  {
    id: 'settlement',
    kicker: 'Multi-Tab Financial Audit',
    title: 'Reconcile Bank Payouts, Hold Balances, Ads & Platform Fees',
    description:
      'Upload multi-tab Meesho payment spreadsheets once. Separate settled payouts already received in your bank from on-hold dues while automatically subtracting campaign Ads Cost (with GST) and recovery charges.',
    image: '/src/assets/images/seller_financial_ledger_1797413471675.jpg',
    alt: 'Minimalist seller desk with aluminum laptop and linen-bound accounting ledger beside a matte pen in soft daylight',
  },
  {
    id: 'inventory',
    kicker: 'SKU Costing & Cloud History',
    title: 'Save Unit COGS per SKU & Compare Day, Week, or Month Growth',
    description:
      'Store your supplier procurement cost per SKU inside Cloud Firestore, isolate profitable versus loss-making catalog items, filter by custom dates, and export clean Excel workbooks anytime.',
    image: '/src/assets/images/cloud_inventory_archive_1797413475591.jpg',
    alt: 'Bright modern apparel fulfillment studio with organized birch shelving, folded garments, and kraft storage boxes',
  },
] as const;

const EEAT_PILLARS = [
  {
    tag: 'Experience',
    title: 'Engineered from Real Indian Marketplace Reconciliation Pain Points',
    detail:
      'Designed specifically around Meesho Seller Panel CSV and multi-sheet Excel structures—handling Reason for Credit Entry statuses, Packet IDs, and reverse shipping adjustments accurately.',
  },
  {
    tag: 'Expertise',
    title: 'Deterministic Accounting Math Across Orders, Ads & COGS',
    detail:
      'Net bank payout and per-SKU profit follow transparent accounting rules: Gross Delivered Sales minus shipping, return fees, campaign Ads GST deductions, platform claims, and procurement unit cost.',
  },
  {
    tag: 'Authoritativeness',
    title: 'Zero-Duplicate Sub Order + SKU Composite Keying',
    detail:
      'Re-uploading overlapping date ranges never inflates revenue or order counts. Every Sub Order No and SKU pair merges cleanly while preserving audit-ready batch history.',
  },
  {
    tag: 'Trustworthiness',
    title: 'Mandatory Google Auth & Strict Firestore Data Isolation',
    detail:
      'Every workspace requires verified Google Sign-In enforced by allowlist rules in Cloud Firestore, keeping seller spreadsheets, margins, and batch archives strictly private.',
  },
] as const;

const CAPABILITIES = [
  {
    number: '01',
    span: 'md:col-span-7',
    title: 'Zero-Duplicate Order & Return Ingestion',
    description:
      'Rows are keyed on Sub Order No and SKU so repeated exports never inflate sales volume or revenue. Every order is grouped automatically into Delivered, Shipped, Ready to Ship, Cancelled, Customer Return, and RTO.',
    highlight: 'Keyed on Sub Order No + SKU',
  },
  {
    number: '02',
    span: 'md:col-span-5',
    title: 'Received vs On-Hold Settlement Split',
    description:
      'Separate bank payouts already credited from settlements currently on hold or deducted so pending dues stay transparent.',
    highlight: 'Received · On Hold · Deducted',
  },
  {
    number: '03',
    span: 'md:col-span-5',
    title: 'Multi-Tab Ads & Platform Deductions',
    description:
      'Reads additional payment workbook tabs for campaign ad spend (including GST), warehouse recoveries, and platform penalties.',
    highlight: 'Orders, Payments, Ads & Charges',
  },
  {
    number: '04',
    span: 'md:col-span-7',
    title: 'Day, Week, Month Growth, SKU Margin & Cloud Sync',
    description:
      'Switch time granularities and custom date ranges in one click, store procurement unit cost (COGS) per SKU in Cloud Firestore, and export reconciled .xlsx or .csv reports.',
    highlight: 'Cloud Firestore Sync & Excel Export',
  },
] as const;

const RECONCILIATION_STEPS = [
  {
    step: '01',
    title: 'Upload Orders & Payment Workbooks',
    detail:
      'Upload your Meesho Orders CSV or Excel export alongside the Payment Excel workbook containing Order Payments, Ads Cost, and Platform Charges tabs.',
  },
  {
    step: '02',
    title: 'Automatic Deduplication & Matching',
    detail:
      'Duplicate Sub Order rows are skipped automatically while matching settlement amounts, return shipping fees, ads deductions, and recovery charges to each order and SKU.',
  },
  {
    step: '03',
    title: 'Audit Winning Catalogs, State Returns & Export',
    detail:
      'Inspect daily, weekly, monthly, or custom growth, spot winning catalogs and high-return states, enter SKU procurement costs, and export clean Excel ledgers.',
  },
] as const;

const WORKBOOK_SPECS = [
  {
    sheet: 'Orders CSV / XLSX',
    columns:
      'Sub Order No, Order Date, Catalog ID, SKU, Customer State, Listed & Discounted Price, Reason for Credit Entry',
    output: 'Unique Orders, States & Status Mix',
  },
  {
    sheet: 'Order Payments Tab',
    columns: 'Sub Order No, Sale Amount, Shipping & Return Charges, Commission, Settlement Amount',
    output: 'Received Payout vs Hold Balance',
  },
  {
    sheet: 'Ads Cost Tab',
    columns: 'Campaign Name, Ad Type, Base Amount, GST, Total Deduction, Date',
    output: 'Net Ad Spend Subtracted from Payout',
  },
  {
    sheet: 'Platform Charges Tab',
    columns: 'Charge Type, Order Reference, Description, Deduction / Claim Amount',
    output: 'Fee Audit & Final Bank Settlement',
  },
] as const;

const PROFIT_FORMULA_ROWS = [
  {
    label: 'Gross Delivered Order Sales',
    rule: 'Sum of matched order sale amounts',
    tone: 'text-slate-900',
  },
  {
    label: 'Forward & Return Shipping + RTO',
    rule: 'Deducted per Sub Order & return log',
    tone: 'text-rose-700',
  },
  {
    label: 'Ads Spend & GST Deductions',
    rule: 'Imported from workbook Ads tab',
    tone: 'text-rose-700',
  },
  {
    label: 'Platform & Recovery Charges',
    rule: 'Imported from Platform Charges tab',
    tone: 'text-rose-700',
  },
  {
    label: 'Per-SKU Procurement Cost (COGS)',
    rule: 'Your saved unit cost × delivered qty',
    tone: 'text-[#8B1E5C]',
  },
] as const;

const AEO_FAQS = [
  {
    question: 'How do Meesho sellers calculate their actual profit after returns, RTO, and ads?',
    answer:
      'Upload your Meesho Orders CSV or Excel sheet along with your multi-tab Payments workbook into MeeshoLedger CRM. The platform matches every Sub Order settlement, deducts Customer Return fees, RTO shipping, campaign Ads Cost (including GST), platform recoveries, and your saved SKU procurement cost (COGS) to report your true net bank profit.',
  },
  {
    question: 'How does MeeshoLedger identify a winning catalog versus a loss-making catalog?',
    answer:
      'MeeshoLedger aggregates order counts, delivered percentages, return/RTO rates, settlement payouts, and COGS by Catalog ID and SKU. Sellers immediately see which catalogs consistently deliver positive net margin and which ones generate high volume but lose money on returns.',
  },
  {
    question: 'Can I check which states bring the most orders and which states cause the highest returns?',
    answer:
      'Yes. MeeshoLedger reads the Customer State column from your Meesho order exports and pairs it with Day, Week, Month, and Custom date filters—so you can track regional order growth alongside state-wise Customer Return and RTO patterns.',
  },
  {
    question: 'How does the CRM prevent duplicate Sub Order entries when uploading multiple Excel sheets?',
    answer:
      'Every imported row is keyed deterministically on Sub Order No and SKU. Overlapping date exports or repeated downloads are automatically deduplicated so your total order count, bank payout received, and on-hold balances remain exact.',
  },
  {
    question: 'How can I request custom setup or team onboarding for my Meesho store?',
    answer:
      'Complete the Request a Quote form below with your store details and monthly order volume. Submitting automatically opens a pre-filled WhatsApp inquiry with our team at +91 93285 88073 for onboarding and setup assistance.',
  },
] as const;

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export function LandingPage({
  isAuthenticated,
  isAuthorized,
  userEmail,
  isSigningIn,
  authError,
  onGoogleSignIn,
  onOpenCrm,
  onSignOut,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(0);

  const [quoteForm, setQuoteForm] = useState<QuoteRequestInput>({
    fullName: '',
    storeName: '',
    phone: '',
    monthlyOrders: '500 – 2,000 orders/mo',
    goal: 'Full CRM Setup & Profit Onboarding',
    notes: '',
  });
  const [quoteErrors, setQuoteErrors] = useState<
    Partial<Record<keyof QuoteRequestInput, string>>
  >({});
  const [submittedWhatsappUrl, setSubmittedWhatsappUrl] = useState<string | null>(null);
  const hiddenWhatsappLinkRef = useRef<HTMLAnchorElement | null>(null);

  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    const canonicalUrl = window.location.origin + window.location.pathname;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalUrl;
  }, []);

  const navLinks = [
    { href: '#how-it-helps', label: 'How It Helps' },
    { href: '#eeat', label: 'Methodology' },
    { href: '#capabilities', label: 'Capabilities' },
    { href: '#faq', label: 'FAQ' },
    { href: '#quote', label: 'Request Quote' },
  ];

  const handleQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateQuoteRequest(quoteForm);
    if (!validation.valid) {
      setQuoteErrors(validation.errors);
      setSubmittedWhatsappUrl(null);
      return;
    }

    setQuoteErrors({});
    const whatsappUrl = buildWhatsappQuoteUrl(quoteForm);
    setSubmittedWhatsappUrl(whatsappUrl);

    window.setTimeout(() => {
      hiddenWhatsappLinkRef.current?.click();
    }, 40);
  };

  const renderPrimaryAction = (fullWidth = false) => {
    if (isAuthenticated && isAuthorized) {
      return (
        <motion.button
          type="button"
          whileHover={shouldReduceMotion ? undefined : { y: -1.5 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
          onClick={onOpenCrm}
          className={`inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-[#8B1E5C] hover:bg-[#73174B] rounded-xl shadow-sm transition-colors whitespace-nowrap ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <span>Open CRM Workspace</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </motion.button>
      );
    }

    return (
      <motion.button
        type="button"
        disabled={isSigningIn}
        whileHover={shouldReduceMotion ? undefined : { y: -1.5 }}
        whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
        onClick={onGoogleSignIn}
        className={`inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-xl shadow-sm transition-colors whitespace-nowrap ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <span className="w-6 h-6 rounded-md bg-white inline-flex items-center justify-center shrink-0">
          <GoogleMark />
        </span>
        <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
      </motion.button>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 flex flex-col overflow-x-clip">
      {/* 3-Zone Top Bar + Scroll Reading Hairline */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-[#8B1E5C] text-white font-sans text-xs font-bold inline-flex items-center justify-center"
            >
              M
            </span>
            <span>MeeshoLedger</span>
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:text-[#8B1E5C] transition-colors whitespace-nowrap"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-3 shrink-0">
            {isAuthenticated && isAuthorized ? (
              <>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCrm}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#8B1E5C] hover:bg-[#73174B] rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>Open CRM</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onGoogleSignIn}
                className="inline-flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <GoogleMark />
                <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-2 -mr-2 text-slate-700 hover:text-slate-900 rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Scroll Progress Indicator */}
        {!shouldReduceMotion && (
          <motion.div
            aria-hidden="true"
            style={{ scaleX }}
            className="h-[2px] bg-[#8B1E5C] origin-left"
          />
        )}

        {/* Mobile / Tablet Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-2">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2 text-sm font-medium text-slate-700 hover:text-[#8B1E5C]"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="pt-2 border-t border-slate-100 space-y-2">
              {renderPrimaryAction(true)}
              {isAuthenticated && isAuthorized && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Sign out ({userEmail})
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1 scroll-mt-20">
        {/* Hero Section */}
        <section className="relative overflow-hidden">
          {!shouldReduceMotion && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
              <motion.div
                animate={{ y: [0, -18, 0], x: [0, 12, 0] }}
                transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -top-24 -left-20 w-80 h-80 rounded-full bg-[#8B1E5C]/8 blur-3xl"
              />
              <motion.div
                animate={{ y: [0, 20, 0], x: [0, -14, 0] }}
                transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-24 right-0 w-96 h-96 rounded-full bg-rose-200/30 blur-3xl"
              />
            </div>
          )}

          <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-16 lg:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className="lg:col-span-6 space-y-6"
              >
                <p className="text-sm font-semibold text-[#8B1E5C]">
                  Built Specially for Indian Meesho Sellers
                </p>

                <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.75rem)] font-bold tracking-[-0.02em] text-slate-900 leading-[1.06] [text-wrap:balance]">
                  Know your real Meesho profit after returns, ads, and holds.
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  Built for Meesho sellers who struggle to calculate true profit from messy Excel
                  sheets. Spot winning vs loss-making catalogs, see which states drive order growth
                  and returns, and reconcile net bank settlements with zero duplicate Sub Orders.
                </p>

                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    {renderPrimaryAction(false)}
                    <a
                      href="#quote"
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-slate-400 hover:text-slate-900 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-[#8B1E5C]" aria-hidden="true" />
                      <span>Request a Quote</span>
                    </a>
                  </div>

                  {isAuthenticated && isAuthorized && userEmail && (
                    <p className="text-xs text-slate-600">
                      Signed in as{' '}
                      <strong className="font-medium text-slate-900">{userEmail}</strong>
                    </p>
                  )}

                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>
                      Google Sign-In is required to open the CRM workspace. Access is restricted to
                      approved seller accounts.
                    </span>
                  </p>

                  {authError && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg space-y-1.5"
                    >
                      <p>{authError}</p>
                      {authError.includes('Authorized Domains') && (
                        <p className="text-rose-700">
                          Open{' '}
                          <a
                            href="https://console.firebase.google.com/project/abiding-digit-54cnq/authentication/settings"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold underline hover:text-rose-900"
                          >
                            Firebase Console → Authentication → Settings → Authorized domains
                          </a>{' '}
                          and add{' '}
                          <span className="font-mono font-semibold">
                            {typeof window !== 'undefined' ? window.location.hostname : 'this domain'}
                          </span>
                          .
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
                  <span>Winning vs loss catalog audit</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>State-wise orders & returns</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>Zero-duplicate Sub Order math</span>
                </div>
              </motion.div>

              {/* Right Focal Visual + Floating Callout Cards */}
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.1, ease: EASE_OUT_EXPO }}
                className="lg:col-span-6 relative lg:px-4"
              >
                <figure className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-md">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                    <ResilientImage
                      src="/src/assets/images/hero_seller_workspace_1797413473215.jpg"
                      alt="Meesho seller workspace with laptop, neatly packed courier orders, and folded textile stock ready for profit reconciliation"
                      fallbackTitle="Seller Operations & Reconciliation Desk"
                      eager
                    />
                  </div>
                  <figcaption className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
                    <span>From packed seller dispatches to exact bank reconciliation</span>
                    <span className="font-medium text-slate-700 shrink-0">Orders + Payments</span>
                  </figcaption>
                </figure>

                {/* Desktop Floating Card 1 */}
                <motion.div
                  aria-hidden="true"
                  initial={shouldReduceMotion ? false : { opacity: 0, x: -16 }}
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1, x: 0 }
                      : { opacity: 1, x: 0, y: [0, -7, 0] }
                  }
                  transition={{
                    opacity: { duration: 0.5, delay: 0.35 },
                    x: { duration: 0.5, delay: 0.35, ease: EASE_OUT_EXPO },
                    y: { duration: 5.5, repeat: Infinity, ease: 'easeInOut' },
                  }}
                  className="hidden md:flex items-center gap-3 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-xl px-4 py-3 shadow-lg absolute -top-5 -left-2 lg:-left-4 max-w-[235px]"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#8B1E5C]/10 text-[#8B1E5C] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      Zero Duplicate Rows
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Keyed on Sub Order + SKU
                    </div>
                  </div>
                </motion.div>

                {/* Desktop Floating Card 2 */}
                <motion.div
                  aria-hidden="true"
                  initial={shouldReduceMotion ? false : { opacity: 0, x: 16 }}
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1, x: 0 }
                      : { opacity: 1, x: 0, y: [0, 7, 0] }
                  }
                  transition={{
                    opacity: { duration: 0.5, delay: 0.45 },
                    x: { duration: 0.5, delay: 0.45, ease: EASE_OUT_EXPO },
                    y: { duration: 6.2, repeat: Infinity, ease: 'easeInOut' },
                  }}
                  className="hidden md:flex items-center gap-3 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-xl px-4 py-3 shadow-lg absolute bottom-16 -right-2 lg:-right-4 max-w-[250px]"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      Catalog & State Audit
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Winning SKUs & Return Regions
                    </div>
                  </div>
                </motion.div>

                {/* Mobile Grid Fallback for Callout Cards */}
                <div className="grid grid-cols-2 gap-3 mt-4 md:hidden">
                  <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center gap-2.5">
                    <FileSpreadsheet className="w-4 h-4 text-[#8B1E5C] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">Zero Dupes</div>
                      <div className="text-[11px] text-slate-500 truncate">Sub Order + SKU</div>
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center gap-2.5">
                    <Layers className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">Catalog + State</div>
                      <div className="text-[11px] text-slate-500 truncate">Profit & Returns</div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* How Our Tool Helps Meesho Sellers Section */}
        <section
          id="how-it-helps"
          className="scroll-mt-16 border-t border-slate-200 bg-white py-14 lg:py-20"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className="lg:col-span-6 space-y-4"
              >
                <p className="text-sm font-semibold text-[#8B1E5C]">
                  How MeeshoLedger Helps Sellers
                </p>
                <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.02em] text-slate-900 [text-wrap:balance]">
                  Stop guessing your profit—see every winning catalog and high-return state clearly.
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Many Meesho sellers fulfill hundreds of daily parcels without knowing whether a
                  catalog actually earns profit after customer returns, RTO deductions, campaign ads,
                  and product cost. MeeshoLedger turns raw marketplace spreadsheets into clear
                  unit-level profit intelligence.
                </p>
              </motion.div>

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 1, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
                className="lg:col-span-6"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
                    <ResilientImage
                      src="/src/assets/images/hero_meesho_fulfillment_1797245968763.jpg"
                      alt="Indian apparel seller packing kurti and saree orders alongside laptop order reconciliation table"
                      fallbackTitle="Indian Seller Packing Desk"
                    />
                  </div>
                  <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
                    <ResilientImage
                      src="/src/assets/images/seller_reconciliation_editorial_1797246458784.jpg"
                      alt="E-commerce fulfillment team inspecting folded textile catalog inventory and shipping boxes"
                      fallbackTitle="Catalog Inventory Fulfillment"
                    />
                  </div>
                </div>
              </motion.div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SELLER_STRUGGLES_SOLVED.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.article
                    key={item.kicker}
                    initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    whileHover={shouldReduceMotion ? undefined : { y: -3 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ duration: 0.45, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                    className="bg-[#F8F9FA] border border-slate-200 hover:border-slate-300 rounded-2xl p-6 space-y-3 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#8B1E5C]/10 text-[#8B1E5C] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-semibold text-[#8B1E5C]">{item.kicker}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Visual Seller Operations Showcase */}
        <section id="operations" className="scroll-mt-16 border-t border-slate-200 py-14 lg:py-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              className="max-w-2xl space-y-3"
            >
              <p className="text-sm font-semibold text-[#8B1E5C]">
                Built for Real Seller Operations
              </p>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.02em] text-slate-900 [text-wrap:balance]">
                Clarity across dispatch volume, settlement holds, and unit economics.
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Built specifically for Meesho sellers tired of manual spreadsheet lookups across
                orders, customer returns, RTO deductions, and campaign ads invoices.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {OPERATIONS_HIGHLIGHTS.map((item, idx) => (
                <motion.article
                  key={item.id}
                  initial={shouldReduceMotion ? false : { opacity: 1, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl overflow-hidden flex flex-col transition-colors"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 border-b border-slate-200">
                    <ResilientImage
                      src={item.image}
                      alt={item.alt}
                      fallbackTitle={item.title}
                      className="transition-transform duration-500 hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col space-y-2.5">
                    <span className="text-xs font-semibold text-[#8B1E5C]">{item.kicker}</span>
                    <h3 className="font-display text-lg font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* E-E-A-T Authority & Verified Methodology Section */}
        <section id="eeat" className="scroll-mt-16 border-t border-slate-200 bg-white py-14 lg:py-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              className="max-w-2xl space-y-3"
            >
              <p className="text-sm font-semibold text-[#8B1E5C]">
                Verified E-E-A-T Accounting Architecture
              </p>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.02em] text-slate-900 [text-wrap:balance]">
                Transparent reconciliation logic built on marketplace experience and audit rigor.
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Every metric inside MeeshoLedger traces directly back to your uploaded Sub Order and
                settlement spreadsheets—with zero hidden estimates or inflated vanity counts.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {EEAT_PILLARS.map((pillar, idx) => (
                <motion.div
                  key={pillar.tag}
                  initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                  className="bg-[#F8F9FA] border border-slate-200 rounded-2xl p-6 space-y-3"
                >
                  <div className="font-mono text-xs font-semibold text-[#8B1E5C]">{pillar.tag}</div>
                  <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {pillar.detail}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities & Profit Formula Section */}
        <section id="capabilities" className="scroll-mt-16 border-t border-slate-200 py-14 lg:py-20">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className="lg:col-span-5 space-y-3"
              >
                <p className="text-sm font-semibold text-[#8B1E5C]">
                  Built for Meesho Calculations
                </p>
                <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.02em] text-slate-900 [text-wrap:balance]">
                  Every order status, hold payment, and hidden charge reconciled in one ledger.
                </h2>
                <p className="text-sm sm:text-base text-slate-600">
                  Meesho splits settlements across order tabs, ads invoices, and recovery sheets.
                  MeeshoLedger brings them together cleanly without double counting.
                </p>
              </motion.div>

              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 1, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT_EXPO }}
                className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs"
              >
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-9 h-9 rounded-lg bg-[#8B1E5C]/10 text-[#8B1E5C] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      How Your Actual Profit Is Calculated
                    </h3>
                    <p className="text-xs text-slate-500">
                      Reconciled strictly from your uploaded Meesho sheets
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {PROFIT_FORMULA_ROWS.map((row, idx) => (
                    <motion.div
                      key={row.label}
                      initial={shouldReduceMotion ? false : { opacity: 1, x: -8 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{ duration: 0.35, delay: idx * 0.05, ease: EASE_OUT_EXPO }}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-4"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-slate-400">0{idx + 1}</span>
                        <span className={`text-sm font-semibold ${row.tone}`}>{row.label}</span>
                      </div>
                      <span className="text-xs text-slate-500 pl-6 sm:pl-0 sm:text-right">
                        {row.rule}
                      </span>
                    </motion.div>
                  ))}
                </div>

                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-800">
                    Result: True Net Bank Profit & Per-SKU Margin
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <Database className="w-3.5 h-3.5 text-[#8B1E5C]" aria-hidden="true" />
                    <span>Stored per seller in Cloud Firestore</span>
                  </span>
                </div>
              </motion.div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
              {CAPABILITIES.map((item, idx) => (
                <motion.div
                  key={item.number}
                  initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  whileHover={shouldReduceMotion ? undefined : { y: -3 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.45, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                  className={`${item.span} bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-6 flex flex-col justify-between gap-5 transition-colors`}
                >
                  <div className="space-y-3">
                    <span className="font-mono text-xs font-semibold text-[#8B1E5C]">
                      {item.number}
                    </span>
                    <h3 className="font-display text-lg font-bold text-slate-900">{item.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 text-xs font-medium text-slate-700 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span>{item.highlight}</span>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Workflow + Supported Sheets */}
        <section id="reconciliation" className="scroll-mt-16 bg-white py-14 lg:py-20 border-t border-slate-200">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-6">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                className="space-y-2"
              >
                <p className="text-sm font-semibold text-[#8B1E5C]">
                  Reconciliation Workflow
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-slate-900 [text-wrap:balance]">
                  From raw Meesho Excel exports to audit-ready SKU profitability.
                </h2>
              </motion.div>

              <div className="space-y-5">
                {RECONCILIATION_STEPS.map((item, idx) => (
                  <motion.div
                    key={item.step}
                    initial={shouldReduceMotion ? false : { opacity: 1, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    whileHover={shouldReduceMotion ? undefined : { x: 4 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ duration: 0.4, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                    className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-5 space-y-1.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-[#8B1E5C]">
                        {item.step}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.detail}</p>
                  </motion.div>
                ))}
              </div>
            </div>

            <motion.div
              id="calculations"
              initial={shouldReduceMotion ? false : { opacity: 1, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
              className="scroll-mt-20 lg:col-span-7 space-y-4"
            >
              <div className="bg-[#F8F9FA] border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 sm:px-6 py-4 bg-white border-b border-slate-200">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Supported Workbook Tabs & Calculations
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Compatible with standard Meesho Seller Panel CSV and multi-sheet .xlsx exports
                  </p>
                </div>

                <div className="divide-y divide-slate-200">
                  {WORKBOOK_SPECS.map((spec) => (
                    <div
                      key={spec.sheet}
                      className="px-5 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 items-start"
                    >
                      <div className="sm:col-span-4 font-semibold text-sm text-slate-900">
                        {spec.sheet}
                      </div>
                      <div className="sm:col-span-5 text-xs text-slate-600 leading-relaxed">
                        {spec.columns}
                      </div>
                      <div className="sm:col-span-3 text-xs font-medium text-[#8B1E5C] sm:text-right">
                        {spec.output}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-900">Granular Filters</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Day, Week, Month, Custom Date Range, SKU, and Order Status filters.
                  </p>
                </div>
                <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-900">Cloud Database Tables</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Each order, payment, ad deduction, charge, and batch is stored in Firestore.
                  </p>
                </div>
                <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-900">One-Click Downloads</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Export filtered orders, SKU profitability tables, or full multi-tab Excel workbooks.
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* AEO-Friendly Seller Q&A Section */}
        <section id="faq" className="scroll-mt-16 border-t border-slate-200 py-14 lg:py-20">
          <div className="max-w-[1000px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-[#8B1E5C]">
                Direct Answers for Meesho Sellers
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-slate-900 [text-wrap:balance]">
                Frequently asked questions about Meesho profit, catalogs, and state analytics.
              </h2>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
              {AEO_FAQS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      className="w-full px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                    >
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                        {item.question}
                      </h3>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 sm:px-6 pb-5 text-sm text-slate-600 leading-relaxed">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Request a Quote Form -> WhatsApp 93285 88073 */}
        <section
          id="quote"
          className="scroll-mt-16 border-t border-slate-200 bg-white py-14 lg:py-20"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-[#8B1E5C]">Request a Quote</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-slate-900 [text-wrap:balance]">
                  Get custom CRM onboarding for your Meesho store on WhatsApp.
                </h2>
              </div>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Need workspace access for your seller team, multi-store catalog reconciliation, or
                custom state-wise return reporting? Share your requirements below and your request
                opens directly in WhatsApp with our onboarding specialist.
              </p>

              <div className="bg-[#F8F9FA] border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Direct WhatsApp Desk</div>
                    <a
                      href="https://wa.me/919328588073"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-sans text-sm font-bold tracking-tight tabular-nums text-slate-900 hover:text-[#8B1E5C] transition-colors"
                    >
                      {WHATSAPP_DISPLAY_NUMBER}
                    </a>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Share your monthly order volume and store name to receive a fast setup quote and
                  spreadsheet onboarding guide.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form
                onSubmit={handleQuoteSubmit}
                noValidate
                className="bg-[#F8F9FA] border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="quote-name" className="block text-xs font-semibold text-slate-800">
                      Full Name
                    </label>
                    <input
                      id="quote-name"
                      type="text"
                      value={quoteForm.fullName}
                      onChange={(e) =>
                        setQuoteForm((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                      placeholder="e.g. Prakash Zinzuvadiya"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                    />
                    {quoteErrors.fullName && (
                      <p role="alert" className="text-xs text-rose-700">
                        {quoteErrors.fullName}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="quote-store" className="block text-xs font-semibold text-slate-800">
                      Meesho Store / Business Name
                    </label>
                    <input
                      id="quote-store"
                      type="text"
                      value={quoteForm.storeName}
                      onChange={(e) =>
                        setQuoteForm((prev) => ({ ...prev, storeName: e.target.value }))
                      }
                      placeholder="e.g. Avni Ethnic Wear"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                    />
                    {quoteErrors.storeName && (
                      <p role="alert" className="text-xs text-rose-700">
                        {quoteErrors.storeName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="quote-phone" className="block text-xs font-semibold text-slate-800">
                      Your WhatsApp / Mobile Number
                    </label>
                    <input
                      id="quote-phone"
                      type="tel"
                      value={quoteForm.phone}
                      onChange={(e) => setQuoteForm((prev) => ({ ...prev, phone: e.target.value }))}
                      placeholder="e.g. 98765 43210"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                    />
                    {quoteErrors.phone && (
                      <p role="alert" className="text-xs text-rose-700">
                        {quoteErrors.phone}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="quote-volume"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Monthly Order Volume
                    </label>
                    <select
                      id="quote-volume"
                      value={quoteForm.monthlyOrders}
                      onChange={(e) =>
                        setQuoteForm((prev) => ({ ...prev, monthlyOrders: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                    >
                      <option value="Under 500 orders/mo">Under 500 orders / month</option>
                      <option value="500 – 2,000 orders/mo">500 – 2,000 orders / month</option>
                      <option value="2,000 – 10,000 orders/mo">2,000 – 10,000 orders / month</option>
                      <option value="10,000+ orders/mo">10,000+ orders / month</option>
                    </select>
                    {quoteErrors.monthlyOrders && (
                      <p className="text-xs text-rose-700">{quoteErrors.monthlyOrders}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="quote-goal" className="block text-xs font-semibold text-slate-800">
                    What help do you need?
                  </label>
                  <select
                    id="quote-goal"
                    value={quoteForm.goal}
                    onChange={(e) => setQuoteForm((prev) => ({ ...prev, goal: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                  >
                    <option value="Full CRM Setup & Profit Onboarding">
                      Full CRM Setup & Actual Profit Onboarding
                    </option>
                    <option value="Winning vs Loss Catalog & SKU Costing">
                      Winning vs Loss Catalog & SKU Margin Audit
                    </option>
                    <option value="State-Wise Order Growth & Return Tracking">
                      State-Wise Order Growth & Return Analytics
                    </option>
                    <option value="Multi-Account Seller Team Access">
                      Multi-Account Seller Team Workspace Access
                    </option>
                  </select>
                  {quoteErrors.goal && <p className="text-xs text-rose-700">{quoteErrors.goal}</p>}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="quote-notes" className="block text-xs font-semibold text-slate-800">
                    Additional Notes (Optional)
                  </label>
                  <textarea
                    id="quote-notes"
                    rows={3}
                    value={quoteForm.notes}
                    onChange={(e) => setQuoteForm((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder="Tell us about your catalogs, return challenges, or number of seller accounts..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#8B1E5C] hover:bg-[#73174B] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Request Quote via WhatsApp</span>
                  </button>
                  <span className="text-xs text-slate-500">
                    Redirects to WhatsApp ({WHATSAPP_DISPLAY_NUMBER})
                  </span>
                </div>

                <a
                  ref={hiddenWhatsappLinkRef}
                  href={submittedWhatsappUrl || `https://wa.me/919328588073`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sr-only"
                  tabIndex={-1}
                >
                  Open WhatsApp Quote
                </a>

                {submittedWhatsappUrl && (
                  <div
                    role="status"
                    className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-emerald-900">
                        Quote inquiry prepared for WhatsApp ({WHATSAPP_DISPLAY_NUMBER})
                      </div>
                      <p className="text-emerald-800">
                        If WhatsApp did not open automatically, click the button to send your message.
                      </p>
                    </div>
                    <a
                      href={submittedWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open WhatsApp Chat</span>
                    </a>
                  </div>
                )}
              </form>
            </div>
          </div>
        </section>

        {/* Mandatory Google Auth Access Gate Callout */}
        <section id="access" className="scroll-mt-16 py-14 lg:py-20 border-t border-slate-200">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 1, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
              className="relative overflow-hidden bg-[#0F172A] text-white rounded-2xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
            >
              {!shouldReduceMotion && (
                <motion.div
                  aria-hidden="true"
                  animate={{ x: [0, 24, 0], y: [0, -14, 0] }}
                  transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute -top-16 -right-12 w-72 h-72 rounded-full bg-[#8B1E5C]/30 blur-3xl"
                />
              )}

              <div className="relative z-10 space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-300">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Protected Seller Workspace</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] [text-wrap:balance]">
                  Sign in with your authorized Google account to open MeeshoLedger CRM.
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  All seller spreadsheets, payment settlements, and SKU cost records are isolated in
                  Firestore. Accounts outside the approved seller allowlist receive administrator
                  contact details immediately after Google verification.
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    Mandatory Google Auth
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    Database Rules Enforced
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    Zero Duplicate Imports
                  </span>
                </div>
              </div>

              <div className="relative z-10 shrink-0">
                {isAuthenticated && isAuthorized ? (
                  <motion.button
                    type="button"
                    whileHover={shouldReduceMotion ? undefined : { scale: 1.015 }}
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                    onClick={onOpenCrm}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-white bg-[#8B1E5C] hover:bg-[#73174B] rounded-xl transition-colors whitespace-nowrap"
                  >
                    <span>Enter CRM Dashboard</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    disabled={isSigningIn}
                    whileHover={shouldReduceMotion ? undefined : { scale: 1.015 }}
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                    onClick={onGoogleSignIn}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3.5 text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <GoogleMark />
                    <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
                  </motion.button>
                )}
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2.5 text-slate-700 font-semibold">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-md bg-[#8B1E5C] text-white text-[11px] font-bold inline-flex items-center justify-center"
            >
              M
            </span>
            <span className="font-display text-sm">MeeshoLedger</span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-normal text-slate-500">
              WhatsApp: {WHATSAPP_DISPLAY_NUMBER}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {navLinks.map((item) => (
              <a key={item.href} href={item.href} className="hover:text-slate-900 transition-colors">
                {item.label}
              </a>
            ))}
          </div>

          <div className="text-slate-600 font-medium">Designed by Prakash Zinzuvadiya</div>
        </div>
      </footer>
    </div>
  );
}
