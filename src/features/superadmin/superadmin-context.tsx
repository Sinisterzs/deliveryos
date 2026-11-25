import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const THEME_STORAGE_KEY = 'deliveryos_superadmin_theme';

interface SuperAdminContextValue {
  isLightTheme: boolean;
  toggleTheme: () => void;
  surfaceClass: string;
  mutedClass: string;
  inputClass: string;
}

const SuperAdminContext = createContext<SuperAdminContextValue>({
  isLightTheme: false,
  toggleTheme: () => {},
  surfaceClass: 'border-slate-800 bg-[#111827]',
  mutedClass: 'text-slate-400',
  inputClass: 'border-slate-700 bg-[#0B1120] text-slate-100',
});

export function SuperAdminProvider({ children }: { children: ReactNode }) {
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        isLightTheme ? 'light' : 'dark',
      );
    } catch {
      // ignore storage errors
    }
  }, [isLightTheme]);

  const toggleTheme = useCallback(() => {
    setIsLightTheme((prev) => !prev);
  }, []);

  const value = useMemo<SuperAdminContextValue>(
    () => ({
      isLightTheme,
      toggleTheme,
      surfaceClass: isLightTheme
        ? 'border-slate-200 bg-white text-slate-900'
        : 'border-slate-800 bg-[#111827] text-slate-100',
      mutedClass: isLightTheme ? 'text-slate-500' : 'text-slate-400',
      inputClass: isLightTheme
        ? 'border-slate-300 bg-white text-slate-900'
        : 'border-slate-700 bg-[#0B1120] text-slate-100',
    }),
    [isLightTheme, toggleTheme],
  );

  return (
    <SuperAdminContext.Provider value={value}>
      {children}
    </SuperAdminContext.Provider>
  );
}

export function useSuperAdminContext(): SuperAdminContextValue {
  return useContext(SuperAdminContext);
}
