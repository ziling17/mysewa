import { useNavigate, useLocation } from 'react-router-dom';
import { useState, useRef, useEffect } from 'react';
import { clearSession } from '../utils/sessionUtils';
import SignOutDialog from './SignOutDialog';
import { getUnreadCount } from '../lib/messages';
import { Building2, Building, Menu, X, ChevronDown, UserRound, Power, CalendarCheck, MessageSquare } from 'lucide-react';

// Last unread count, kept between pages so the badge shows straight away on the next page
let lastUnread = 0;

interface HeaderProps {
  mode?: string;
  onNavigate: (section: string) => void;
  activeSection: string;
  showRegister?: boolean;
  setCurrentTab?: (tab: string) => void;
  userProfile: {
    name: string;
    role: 'tenant' | 'landlord';
    score?: number;
  } | null;
  onOpenAuth?: () => void;
  onLogout?: () => void;
}

export default function Header({
  onNavigate,
  activeSection,
  userProfile,
  showRegister = true,
  setCurrentTab,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [unread, setUnread] = useState(lastUnread);

  // Unread message count (refreshed every minute and whenever messages are read or sent)
  useEffect(() => {
    if (!userProfile) { lastUnread = 0; return; }
    const load = () => getUnreadCount().then((n) => { lastUnread = n; setUnread(n); });
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener('mysewa:messages-changed', load);
    return () => {
      clearInterval(timer);
      window.removeEventListener('mysewa:messages-changed', load);
    };
  }, [userProfile?.name, userProfile?.role]);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  // Email of the signed-in account (shown under "Log out")
  const signedInEmail = (() => {
    try {
      const saved = localStorage.getItem('mysewa_session');
      return saved ? (JSON.parse(saved).email as string) : '';
    } catch {
      return '';
    }
  })();

  // Close the account menu when clicking outside it or pressing Escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) setAccountMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAccountMenuOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountMenuOpen]);
  const navigate = useNavigate();
  const location = useLocation();

  // One fixed menu per role, the same on every page
  const isLandingPage = location.pathname === '/';
  const isLandlordDashboard = location.pathname === '/landlord-dashboard';

  type NavItem = { label: string; path?: string; tab?: string };
  const navItems: NavItem[] = !userProfile
    ? []
    : [
        // Same menu for tenants and landlords; landlord tools and My rentals are in the account menu
        { label: 'Home', path: '/home' },
        { label: 'AI Smart Match', path: '/smartmatch' },
        { label: 'Map', path: '/map' },
      ];


  const isActive = (item: NavItem) => {
    if (item.tab) return isLandlordDashboard && activeSection === item.tab;
    if (item.path === '/properties') return location.pathname === '/properties' || location.pathname.startsWith('/property/');
    return location.pathname === item.path;
  };

  const goTo = (item: NavItem) => {
    setMobileMenuOpen(false);
    if (item.tab && isLandlordDashboard) setCurrentTab?.(item.tab); // switch tab in place
    else if (item.tab) navigate(item.path!, { state: { tab: item.tab } }); // open the dashboard on that tab
    else if (item.path) navigate(item.path);
  };

  const handleLogoClick = () => {
    if (userProfile) {
      navigate('/home');
    } else {
      navigate('/');
    }
  };

  // Ask first, then sign out
  const askSignOut = () => {
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    setSignOutOpen(true);
  };

  const confirmSignOut = () => {
    setSignOutOpen(false);
    clearSession();
    navigate('/');
  };

  // Everyone's account page is My Account (landlords reach their dashboard from the menu)
  const handleProfileClick = () => navigate('/tenant-dashboard');


  return (
    <header className="bg-white/95 sticky top-0 z-50 border-b border-brand-border/60 backdrop-blur-md shadow-sm transition-all duration-300">
      <nav className="flex justify-between items-center px-6 md:px-16 h-16 w-full max-w-7xl mx-auto">

        {/* Logo */}
        <div
          onClick={handleLogoClick}
          className="flex items-center gap-2 cursor-pointer group"
          id="mysewa-logo"
        >
          <div className="w-10 h-10 rounded-lg bg-brand-primary flex items-center justify-center text-white shadow-sm ring-4 ring-brand-primary/10 transition-transform group-hover:scale-105">
            <Building2 className="w-5 h-5" />
          </div>
          <span className="text-xl font-bold font-sans tracking-tight text-brand-primary">
            MySewa
          </span>
        </div>

        {/* ========================================================= */}
        {/* DESKTOP NAVIGATION CONTENT                                 */}
        {/* ========================================================= */}

        {navItems.length > 0 && (
          <div className="hidden md:flex items-center gap-8">
            {navItems.map((item) => (
              <button
                key={item.label}
                onClick={() => goTo(item)}
                aria-current={isActive(item) ? 'page' : undefined}
                className={`font-semibold text-[15px] pb-1 transition-all border-b-2 cursor-pointer ${isActive(item) ? 'text-brand-primary border-brand-primary' : 'text-brand-dark-text border-transparent hover:text-brand-primary hover:border-brand-primary/40'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* ========================================================= */}
        {/* RIGHT ACTION CORNER                                       */}
        {/* ========================================================= */}
        <div className="hidden md:flex items-center gap-4">
          {userProfile ? (
            /* AFTER LOGIN: account menu (My account / Log out) */
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen(!accountMenuOpen)}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                className="relative flex items-center gap-3 bg-brand-light-blue py-1.5 pl-3 pr-2.5 rounded-full border border-brand-border/80 cursor-pointer hover:bg-brand-primary/5 hover:border-brand-primary/30 transition-all duration-200 group"
              >
                <div className="flex flex-col text-right">
                  <span className="text-xs font-bold text-brand-dark tracking-tight group-hover:text-brand-primary transition-colors">
                    {userProfile.name}
                  </span>
                  <span className="text-[10px] text-brand-primary font-bold uppercase tracking-wider">
                    {userProfile.role === 'tenant' ? 'Tenant' : 'Landlord'}
                  </span>
                </div>
                <div
                  className="w-8 h-8 rounded-full bg-brand-primary text-white flex items-center justify-center font-semibold text-xs shadow-sm"
                  id="user-dashboard-avatar"
                >
                  {userProfile.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                {unread > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center" aria-label={`${unread} unread conversations`}>
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
                <ChevronDown className={`w-4 h-4 text-brand-dark-text transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {accountMenuOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-56 bg-white rounded-xl border border-brand-border/60 shadow-lg py-1.5 z-50 animate-fade-in">
                  <div className="px-4 py-2 border-b border-brand-border/40">
                    <p className="text-sm font-bold text-brand-dark truncate">{userProfile.name}</p>
                    <p className="text-xs text-brand-dark-text">{userProfile.role === 'tenant' ? 'Tenant account' : 'Landlord account'}</p>
                  </div>
                  <button
                    role="menuitem"
                    onClick={() => { setAccountMenuOpen(false); navigate('/messages'); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-brand-dark hover:bg-brand-light-blue cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" /> Messages
                    {unread > 0 && <span className="ml-auto text-[10px] font-bold bg-red-500 text-white rounded-full px-1.5 py-0.5">{unread}</span>}
                  </button>
                  {userProfile.role === 'landlord' && (
                    <button
                      role="menuitem"
                      onClick={() => { setAccountMenuOpen(false); navigate('/landlord-dashboard'); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-brand-dark hover:bg-brand-light-blue cursor-pointer"
                    >
                      <Building className="w-4 h-4" /> Manage properties
                    </button>
                  )}
                  <button
                    role="menuitem"
                    onClick={() => { setAccountMenuOpen(false); navigate('/rental-history'); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-brand-dark hover:bg-brand-light-blue cursor-pointer"
                  >
                    <CalendarCheck className="w-4 h-4" /> My rentals
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => { setAccountMenuOpen(false); navigate('/tenant-dashboard'); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-brand-dark hover:bg-brand-light-blue cursor-pointer"
                  >
                    <UserRound className="w-4 h-4" /> My account
                  </button>
                  <div className="border-t border-brand-border/40 my-1" />
                  <button
                    role="menuitem"
                    onClick={askSignOut}
                    title={signedInEmail}
                    className="w-full flex items-start gap-3 px-4 py-2.5 text-left hover:bg-brand-light-blue cursor-pointer"
                  >
                    <Power className="w-5 h-5 text-brand-dark-text mt-0.5 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm text-brand-dark">Sign out</span>
                      {signedInEmail && <span className="block text-xs text-brand-dark-text truncate">{signedInEmail}</span>}
                    </span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* BEFORE LOGIN ONLY: Hides entirely once authenticated */
            <>
              <button
                onClick={() => navigate('/login')}
                className="text-brand-primary font-semibold text-sm px-4 py-2 hover:bg-brand-light-blue rounded-lg transition-all cursor-pointer"
                id="header-login-btn"
              >Login</button>
              {showRegister && (
                <button
                  onClick={() => navigate('/register')}
                  className="bg-brand-primary text-white font-semibold text-sm px-5 py-2.5 rounded-lg hover:shadow-md hover:brightness-110 active:scale-95 transition-all duration-150 cursor-pointer"
                  id="header-register-btn"
                >Register</button>)}
            </>
          )}
        </div>

        {/* Mobile menu avatar/trigger */}
        <div className="md:hidden flex items-center gap-3">
          {userProfile && (
            <div
              onClick={handleProfileClick}
              className="text-xs font-bold bg-brand-light-blue text-brand-primary px-3 py-1.5 rounded-full border border-brand-border/60 cursor-pointer active:scale-95 transition-transform"
              title="Go to Dashboard"
            >
              {userProfile.name.split(' ')[0]}
            </div>
          )}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-brand-dark hover:bg-brand-light-blue rounded-lg transition-all cursor-pointer"
            id="mobile-menu-trigger"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </nav>

      {/* ========================================================= */}
      {/* MOBILE NAVIGATION DRAWERS                                 */}
      {/* ========================================================= */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-t border-brand-border/50 py-4 px-6 animate-fade-in shadow-inner">
          <div className="flex flex-col gap-4">

            {navItems.map((item) => (
              <button
                key={item.label}
                onClick={() => goTo(item)}
                className={`text-left font-bold py-1 ${isActive(item) ? 'text-brand-primary' : 'text-brand-dark hover:text-brand-primary'}`}
              >
                {item.label}
              </button>
            ))}

            {userProfile && (
              <button onClick={() => { setMobileMenuOpen(false); navigate('/messages'); }} className={`text-left font-bold py-1 flex items-center gap-2 ${location.pathname === '/messages' ? 'text-brand-primary' : 'text-brand-dark hover:text-brand-primary'}`}>
                <MessageSquare className="w-4 h-4" /> Messages
                {unread > 0 && <span className="text-[10px] font-bold bg-red-500 text-white rounded-full px-1.5 py-0.5">{unread}</span>}
              </button>
            )}
            {userProfile && (
              <button onClick={() => { setMobileMenuOpen(false); navigate('/rental-history'); }} className={`text-left font-bold py-1 flex items-center gap-2 ${location.pathname === '/rental-history' ? 'text-brand-primary' : 'text-brand-dark hover:text-brand-primary'}`}>
                <CalendarCheck className="w-4 h-4" /> My rentals
              </button>
            )}
            {userProfile?.role === 'landlord' && (
              <button onClick={() => { setMobileMenuOpen(false); navigate('/landlord-dashboard'); }} className={`text-left font-bold py-1 flex items-center gap-2 ${isLandlordDashboard ? 'text-brand-primary' : 'text-brand-dark hover:text-brand-primary'}`}>
                <Building className="w-4 h-4" /> Manage properties
              </button>
            )}

            <hr className="border-brand-border/50" />

            {/* Mobile Auth Management Footer */}
            {userProfile ? (
              /* AFTER LOGIN: account link + log out */
              <div className="flex flex-col gap-3">
                <div
                  onClick={() => { setMobileMenuOpen(false); handleProfileClick(); }}
                  className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-brand-light-blue cursor-pointer transition-colors"
                >
                  <div className="w-9 h-9 rounded-full bg-brand-primary text-white flex items-center justify-center font-bold text-xs shadow-sm">
                    {userProfile.name.split(' ').map((n: string) => n[0]).join('')}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-brand-dark">{userProfile.name}</p>
                    <p className="text-xs text-brand-primary font-semibold">My account →</p>
                  </div>
                </div>
                <button
                  onClick={askSignOut}
                  className="flex items-start gap-3 text-left py-1"
                >
                  <Power className="w-5 h-5 text-brand-dark-text mt-0.5 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm text-brand-dark">Sign out</span>
                    {signedInEmail && <span className="block text-xs text-brand-dark-text truncate">{signedInEmail}</span>}
                  </span>
                </button>
              </div>
            ) : (
              /* BEFORE LOGIN: Fallback registration block buttons */
              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => { setMobileMenuOpen(false); navigate('/login'); }}
                  className="w-full text-brand-primary font-bold text-sm bg-brand-light-blue py-2.5 rounded-lg text-center"
                  id="mobile-login-btn"
                >
                  Login
                </button>
                {showRegister && (
                  <button
                    onClick={() => { setMobileMenuOpen(false); navigate('/register'); }}
                    className="w-full bg-brand-primary text-white font-bold text-sm py-2.5 rounded-lg text-center"
                    id="mobile-register-btn"
                  >
                    Register
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {userProfile && (
        <SignOutDialog
          open={signOutOpen}
          role={userProfile.role}
          email={signedInEmail}
          onCancel={() => setSignOutOpen(false)}
          onConfirm={confirmSignOut}
        />
      )}
    </header>
  );
}