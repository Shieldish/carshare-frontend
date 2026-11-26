// src/app/components/financial/ExpenseForm.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { useOnChange } from '@/hooks/useOnChange';
import { apiClient } from '@/lib/apiClient';
import type { CreateExpenseData, UpdateExpenseData, Expense, ExpenseCategory } from '@/types/financial';
import { DollarSign, Calendar, Tag, FileText, Paperclip, Loader2, Send, Car } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, Input, Label, FieldError, FormAlert } from '@/app/components/ui';
import { useFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { cn } from '@/lib/cn';

interface Vehicle {
  id: number;
  make: string;
  model: string;
  manufacturingYear: number;
}

interface ExpenseFormProps {
  expenseToEdit?: Expense | null;
  onSuccess: (expense: Expense) => void;
  onCancel?: () => void;
}

const categories: ExpenseCategory[] = [
  'FUEL', 'MAINTENANCE', 'CLEANING', 'INSURANCE', 'TAXES', 'PARKING', 'OTHER'
];

const toFormData = (expense?: Expense | null): Partial<CreateExpenseData | UpdateExpenseData> =>
  expense
    ? {
        vehicleId: expense.vehicleId,
        amount: expense.amount,
        expenseDate: expense.expenseDate,
        category: expense.category,
        description: expense.description,
        receiptUrl: expense.receiptUrl,
      }
    : { expenseDate: new Date().toISOString().split('T')[0] };

const ExpenseForm: React.FC<ExpenseFormProps> = ({ expenseToEdit, onSuccess, onCancel }) => {
  const t = useTranslations('financial');
  const tForm = useTranslations('financial.form');
  const [formData, setFormData] = useState(() => toFormData(expenseToEdit));
  const [userVehicles, setUserVehicles] = useState<Vehicle[]>([]);
  const [isLoadingVehicles, setIsLoadingVehicles] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const tf = useTranslations('forms.errors');
  const { errors, formError, showErrors, showFormError, clearError, resetErrors, formRef, fieldProps } =
    useFieldErrors<'amount' | 'expenseDate' | 'category' | 'receipt'>();
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);

  const isEditMode = !!expenseToEdit;

  useEffect(() => {
    const fetchVehicles = async () => {
      setIsLoadingVehicles(true);
      try {
        const vehiclesData = await apiClient.get('/api/users/me/vehicles');
        setUserVehicles(vehiclesData || []);
      } catch (err) {
        console.error("Erreur chargement véhicules:", err);
      } finally {
        setIsLoadingVehicles(false);
      }
    };
    fetchVehicles();
  }, []);

  useOnChange(expenseToEdit, (expense) => setFormData(toFormData(expense)));

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'amount' || name === 'vehicleId' ? (value ? Number(value) : null) : value
    }));
  };

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setReceiptFile(e.target.files[0]);
    } else {
      setReceiptFile(null);
    }
  };

  const uploadReceipt = async (): Promise<string | undefined> => {
    if (!receiptFile) return formData.receiptUrl as string | undefined;

    setIsUploadingReceipt(true);
    try {
      const result = await apiClient.uploadToCloudinary(receiptFile);
      setIsUploadingReceipt(false);
      return result.secure_url;
    } catch (err: unknown) {
      console.error("Erreur upload reçu:", err);
      showErrors({ receipt: tForm('receiptUploadError') });
      setIsUploadingReceipt(false);
      throw new Error('__receipt__');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();

    // Mêmes règles que le serveur (CreateExpenseDto) : montant positif, date passée ou du jour, catégorie.
    const found: FieldErrors<'amount' | 'expenseDate' | 'category'> = {};
    if (!formData.amount) found.amount = tf('required');
    else if (Number(formData.amount) <= 0) found.amount = tf('positiveNumber');
    if (!formData.expenseDate) found.expenseDate = tf('required');
    else if (String(formData.expenseDate).split('T')[0] > new Date().toISOString().split('T')[0]) found.expenseDate = tf('dateFuture');
    if (!formData.category) found.category = tf('choiceRequired');
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }

    setIsLoading(true);

    try {
      const receiptUrl = await uploadReceipt();
      const dataToSend = { ...formData, receiptUrl };

      let result: Expense;
      if (isEditMode && expenseToEdit) {
        result = await apiClient.updateExpense(expenseToEdit.id, dataToSend as UpdateExpenseData);
      } else {
        result = await apiClient.addExpense(dataToSend as CreateExpenseData);
      }
      onSuccess(result);
    } catch (err: unknown) {
      // L'échec de l'envoi du justificatif est déjà affiché sous son champ.
      if (!(err instanceof Error && err.message === '__receipt__')) {
        showFormError(err instanceof Error ? err.message : (isEditMode ? tForm('updateError') : tForm('addError')));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const formatDateForInput = (isoDate?: string): string => {
    if (!isoDate) return '';
    return isoDate.split('T')[0];
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4"
      onChange={(e) => { const name = (e.target as HTMLInputElement).name; if (name === 'amount' || name === 'expenseDate' || name === 'category') clearError(name); }}>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="amount">
            <DollarSign size={14} className="inline mr-1" /> {tForm('amountLabel')}
          </Label>
          <Input
            id="amount"
            name="amount"
            type="number"
            step="0.01"
            min="0.01"
            required
            value={formData.amount || ''}
            onChange={handleChange}
            invalid={!!errors.amount}
            {...fieldProps('amount')}
          />
          <FieldError fieldId="amount" message={errors.amount} />
        </div>

        <div>
          <Label htmlFor="expenseDate">
            <Calendar size={14} className="inline mr-1" /> {tForm('dateLabel')}
          </Label>
          <Input
            id="expenseDate"
            name="expenseDate"
            type="date"
            required
            value={formatDateForInput(formData.expenseDate)}
            max={new Date().toISOString().split('T')[0]}
            onChange={handleChange}
            invalid={!!errors.expenseDate}
            {...fieldProps('expenseDate')}
          />
          <FieldError fieldId="expenseDate" message={errors.expenseDate} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="category">
            <Tag size={14} className="inline mr-1" /> {tForm('categoryLabel')}
          </Label>
          <select
            id="category"
            name="category"
            required
            value={formData.category || ''}
            onChange={handleChange}
            {...fieldProps('category')}
            className={cn('w-full px-3 py-2 border border-border bg-background rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary appearance-none', errors.category && 'border-destructive focus:ring-destructive')}
          >
            <option value="" disabled>{tForm('categoryPlaceholder')}</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>{t(`categories.${cat}`)}</option>
            ))}
          </select>
          <FieldError fieldId="category" message={errors.category} />
        </div>

        <div>
          <Label htmlFor="vehicleId">
            <Car size={14} className="inline mr-1" /> {tForm('vehicleOptionalLabel')}
          </Label>
          <select
            id="vehicleId"
            name="vehicleId"
            value={formData.vehicleId || ''}
            onChange={handleChange}
            disabled={isLoadingVehicles}
            className="w-full px-3 py-2 border border-border bg-background rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
          >
            <option value="">{isLoadingVehicles ? tForm('vehicleLoading') : tForm('vehicleNone')}</option>
            {userVehicles.map(v => (
              <option key={v.id} value={v.id}>{v.make} {v.model} ({v.manufacturingYear})</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <Label htmlFor="description">
          <FileText size={14} className="inline mr-1" /> {tForm('descriptionLabel')}
        </Label>
        <textarea
          id="description"
          name="description"
          rows={2}
          value={formData.description || ''}
          onChange={handleChange}
          placeholder={tForm('descriptionPlaceholder')}
          className="w-full px-3 py-2 border border-border bg-background rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary resize-none"
        />
      </div>

      <div>
        <Label htmlFor="receipt">
          <Paperclip size={14} className="inline mr-1" /> {tForm('receiptLabel')}
        </Label>
        <input
          id="receipt"
          type="file"
          accept="image/*,.pdf"
          onChange={(e) => { handleReceiptChange(e); clearError('receipt'); }}
          {...fieldProps('receipt')}
          className="w-full text-sm text-muted-foreground file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20"
        />
        {isUploadingReceipt && <Loader2 size={16} className="animate-spin text-primary inline-block ml-2"/>}
        {formData.receiptUrl && !receiptFile && (
          <a href={formData.receiptUrl as string} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline ml-2">{tForm('viewCurrentReceipt')}</a>
        )}
        <FieldError fieldId="receipt" message={errors.receipt} />
      </div>

      <FormAlert message={formError} />

      <div className={`flex gap-4 pt-4 ${isEditMode ? 'justify-between' : 'justify-end'}`}>
        {isEditMode && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isLoading || isUploadingReceipt}>
            {tForm('cancel')}
          </Button>
        )}
        <Button type="submit" disabled={isLoading || isUploadingReceipt}>
          {isLoading || isUploadingReceipt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {isEditMode ? tForm('update') : tForm('add')}
        </Button>
      </div>
    </form>
  );
};

export default ExpenseForm;