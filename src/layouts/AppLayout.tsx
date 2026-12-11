import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/common/Navbar';
import { BottomNav } from '../components/common/BottomNav';
import { OfflineBanner } from '../components/common/OfflineBanner';
import { ToastContainer } from '../components/common/ToastContainer';

export const AppLayout: React.FC = () => {
  return (
    <div className="min-h-dvh w-full bg-slate-50 flex flex-col text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
      <div className="sticky top-0 z-30 w-full">
        <OfflineBanner />
        <Navbar />
      </div>
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]">
        <Outlet />
      </main>
      <BottomNav />
      <ToastContainer />
    </div>
  );
};
