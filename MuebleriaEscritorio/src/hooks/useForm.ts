import type { UseFormProps, UseFormReturn, FieldValues, Path } from 'react-hook-form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodSchema } from 'zod';

export function useZodForm<
  T extends FieldValues,
  TSchema extends ZodSchema<T>
>(schema: TSchema, options?: Omit<UseFormProps<T>, 'resolver'>): UseFormReturn<T> {
  return useForm<T>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: options?.defaultValues,
    ...options,
  });
}

export interface FormFieldConfig<T extends FieldValues> {
  name: Path<T>;
  label: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'date' | 'select' | 'textarea' | 'checkbox';
  placeholder?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  helperText?: string;
}

export function useFormFields<T extends FieldValues>(
  form: UseFormReturn<T>,
  fields: FormFieldConfig<T>[]
) {
  return fields.map((field) => ({
    ...field,
    ...form.register(field.name),
    error: form.formState.errors[field.name]?.message,
  }));
}