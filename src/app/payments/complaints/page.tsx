'use client';

import { Suspense, useEffect, useReducer, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2, MessageSquareWarning, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/apiClient';
import { apiErrorText } from '@/lib/apiErrorMessages';
import { useAuth } from '@/context/AuthContext';
import { Badge, Button, Card, Label, FieldError, FormAlert, type BadgeVariant } from '@/app/components/ui';
import { useFieldErrors, serverErrorField } from '@/lib/formErrors';
import { cn } from '@/lib/cn';
import type { Complaint, ComplaintCategory } from '@/lib/payments';

const CATEGORIES: ComplaintCategory[] = ['PAYMENT_NOT_RECOGNIZED', 'REFUND_MISSING', 'PAYOUT_MISSING', 'WRONG_AMOUNT', 'OTHER'];

const STATUS_BADGE: Record<Complaint['status'], BadgeVariant> = {
  OPEN: 'warning',
  ANSWERED: 'info',
  CLOSED: 'success',
};

type BookingOption = { id: number; label: string };

/** Réclamations sur l'argent (BRB 008/SP/2026, art. 24) : réponse sous 15 jours ouvrables. */
function ComplaintsContent() {
  const t = useTranslations('money.complaints');
  const tl = useTranslations('money.labels');
  const tf = useTranslations('forms.errors');
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } =
    useFieldErrors<'category' | 'message'>();
  const tToast = useTranslations('toast.errors');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const initialBookingId = searchParams.get('bookingId') ?? '';

  const [complaints, setComplaints] = useState<Complaint[] | null>(null);
  const [bookings, setBookings] = useState<BookingOption[]>([]);
  const [bookingId, setBookingId] = useState(initialBookingId);
  const [category, setCategory] = useState<ComplaintCategory>('PAYMENT_NOT_RECOGNIZED');
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [reloadKey, reload] = useReducer((key: number) => key + 1, 0);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.push('/login?redirect=/payments/complaints');
      return;
    }
    apiClient.get('/api/users/me/payment-complaints').then(setComplaints).catch(() => setComplaints([]));
    apiClient.get('/api/bookings/my-bookings')
      .then((data: { id: number; vehicle?: { make?: string; model?: string }; startDate: string }[]) =>
        setBookings(data.map((b) => ({ id: b.id, label: `#${b.id} — ${b.vehicle?.make ?? ''} ${b.vehicle?.model ?? ''} (${new Date(b.startDate).toLocaleDateString()})` }))))
      .catch(() => setBookings([]));
  }, [user, isAuthLoading, router, reloadKey]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();
    // Même règle que le serveur : 10 caractères au moins (avant : bouton grisé sans explication).
    if (message.trim().length < 10) {
      showErrors({ message: message.trim() ? tToast('complaintMessageTooShort') : tf('required') });
      return;
    }
    setIsSending(true);
    try {
      await apiClient.post('/api/payment-complaints', {
        bookingId: bookingId ? Number(bookingId) : null,
        category,
        message,
      });
      toast.success(t('sent'));
      setMessage('');
      reload();
    } catch (error) {
      const field = serverErrorField(error, ['category', 'message'] as const, {
        COMPLAINT_CATEGORY_REQUIRED: 'category', COMPLAINT_MESSAGE_TOO_SHORT: 'message',
      });
      const text = apiErrorText(error, tToast, t('sendError'));
      if (field) showErrors({ [field]: text });
      else showFormError(text);
    } finally {
      setIsSending(false);
    }
  };

  const bookingOptions = bookingId && !bookings.some((b) => String(b.id) === bookingId)
    ? [{ id: Number(bookingId), label: `#${bookingId}` }, ...bookings]
    : bookings;

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t('title')}</h1>
        <p className="text-muted-foreground mt-1">{t('subtitle')}</p>
      </div>

      <Card className="p-4 sm:p-6">
        <form ref={formRef} onSubmit={submit} noValidate className="space-y-4">
          <div>
            <Label htmlFor="complaint-booking">{t('booking')}</Label>
            <select
              id="complaint-booking"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="w-full h-10 rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value="">{t('noBooking')}</option>
              {bookingOptions.map((b) => (
                <option key={b.id} value={String(b.id)}>{b.label}</option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="complaint-category">{t('category')}</Label>
            <select
              id="complaint-category"
              value={category}
              onChange={(e) => { setCategory(e.target.value as ComplaintCategory); clearError('category'); }}
              {...fieldProps('category', 'complaint-category')}
              className={cn('w-full h-10 rounded-md border border-border bg-background px-3 text-sm', errors.category && 'border-destructive')}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{tl(`complaintCategories.${c}`)}</option>
              ))}
            </select>
            <FieldError fieldId="complaint-category" message={errors.category} />
          </div>
          <div>
            <Label htmlFor="complaint-message">{t('message')}</Label>
            <textarea
              id="complaint-message"
              required
              minLength={10}
              maxLength={2000}
              rows={5}
              value={message}
              onChange={(e) => { setMessage(e.target.value); clearError('message'); }}
              placeholder={t('messagePlaceholder')}
              {...fieldProps('message', 'complaint-message')}
              className={cn('w-full rounded-md border border-border bg-background px-3 py-2 text-sm', errors.message && 'border-destructive')}
            />
            <FieldError fieldId="complaint-message" message={errors.message} />
          </div>
          <p className="text-xs text-muted-foreground">{t('slaHint')}</p>
          <FormAlert message={formError} />
          <div className="flex justify-end">
            <Button type="submit" disabled={isSending}>
              {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {t('send')}
            </Button>
          </div>
        </form>
      </Card>

      <div>
        <h2 className="text-lg font-semibold text-foreground mb-3">{t('mine')}</h2>
        {!complaints && <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />}
        {complaints && complaints.length === 0 && <p className="text-sm text-muted-foreground">{t('none')}</p>}
        <div className="space-y-3">
          {complaints?.map((complaint) => (
            <Card key={complaint.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="font-medium text-foreground flex items-center gap-2">
                  <MessageSquareWarning className="w-4 h-4 text-primary shrink-0" />
                  {tl(`complaintCategories.${complaint.category}`)}
                  {complaint.bookingId && <span className="text-muted-foreground font-normal">· #{complaint.bookingId}</span>}
                </p>
                <Badge variant={STATUS_BADGE[complaint.status]}>{tl(`complaintStatuses.${complaint.status}`)}</Badge>
              </div>
              <p className="text-sm text-foreground whitespace-pre-line break-words">{complaint.message}</p>
              <p className="text-xs text-muted-foreground mt-2">
                {t('sentOn', { date: new Date(complaint.createdAt).toLocaleDateString() })}
                {complaint.status === 'OPEN' && ` · ${t('dueBy', { date: new Date(complaint.dueAt).toLocaleDateString() })}`}
              </p>
              {complaint.adminResponse && (
                <div className="mt-3 rounded-lg bg-muted p-3 text-sm">
                  <p className="font-medium text-foreground mb-1">{t('response')}</p>
                  <p className="text-foreground whitespace-pre-line break-words">{complaint.adminResponse}</p>
                </div>
              )}
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ComplaintsPage() {
  return (
    <Suspense fallback={null}>
      <ComplaintsContent />
    </Suspense>
  );
}
