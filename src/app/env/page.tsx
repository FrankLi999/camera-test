// app/client-page.tsx
'use client';
import { env } from 'next-runtime-env';

export default function EnvTestPage() {
  const NEXT_PUBLIC_A = env('NEXT_PUBLIC_A');
  const NEXT_PUBLIC_B = env('NEXT_PUBLIC_B');
  const NEXT_PUBLIC_C = env('NEXT_PUBLIC_C');
  const NEXT_PUBLIC_D = env('NEXT_PUBLIC_D');
  const NEXT_PUBLIC_E = env('NEXT_PUBLIC_E');
  const NEXT_PUBLIC_F = env('NEXT_PUBLIC_F');
  return (
    <main>
      <p>NEXT_PUBLIC_A: {NEXT_PUBLIC_A}</p>
      <p>NEXT_PUBLIC_B: {NEXT_PUBLIC_B}</p>
      <p>NEXT_PUBLIC_C: {NEXT_PUBLIC_C}</p>
      <p>NEXT_PUBLIC_D: {NEXT_PUBLIC_D}</p>
      <p>NEXT_PUBLIC_E: {NEXT_PUBLIC_E}</p>
      <p>NEXT_PUBLIC_F: {NEXT_PUBLIC_F}</p>
    </main>
  );
}