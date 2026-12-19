import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Bot,
  Users,
  Truck,
  Scale,
  IndianRupee,
  Sprout,
  FileBarChart2,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard:read' },
  { to: '/ai-assistant', label: 'AI Assistant', icon: Bot, perm: 'ai:use' },
  { to: '/farmers', label: 'Farmers', icon: Users, perm: 'farmers:read' },
  { to: '/supply', label: 'Sugarcane Supply', icon: Truck, perm: 'supply:read' },
  { to: '/weighments', label: 'Weighment Records', icon: Scale, perm: 'weighment:read' },
  { to: '/payments', label: 'Payments', icon: IndianRupee, perm: 'payments:read' },
  { to: '/lands', label: 'Land & Crop Management', icon: Sprout, perm: 'lands:read' },
  { to: '/reports', label: 'Reports', icon: FileBarChart2, perm: 'reports:read' },
  { to: '/employees', label: 'Factory Employees', icon: UserCog, perm: 'users:read' },
  { to: '/settings', label: 'Settings', icon: Settings, perm: 'dashboard:read' },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleItems = NAV_ITEMS.filter((item) => hasPermission(item.perm));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-cane-950 text-white">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cane-600 shadow-inner">
          <Sprout className="h-6 w-6 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold leading-tight truncate">Smart Sugar Factory</p>
          <p className="text-[11px] text-cane-300 truncate">Kopargaon, Ahilyanagar</p>
        </div>
        <button
          className="ml-auto lg:hidden rounded-lg p-1 text-cane-200 hover:bg-white/10"
          onClick={() => setSidebarOpen(false)}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-cane-700 text-white shadow-sm'
                    : 'text-cane-100/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-lg bg-white/5 px-3 py-2">
          <p className="text-xs font-semibold text-white truncate">{user?.fullName}</p>
          <p className="text-[11px] text-cane-300 truncate">
            {user?.roleDisplayName ?? user?.role.replace(/_/g, ' ')}
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-cane-100 transition hover:bg-white/10"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f8f5]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-50 w-64 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-cane-50"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 rounded-full bg-cane-50 border border-cane-200 px-3 py-1 text-xs font-medium text-cane-800">
              <MapPin className="h-3.5 w-3.5 text-cane-700" />
              <span>Kopargaon Taluka, Ahilyanagar, MH</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
              INR (₹) · MT · IST
            </span>
            <button
              onClick={() => navigate('/ai-assistant')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cane-800 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-cane-900"
            >
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
