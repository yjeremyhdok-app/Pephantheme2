import { useState, useCallback, useEffect, useRef, Component, type ReactNode, type ErrorInfo } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppProvider, useAppState } from "@/hooks/use-app-state";
import { LamCongProvider } from "@/hooks/use-lam-cong";
import { ThemeProvider } from "@/hooks/use-theme";
import { LanguageProvider } from "@/hooks/use-language";
import { UIThemeProvider } from "@/hooks/use-ui-theme";
import { LocalDataProvider } from "@/hooks/use-local-data";
import { MobileLayout } from "@/components/layout/MobileLayout";
import SplashScreen from "@/components/SplashScreen";
import IntroScreen from "@/components/IntroScreen";
import { hasSeenIntro } from "@/lib/intro";
import { KEYS, userKeys } from "@/lib/storage-keys";
import { JOB_TYPES, CALC_TYPES } from "@/lib/job-types";
import JobSelection from "@/pages/JobSelection";
import LanguageSelection from "@/pages/LanguageSelection";

import TodayPage from "@/pages/today";
import HistoryPage from "@/pages/history";
import TotalsPage from "@/pages/totals";
import PrintPage from "@/pages/print";
import SettingsPage from "@/pages/settings";
import AppSettingsPage from "@/pages/app-settings";
import AdvancesPage from "@/pages/advances";
import AboutPage from "@/pages/about";
import SearchPage from "@/pages/search";
import MenuPage from "@/pages/menu";

import { AuroraBackground } from "@/components/ui/AuroraBackground";
import { DynamicIslandProvider, useDynamicIsland } from "@/components/ui/DynamicIsland";
import { NotificationProvider } from "@/components/ui/NotificationCenter";
import { TourProvider, useTour } from "@/components/ui/TourProvider";
import { lazy, Suspense } from "react";
const AIAssistantFAB = lazy(() => import("@/components/ui/AIAssistantFAB").then(m => ({ default: m.AIAssistantFAB })));

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[PEPHAN ERROR]", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: "monospace", background: "#fff", color: "#c00", minHeight: "100vh" }}>
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>⚠️ Lỗi ứng dụng</h2>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all", fontSize: 13 }}>
            {this.state.error.message}
            {"\n\n"}
            {this.state.error.stack}
          </pre>
          <button
            onClick={() => { this.setState({ error: null }); window.location.reload(); }}
            style={{ marginTop: 16, padding: "8px 16px", background: "#c00", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}
          >
            Tải lại
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const TOUR_ALLOWED_CALC_TYPES = [CALC_TYPES.KG, CALC_TYPES.SAO_HECTA];

function shouldShowTour(jobType: string | null): boolean {
  if (!jobType) return false;
  // Non-custom jobs (hái khoán, làm công): always show tour
  if (jobType === JOB_TYPES.LAM_CONG || jobType === JOB_TYPES.HAI_CA_PHE || jobType === JOB_TYPES.HAI_TIEU) return true;
  // Custom làm khoán jobs: only show if calcType is kg or sao_hecta
  try {
    const jobs: { key: string; label: string; calcType?: string }[] =
      JSON.parse(localStorage.getItem(KEYS.customJobs) || "[]");
    const job = jobs.find(j => j.key === jobType);
    if (job) {
      return TOUR_ALLOWED_CALC_TYPES.includes(job.calcType ?? "");
    }
  } catch {}
  return false;
}

function TourAutoStart() {
  const { startTour } = useTour();
  const { jobType } = useAppState();
  const startTourRef = useRef(startTour);
  startTourRef.current = startTour;

  useEffect(() => {
    const tourDone = localStorage.getItem(KEYS.tourDone) === "true";
    if (tourDone) return;
    if (!shouldShowTour(jobType)) return;
    const timer = setTimeout(() => startTourRef.current(), 1200);
    return () => clearTimeout(timer);
  }, [jobType]);
  return null;
}

function Router() {
  const { jobType } = useAppState();
  const [location] = useLocation();
  const [langSelected, setLangSelected] = useState(
    () => localStorage.getItem(KEYS.langSelected) === "true"
  );
  const [introDone, setIntroDone] = useState(() => hasSeenIntro());

  if (!langSelected) {
    return (
      <LanguageSelection onSelect={() => {
        localStorage.setItem(KEYS.langSelected, "true");
        setLangSelected(true);
      }} />
    );
  }

  if (!introDone) {
    return <IntroScreen onDone={() => setIntroDone(true)} />;
  }

  if (!jobType && location !== "/settings") {
    return <JobSelection onBackToLang={() => {
      localStorage.removeItem(KEYS.langSelected);
      setLangSelected(false);
    }} />;
  }

  return (
    <>
      <TourAutoStart />
      <MobileLayout>
        <Switch>
          <Route path="/" component={TodayPage} />
          <Route path="/history" component={HistoryPage} />
          <Route path="/totals" component={TotalsPage} />
          <Route path="/print" component={PrintPage} />
          <Route path="/advances" component={AdvancesPage} />
          <Route path="/search" component={() => <SearchPage />} />
          <Route path="/settings" component={SettingsPage} />
          <Route path="/app-settings" component={AppSettingsPage} />
          <Route path="/about" component={AboutPage} />
          <Route path="/menu" component={MenuPage} />
          <Route>
            <div className="flex items-center justify-center h-[60vh]">
              <p className="text-gray-500">Trang không tồn tại</p>
            </div>
          </Route>
        </Switch>
      </MobileLayout>
      <Suspense fallback={null}>
        <AIAssistantFAB />
      </Suspense>
    </>
  );
}

function RouterWrapper() {
  return <Router />;
}

function App() {
  const [splashDone, setSplashDone] = useState(false);
  const handleSplashDone = useCallback(() => setSplashDone(true), []);

  return (
    <ErrorBoundary>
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
                          <AuroraBackground>
                            {!splashDone ? (
                              <SplashScreen onDone={handleSplashDone} />
                            ) : (
                              <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                                <ErrorBoundary>
                                  <RouterWrapper />
                                </ErrorBoundary>
                              </WouterRouter>
                            )}
                          </AuroraBackground>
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
      <Toaster position="top-center" duration={1800} />
    </ErrorBoundary>
  );
}

export default App;
