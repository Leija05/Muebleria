import type { Control, FieldValues, Path, ArrayPath } from 'react-hook-form';
import { useFieldArray, useFormState } from 'react-hook-form';
import { cn } from '@lib/utils/cn';
import { Trash2, Plus, GripVertical } from 'lucide-react';
import { Button } from './Button';

interface FormFieldProps<T extends FieldValues = FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'date' | 'select' | 'textarea' | 'checkbox';
  placeholder?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  disabled?: boolean;
  helperText?: string;
  className?: string;
  min?: number;
  max?: number;
  step?: number | 'any';
}

export function FormField<T extends FieldValues = FieldValues>({
  control,
  name,
  label,
  type = 'text',
  placeholder,
  options,
  required,
  disabled,
  helperText,
  className,
  min,
  max,
  step,
}: FormFieldProps<T>) {
  return (
    <div className={cn('w-full', className)}>
      <label htmlFor={name} className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
        {label}
        {required && <span className="text-error-DEFAULT ml-1" aria-hidden="true">*</span>}
      </label>
      {type === 'select' && options ? (
        <Select
          control={control}
          name={name}
          options={options}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
        />
      ) : type === 'textarea' ? (
        <Textarea
          control={control}
          name={name}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          helperText={helperText}
        />
      ) : type === 'checkbox' ? (
        <Checkbox
          control={control}
          name={name}
          label={label}
          disabled={disabled}
        />
      ) : (
        <Input
          control={control}
          name={name}
          type={type as 'text' | 'email' | 'password' | 'number' | 'tel' | 'date'}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          helperText={helperText}
          min={min}
          max={max}
          step={step}
        />
      )}
    </div>
  );
}

interface InputProps<T extends FieldValues = FieldValues> {
  control: Control<T>;
  name: Path<T>;
  type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'date';
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  helperText?: string;
  min?: number;
  max?: number;
  step?: number | 'any';
}

export function Input<T extends FieldValues = FieldValues>({ control, name, type = 'text', placeholder, disabled, required, helperText, min, max, step }: InputProps<T>) {
  const { errors } = useFormState({ control, name });
  const fieldError = (errors as Record<string, { message?: string }>)[name as string]?.message;

  return (
    <div>
      <input
        id={name}
        {...control.register(name, {
          required: required ? 'Este campo es requerido' : undefined,
          min: min !== undefined ? { value: min, message: `Mínimo ${min}` } : undefined,
          max: max !== undefined ? { value: max, message: `Máximo ${max}` } : undefined,
        })}
        type={type}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        min={min}
        max={max}
        step={step}
        className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-xl placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:bg-neutral-100 disabled:text-neutral-500 disabled:cursor-not-allowed dark:bg-neutral-900 dark:border-neutral-600 dark:placeholder:text-neutral-500 dark:focus:ring-primary-400 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-400"
        aria-describedby={fieldError ? `${name}-error` : helperText ? `${name}-helper` : undefined}
        aria-invalid={Boolean(fieldError)}
      />
      {fieldError && (
        <p id={`${name}-error`} className="mt-1 text-xs text-red-600 dark:text-red-400">
          {fieldError}
        </p>
      )}
    </div>
  );
}

interface TextareaProps<T extends FieldValues = FieldValues> {
  control: Control<T>;
  name: Path<T>;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  helperText?: string;
}

export function Textarea<T extends FieldValues = FieldValues>({ control, name, placeholder, disabled, required, helperText }: TextareaProps<T>) {
  const { errors } = useFormState({ control, name });
  const fieldError = (errors as Record<string, { message?: string }>)[name as string]?.message;

  return (
    <div>
      <textarea
        id={name}
        {...control.register(name, { required: required ? 'Este campo es requerido' : undefined })}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-xl resize-y min-h-[80px] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:bg-neutral-100 disabled:text-neutral-500 disabled:cursor-not-allowed dark:bg-neutral-900 dark:border-neutral-600 dark:placeholder:text-neutral-500 dark:focus:ring-primary-400 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-400"
        aria-describedby={fieldError ? `${name}-error` : helperText ? `${name}-helper` : undefined}
        aria-invalid={Boolean(fieldError)}
      />
      {fieldError && (
        <p id={`${name}-error`} className="mt-1 text-xs text-red-600 dark:text-red-400">
          {fieldError}
        </p>
      )}
    </div>
  );
}

