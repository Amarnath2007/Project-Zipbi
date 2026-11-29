import React, { useState, useEffect, useCallback } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { zipbiApi } from '@/lib/supabase/client';

export const AdminLayout: React.FC = () => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(5);

  const fetchBadge = useCallback(async () => {
    try {
      const count = await zipbiApi.getPendingReviewCount();
      setPendingCount(count);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    fetchBadge();
    const interval = setInterval(fetchBadge, 45000);
    return () => clearInterval(interval);
  }, [fetchBadge]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Persistent Left Sidebar */}
      <Sidebar
        pendingCount={pendingCount}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen overflow-x-hidden">
        {/* Top Header */}
        <Header onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)} />

        {/* Child Page Content */}
        <main className="flex-1 px-6 sm:px-8 pb-12 pt-2">
          <Outlet context={{ refreshBadge: fetchBadge }} />
        </main>
      </div>
    </div>
  );
};
