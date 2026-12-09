import { useEffect, useState } from 'react';
import { Check, Copy, Mail, MessageSquare, X, Send } from 'lucide-react';
import type { EnrichedReceivable } from '../types/ops';
import { generateReminder } from '../services/dataService';
import { formatIndianDate, formatINR } from '../utils/financeCalculations';

interface FollowUpModalProps {
  receivable: EnrichedReceivable | null;
  companyName: string;
  onClose: () => void;
  onSubmit: (
    receivable: EnrichedReceivable,
    channel: 'whatsapp' | 'email',
    subject: string,
    body: string
  ) => Promise<void>;
}

export function FollowUpModal({
  receivable,
  companyName,
  onClose,
  onSubmit,
}: FollowUpModalProps) {
  const [language, setLanguage] = useState<'english' | 'hinglish'>('english');
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [subject, setSubject] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [tone, setTone] = useState<'Polite' | 'Firm' | 'Escalated'>('Polite');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!receivable) return;
    const draft = generateReminder(receivable, {
      language,
      channel,
      companyName,
    });
    setSubject(draft.subject);
    setMessageBody(draft.body);
    setTone(draft.tone);
    setCopied(false);
  }, [receivable, language, channel, companyName]);

  if (!receivable) return null;

  const handleCopy = async () => {
    const fullText =
      channel === 'email'
        ? `Subject: ${subject}\n\n${messageBody}`
        : messageBody;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(fullText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = fullText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(receivable, channel, subject, messageBody);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="followup-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2
              id="followup-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Payment Follow-Up — {receivable.partyName}
            </h2>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {receivable.invoiceNo} · Due {formatIndianDate(receivable.dueDate)} ·{' '}
              <span className="font-semibold text-slate-900">
                {formatINR(receivable.amountDue)}
              </span>
              {receivable.daysOverdue > 0 && (
                <span className="text-rose-700">
                  {' '}
                  · {receivable.daysOverdue}d overdue
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment follow-up modal"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            disabled={submitting}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Language Toggle */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setLanguage('english')}
                disabled={submitting}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  language === 'english'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hinglish')}
                disabled={submitting}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  language === 'hinglish'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hinglish
              </button>
            </div>

            {/* Channel Toggle */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setChannel('whatsapp')}
                disabled={submitting}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  channel === 'whatsapp'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel('email')}
                disabled={submitting}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  channel === 'email'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Email</span>
              </button>
            </div>
          </div>

          {/* Contact & Tone Context */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Contact: {receivable.contactPerson || 'Accounts Desk'}
              {channel === 'whatsapp' && receivable.contactPhone
                ? ` · ${receivable.contactPhone}`
                : channel === 'email' && receivable.contactEmail
                  ? ` · ${receivable.contactEmail}`
                  : ''}
            </span>
            <span>
              Tone:{' '}
              <strong
                className={
                  tone === 'Escalated'
                    ? 'text-rose-700'
                    : tone === 'Firm'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }
              >
                {tone}
              </strong>
            </span>
          </div>

          {/* Email Subject */}
          {channel === 'email' && (
            <div>
              <label
                htmlFor="reminder-subject-input"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Email Subject
              </label>
              <input
                id="reminder-subject-input"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          )}

          {/* Message Editor */}
          <div>
            <label
              htmlFor="reminder-body-textarea"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {channel === 'whatsapp'
                ? 'WhatsApp Message Preview'
                : 'Email Body Preview'}
            </label>
            <textarea
              id="reminder-body-textarea"
              rows={8}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* Last Follow-Up Badge */}
          {receivable.lastFollowUp && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
              <div className="flex items-center gap-1.5 text-slate-600">
                <span className="font-medium">Last followed up:</span>
                <span className="font-mono tabular-nums">
                  {formatIndianDate(receivable.lastFollowUp.sentAt)}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {receivable.lastFollowUp.channel === 'whatsapp' ? '💬' : '📧'}
                  {receivable.lastFollowUp.channel}
                </span>
              </div>
              {receivable.lastFollowUp.note && (
                <p className="mt-1.5 text-slate-700">{receivable.lastFollowUp.note}</p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            Close
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              disabled={submitting}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap ${
                copied
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy Message</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className={`h-4 w-4 ${submitting ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{submitting ? 'Logging…' : 'Log Follow-Up'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
