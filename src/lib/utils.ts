import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBDT(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `৳${safe.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function dhakaTodayClient(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export const BD_DISTRICTS = [
  'Dhaka',
  'Jessore',
  'Khulna',
  'Chattogram',
  'Rajshahi',
  'Sylhet',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Cumilla',
  'Narayanganj',
  'Gazipur',
  'Jhenaidah',
  'Magura',
  'Narail',
  'Satkhira',
  'Kushtia',
  'Faridpur',
  'Bogura',
  'Dinajpur',
  'Noakhali',
  'Tangail',
  'Narsingdi',
  'Brahmanbaria',
  'Pabna',
];

export const PAYMENT_METHODS = ['Cash', 'bKash', 'Nagad', 'Bank Transfer', 'Other'] as const;

export const EXPENSE_CATEGORIES = [
  'Staff Salary',
  'Rent',
  'Electricity',
  'Internet',
  'Medicine Purchase',
  'Doctor Payment',
  'Maintenance',
  'Marketing',
  'Other Expenses',
] as const;

export const INCOME_CATEGORIES = [
  'Patient Treatment Collection',
  'Doctor Visit Collection',
  'Medicine Sales',
  'Other Income',
] as const;

export const APPOINTMENT_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'ARRIVED',
  'WAITING',
  'CALLED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