interface SelectProps<T extends FieldValues = FieldValues> {
  control: Control<T>;
  name: Path<T>;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}

export function Select<T extends FieldValues = FieldValues>({ control, name, options, placeholder, disabled, required }: SelectProps<T>) {
  const { errors } = useFormState({ control, name });
  const fieldError = (errors as Record<string, { message?: string }>)[name as string]?.message;

  return (
    <div>
      <select
        id={name}
        {...control.register(name, { required: required ? 'Este campo es requerido' : undefined })}
        disabled={disabled}
        required={required}
        aria-invalid={Boolean(fieldError)}
        aria-describedby={fieldError ? `${name}-error` : undefined}
        className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:bg-neutral-100 disabled:text-neutral-500 disabled:cursor-not-allowed dark:bg-neutral-900 dark:border-neutral-600 dark:focus:ring-primary-400 dark:disabled:bg-neutral-800"
      >
        {placeholder && <option value="" disabled>{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {fieldError && (
        <p id={`${name}-error`} className="mt-1 text-xs text-red-600 dark:text-red-400">
          {fieldError}
        </p>
      )}
    </div>
  );
}

interface CheckboxProps<T extends FieldValues = FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  disabled?: boolean;
}

export function Checkbox<T extends FieldValues = FieldValues>({ control, name, label, disabled }: CheckboxProps<T>) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={name}
        {...control.register(name)}
        type="checkbox"
        disabled={disabled}
        className="mt-0.5 h-4 w-4 text-primary-700 border-neutral-300 rounded focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed dark:border-neutral-600 dark:focus:ring-primary-400"
      />
      <label htmlFor={name} className="text-sm text-neutral-700 dark:text-neutral-300 cursor-pointer">{label}</label>
    </div>
  );
}

interface FieldArrayProps<T extends FieldValues = FieldValues> {
  control: Control<T>;
  name: ArrayPath<T>;
  render: (fields: { id: string; [key: string]: unknown }[], operations: ReturnType<typeof useFieldArray<T>>) => React.ReactNode;
  className?: string;
}

export function FieldArray<T extends FieldValues = FieldValues>({ control, name, render, className }: FieldArrayProps<T>) {
  const fieldArray = useFieldArray({ control, name });

  return (
    <div className={cn(className)}>
      {render(fieldArray.fields, fieldArray)}
    </div>
  );
}

interface FieldArrayItemProps {
  children: React.ReactNode;
  onRemove: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  className?: string;
}

export function FieldArrayItem({ children, onRemove, onMoveUp, onMoveDown, className }: FieldArrayItemProps) {
  return (
    <div className={cn('flex items-start gap-3 p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg border border-neutral-200 dark:border-neutral-700', className)}>
      <div className="flex flex-col items-center gap-1 text-neutral-400">
        <GripVertical className="h-5 w-5 cursor-grab" aria-label="Mover" />
        {onMoveUp && <button type="button" onClick={onMoveUp} className="p-1 hover:text-neutral-600" aria-label="Subir"><svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg></button>}
        {onMoveDown && <button type="button" onClick={onMoveDown} className="p-1 hover:text-neutral-600" aria-label="Bajar"><svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg></button>}
      </div>
      <div className="flex-1 min-w-0">{children}</div>
      <button
        type="button"
        onClick={onRemove}
        className="p-1 text-neutral-400 hover:text-error-DEFAULT hover:bg-error-bg dark:hover:bg-error-bgDark rounded transition-colors"
        aria-label="Eliminar"
      >
        <Trash2 className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}

interface AddFieldButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

export function AddFieldButton({ onClick, label = 'Agregar', className }: AddFieldButtonProps) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className={cn('gap-2', className)}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {label}
    </Button>
  );
}