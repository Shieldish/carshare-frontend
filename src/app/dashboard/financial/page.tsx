// src/app/dashboard/financial/page.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';
import FinancialSummaryCard from '@/app/components/financial/FinancialSummaryCard';
import type { OwnerFinancialSummary } from '@/types/financial';
import { Calendar as CalendarIcon, FilterX, ArrowRight, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, Input } from '@/app/components/ui';

export default function FinancialDashboardPage() {
  const t = useTranslations('dashboardFinancial');
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [summary, setSummary] = useState<OwnerFinancialSummary | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');

  const isOwner = user?.role === 'OWNER' || user?.role === 'ADMIN';

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.push('/login?redirect=/dashboard/financial');
      return;
    }
    const loadSummary = async () => {
      if (!isOwner) {
        setSummary(null);
        setIsLoadingSummary(false);
        return;
      }
      setIsLoadingSummary(true);
      setSummaryError(null);
      try {
        const data = await apiClient.getOwnerFinancialSummary(startDate ?? undefined, endDate ?? undefined);
        setSummary(data);
      } catch (err: unknown) {
        console.error("Error fetching summary:", err);
        setSummaryError(err instanceof Error ? err.message : t('loadSummaryError'));
      } finally {
        setIsLoadingSummary(false);
      }
    };

    loadSummary();
  }, [user, isAuthLoading, router, startDate, endDate, isOwner, t]);

  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setStartDate(e.target.value ? new Date(e.target.value) : null);
    setSelectedPeriod('custom');
  };

  const handleEndDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEndDate(e.target.value ? new Date(e.target.value) : null);
    setSelectedPeriod('custom');
  };

  const handlePeriodSelect = (period: string) => {
    setSelectedPeriod(period);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let start: Date | null = null;
    let end: Date | null = new Date(today);
    end.setHours(23, 59, 59, 999);

    switch (period) {
      case 'today':
        start = new Date(today);
        break;
      case 'last7':
        start = new Date(today);
        start.setDate(today.getDate() - 6);
        break;
      case 'last30':
        start = new Date(today);
        start.setDate(today.getDate() - 29);
        break;
      case 'month':
        start = new Date(today.getFullYear(), today.getMonth(), 1);
        break;
      case 'year':
        start = new Date(today.getFullYear(), 0, 1);
        break;
      case 'all':
      default:
        start = null;
        end = null;
        break;
    }
    setStartDate(start);
    setEndDate(end);
  };

  const clearFilters = () => {
    setStartDate(null);
    setEndDate(null);
    setSelectedPeriod('all');
  };

  const formatDateForInput = (date: Date | null): string => {
    if (!date) return '';
    return date.toISOString().split('T')[0];
  };

  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="ml-3 text-muted-foreground">{t('loading')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Filtres de Date */}
      <div className="bg-card p-4 rounded-lg shadow border border-border">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-medium text-foreground flex items-center">
            <CalendarIcon size={18} className="mr-2 text-muted-foreground"/>
            {t('periodLabel')}
          </span>

          <div className="flex flex-wrap gap-2">
            {['all', 'today', 'last7', 'last30', 'month', 'year'].map(p => (
              <button
                key={p}
                onClick={() => handlePeriodSelect(p)}
                className={`px-3 py-1.5 text-xs rounded-md font-medium transition-colors ${
                  selectedPeriod === p
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary'
                }`}
              >
                {p === 'all' ? t('periodAll') :
                 p === 'today' ? t('periodToday') :
                 p === 'last7' ? t('periodLast7') :
                 p === 'last30' ? t('periodLast30') :
                 p === 'month' ? t('periodMonth') :
                 t('periodYear')}
              </button>
            ))}
          </div>

          {/* Sur petit écran, chaque date passe sur sa propre ligne au lieu de sortir de la carte. */}
          <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
            <Input
              type="date"
              value={formatDateForInput(startDate)}
              onChange={handleStartDateChange}
              max={formatDateForInput(endDate || new Date())}
              className="min-w-0 flex-1 basis-36 py-1.5 text-small md:w-auto md:flex-none md:basis-auto"
            />
            <span className="hidden text-muted-foreground md:inline">-</span>
            <Input
              type="date"
              value={formatDateForInput(endDate)}
              onChange={handleEndDateChange}
              min={formatDateForInput(startDate)}
              max={formatDateForInput(new Date())}
              className="min-w-0 flex-1 basis-36 py-1.5 text-small md:w-auto md:flex-none md:basis-auto"
            />
          </div>

          {(startDate || endDate) && (
            <button
              onClick={clearFilters}
              className="px-3 py-1.5 text-xs rounded-md font-medium bg-muted text-muted-foreground hover:bg-destructive/10 hover:text-destructive flex items-center gap-1"
              title={t('clearFiltersTitle')}
            >
              <FilterX size={14}/> {t('clearFilters')}
            </button>
          )}
        </div>
      </div>

      {/* Résumé Financier */}
      {isOwner && (
        <FinancialSummaryCard
          summary={summary}
          isLoading={isLoadingSummary}
          error={summaryError}
        />
      )}

      {/* Actions Rapides */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button onClick={() => router.push('/dashboard/financial/revenue')} className="block w-full text-left group">
          <Card interactive className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-semibold text-foreground mb-2">{t('manageRevenueTitle')}</h3>
                <p className="text-sm text-muted-foreground">
                  {t('manageRevenueDescription')}
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
            </div>
          </Card>
        </button>

        <button onClick={() => router.push('/dashboard/financial/expenses')} className="block w-full text-left group">
          <Card interactive className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-semibold text-foreground mb-2">{t('manageExpensesTitle')}</h3>
                <p className="text-sm text-muted-foreground">
                  {t('manageExpensesDescription')}
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
            </div>
          </Card>
        </button>

        {/* V21 : où en est mon argent (séquestre, versements, compte de versement) */}
        <button onClick={() => router.push('/dashboard/financial/payouts')} className="block w-full text-left group md:col-span-2">
          <Card interactive className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-semibold text-foreground mb-2">{t('managePayoutsTitle')}</h3>
                <p className="text-sm text-muted-foreground">
                  {t('managePayoutsDescription')}
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
            </div>
          </Card>
        </button>
      </div>

      {/* Message pour non-propriétaires */}
      {!isOwner && (
        <div className="bg-muted border border-border text-muted-foreground px-4 py-3 rounded-md">
          <p className="text-sm">
            {t('nonOwnerMessage')}
          </p>
        </div>
      )}
    </div>
  );
}