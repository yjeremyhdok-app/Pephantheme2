/**
 * AppProviders.tsx
 * ────────────────
 * Gom toàn bộ providers vào một component duy nhất.
 * App.tsx chỉ cần wrap <AppProviders> thay vì 10 lớp lồng nhau.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppProvider } from "@/hooks/use-app-state";
import { LamCongProvider } from "@/hooks/use-lam-cong";
import { ThemeProvider } from "@/hooks/use-theme";
import { LanguageProvider } from "@/hooks/use-language";
import { UIThemeProvider } from "@/hooks/use-ui-theme";
import { LocalDataProvider } from "@/hooks/use-local-data";
import { DynamicIslandProvider } from "@/components/ui/DynamicIsland";
import { NotificationProvider } from "@/components/ui/NotificationCenter";
import { TourProvider } from "@/components/ui/TourProvider";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <UIThemeProvider>
        <LanguageProvider>
          <LocalDataProvider>
            <QueryClientProvider client={queryClient}>
              <DynamicIslandProvider>
                <NotificationProvider>
                  <TourProvider>
                    <AppProvider>
                      <LamCongProvider>
                        {children}
                      </LamCongProvider>
                    </AppProvider>
                  </TourProvider>
                </NotificationProvider>
              </DynamicIslandProvider>
            </QueryClientProvider>
          </LocalDataProvider>
        </LanguageProvider>
      </UIThemeProvider>
    </ThemeProvider>
  );
}
