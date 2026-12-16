import { useState } from 'react';
import { Check, Copy, LogOut, Mail, RefreshCw, ShieldAlert } from 'lucide-react';
import { ADMIN_CONTACT_EMAILS } from '../utils/authAccess';

interface AccessRestrictedViewProps {
  signedInEmail?: string | null;
  signedInName?: string | null;
  isSwitchingAccount: boolean;
  authError?: string | null;
  onSwitchAccount: () => void;
  onSignOut: () => void;
}

export function AccessRestrictedView({
  signedInEmail,
  signedInName,
  isSwitchingAccount,
  authError,
  onSwitchAccount,
  onSignOut,
}: AccessRestrictedViewProps) {
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const handleCopy = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      window.setTimeout(() => {
        setCopiedEmail((curr) => (curr === email ? null : curr));
      }, 2000);
    } catch {
      // Clipboard blocked in restricted context; mailto link remains available
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 flex flex-col">
      <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900">
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-[#8B1E5C] text-white text-xs font-bold inline-flex items-center justify-center"
          >
            M
          </span>
          <span>MeeshoLedger</span>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Landing</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <h1 className="text-xl font-bold text-slate-900">
                Access Restricted — Contact Admin
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                This MeeshoLedger CRM workspace is limited to authorized seller accounts.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs space-y-1">
            <div className="text-slate-500 font-medium">Signed-in Google Account</div>
            <div className="text-sm font-semibold text-slate-900 break-all">
              {signedInEmail || 'Unknown Google Email'}
            </div>
            {signedInName && <div className="text-slate-500">{signedInName}</div>}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Contact Admin for Workspace Access
            </p>
            <div className="space-y-2.5">
              {ADMIN_CONTACT_EMAILS.map((email) => (
                <div
                  key={email}
                  className="flex items-center justify-between gap-3 px-4 py-3 bg-white border border-slate-200 rounded-xl"
                >
                  <a
                    href={`mailto:${email}?subject=MeeshoLedger%20CRM%20Access%20Request`}
                    className="inline-flex items-center gap-2.5 text-sm font-medium text-[#8B1E5C] hover:underline min-w-0 truncate"
                  >
                    <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{email}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopy(email)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0"
                  >
                    {copiedEmail === email ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg"
            >
              {authError}
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={isSwitchingAccount}
              onClick={onSwitchAccount}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#8B1E5C] hover:bg-[#73174B] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>{isSwitchingAccount ? 'Opening Google...' : 'Switch Google Account'}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
