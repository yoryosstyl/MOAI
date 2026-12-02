'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { getTotalUnreadCount } from '@/utils/messages';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { t, language, changeLanguage } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const pathname = usePathname();
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Refresh the unread-messages badge on login and on every route change.
  useEffect(() => {
    if (!user) {
      setUnreadMessages(0);
      return;
    }
    getTotalUnreadCount(user.uid)
      .then(setUnreadMessages)
      .catch((err) => console.error('Unread messages count failed:', err));
  }, [user, pathname]);

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  // Account dropdown (avatar) — closes on outside click, same pattern as NotificationBell.
  const [avatarOpen, setAvatarOpen] = useState(false);
  const avatarRef = useRef(null);
  useEffect(() => {
    function handleClickOutside(event) {
      if (avatarRef.current && !avatarRef.current.contains(event.target)) {
        setAvatarOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const publicLinks = [
    { href: '/projects', label: t('nav.projects') },
    { href: '/news', label: t('nav.news') },
    { href: '/toolkits', label: t('nav.toolkits') },
    { href: '/contact', label: t('nav.contact') },
  ];
  const isActive = (href) => pathname === href || pathname?.startsWith(`${href}/`);

  return (
    <nav className="navbar-blur sticky top-0 shadow-lg z-[100]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          {/* Logo */}
          <div className="flex items-center space-x-3">
            <Link href="/" className="flex items-center space-x-3">
              <span className="flex items-baseline space-x-1">
                <span className="text-lg font-bold text-blue-600">digital</span>
                <span className="text-2xl font-bold text-blue-600">MOAI</span>
              </span>
              <span className="text-gray-400">|</span>
            </Link>
            <a
              href="https://www.factanonverba.gr"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center"
            >
              <img
                src="/facta-non-verba-logo.png"
                alt="Facta Non Verba"
                className="h-10 w-auto cursor-pointer rounded-md"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            </a>
          </div>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-5">
            <div className="nav-pills flex items-center gap-1 rounded-full bg-gray-100 p-1 whitespace-nowrap dark:bg-gray-800/70">
              {publicLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-4 py-1.5 rounded-full text-sm transition-colors duration-300 ${
                    isActive(link.href)
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-gray-700 hover:bg-blue-600/50 hover:text-white'
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>

            {user ? (
              <>
                <Link
                  href="/messages"
                  title={t('nav.messages')}
                  className="relative text-gray-700 hover:text-blue-600 transition"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h8m-8-4h8m-9 12l-3 2V6a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H9z" />
                  </svg>
                  {unreadMessages > 0 && (
                    <span className="absolute top-0 right-0 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white transform translate-x-1/2 -translate-y-1/2 bg-red-600 rounded-full">
                      {unreadMessages > 9 ? '9+' : unreadMessages}
                    </span>
                  )}
                </Link>
                <NotificationBell />
                <div className="relative" ref={avatarRef}>
                  <button
                    onClick={() => setAvatarOpen(!avatarOpen)}
                    className="w-9 h-9 rounded-full bg-blue-600 text-white font-semibold flex items-center justify-center hover:bg-blue-700 transition"
                    aria-label="Account menu"
                  >
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </button>
                  {avatarOpen && (
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg py-1 border border-gray-100">
                      <Link
                        href="/profile"
                        onClick={() => setAvatarOpen(false)}
                        className="block px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                      >
                        {user.displayName || t('nav.profile')}
                      </Link>
                      <Link
                        href="/my-projects"
                        onClick={() => setAvatarOpen(false)}
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                      >
                        {t('nav.myProjects')}
                      </Link>
                      <div className="my-1 border-t border-gray-100"></div>
                      <button
                        onClick={handleLogout}
                        className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                      >
                        {t('nav.logout')}
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-gray-700 hover:text-blue-600 transition"
                >
                  {t('nav.login')}
                </Link>
                <Link
                  href="/signup"
                  className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition"
                >
                  {t('nav.signup')}
                </Link>
              </>
            )}

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="text-gray-700 hover:text-blue-600 transition p-2"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>

            {/* Language Switcher */}
            <div className="relative z-[99]">
              <button
                onClick={() => setLangDropdownOpen(!langDropdownOpen)}
                className="text-gray-700 hover:text-blue-600 transition flex items-center space-x-1 z-[99] text-sm"
              >
                <span>{language === 'en' ? 'EN' : 'ΕΛ'}</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {langDropdownOpen && (
                <div className="absolute right-0 mt-2 w-32 bg-white rounded-md shadow-lg py-1 z-[99]">
                  <button
                    onClick={() => {
                      changeLanguage('en');
                      setLangDropdownOpen(false);
                    }}
                    className={`block w-full text-left px-4 py-2 text-sm z-[99] ${
                      language === 'en' ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    English
                  </button>
                  <button
                    onClick={() => {
                      changeLanguage('el');
                      setLangDropdownOpen(false);
                    }}
                    className={`block w-full text-left px-4 py-2 text-sm z-[99] ${
                      language === 'el' ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Ελληνικά
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="text-gray-700 hover:text-blue-600 focus:outline-none"
            >
              <svg
                className="h-6 w-6"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                {isOpen ? (
                  <path d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {isOpen && (
          <div className="md:hidden pb-4">
            <div className="flex flex-col space-y-3">
              <Link
                href="/projects"
                className="text-gray-700 hover:text-blue-600 transition py-2"
              >
                {t('nav.projects')}
              </Link>
              <Link
                href="/news"
                className="text-gray-700 hover:text-blue-600 transition py-2"
              >
                {t('nav.news')}
              </Link>
              <Link
                href="/toolkits"
                className="text-gray-700 hover:text-blue-600 transition py-2"
              >
                {t('nav.toolkits')}
              </Link>
              <Link
                href="/contact"
                className="text-gray-700 hover:text-blue-600 transition py-2"
              >
                {t('nav.contact')}
              </Link>

              {user ? (
                <>
                  <Link
                    href="/my-projects"
                    className="text-gray-700 hover:text-blue-600 transition py-2"
                  >
                    {t('nav.myProjects')}
                  </Link>
                  <Link
                    href="/messages"
                    className="text-gray-700 hover:text-blue-600 transition py-2"
                  >
                    {t('nav.messages')}
                    {unreadMessages > 0 && ` (${unreadMessages > 9 ? '9+' : unreadMessages})`}
                  </Link>
                  <Link
                    href="/profile"
                    className="text-gray-700 hover:text-blue-600 transition py-2"
                  >
                    {user.displayName || t('nav.profile')}
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700 transition text-center"
                  >
                    {t('nav.logout')}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="text-gray-700 hover:text-blue-600 transition py-2"
                  >
                    {t('nav.login')}
                  </Link>
                  <Link
                    href="/signup"
                    className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition text-center"
                  >
                    {t('nav.signup')}
                  </Link>
                </>
              )}

              {/* Theme Toggle for Mobile */}
              <div className="pt-3 border-t border-gray-200">
                <button
                  onClick={toggleTheme}
                  className="w-full text-left text-gray-700 hover:text-blue-600 transition py-2 flex items-center gap-2"
                >
                  {theme === 'dark' ? (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                      </svg>
                      <span>{language === 'en' ? 'Light Mode' : 'Φωτεινό Θέμα'}</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                      </svg>
                      <span>{language === 'en' ? 'Dark Mode' : 'Σκοτεινό Θέμα'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Language Switcher for Mobile */}
              <div className="border-t border-gray-200">
                <button
                  onClick={() => changeLanguage(language === 'en' ? 'el' : 'en')}
                  className="w-full text-left text-gray-700 hover:text-blue-600 transition py-2"
                >
                  {language === 'en' ? 'Ελληνικά' : 'English'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
