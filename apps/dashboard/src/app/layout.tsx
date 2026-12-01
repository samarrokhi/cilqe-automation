import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Cilqe POD & Merchandising Control Plane',
  description: 'Spec-driven Print-on-Demand automation and HITL review dashboard.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
