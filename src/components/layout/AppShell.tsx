import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { MobileBottomNav } from './MobileBottomNav';

interface AppShellProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenNewStudent?: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ currentTab, onSelectTab, onOpenNewStudent, children }) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('tfive_sidebar_collapsed');
      if (saved !== null) return saved === 'true';
      return window.innerWidth >= 768 && window.innerWidth < 1100;
    } catch { return false; }
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('tfive_sidebar_collapsed', String(next)); } catch {}
      return next;
    });
  };

  return (
    <div className="tfive-app-shell min-h-screen flex flex-row overflow-hidden font-sans">
      <Sidebar currentTab={currentTab} onSelectTab={onSelectTab} isCollapsed={isSidebarCollapsed} onToggleCollapse={toggleSidebar} />
      <div className="tfive-main-column flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Topbar currentTab={currentTab} onSelectTab={onSelectTab} onOpenNewStudent={onOpenNewStudent} />
        <main className="tfive-main-content flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 md:p-7 lg:p-8 pb-24 md:pb-8">
          <div className="tfive-page-container w-full max-w-[1440px] mx-auto min-w-0">{children}</div>
        </main>
      </div>
      <MobileBottomNav currentTab={currentTab} onSelectTab={onSelectTab} />
    </div>
  );
};
