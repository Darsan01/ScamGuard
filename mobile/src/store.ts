import { create } from 'zustand';
import { AnalysisResult } from './api';
import { ThemeMode } from './theme';

type AppState = {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  latestAnalysis: AnalysisResult | null;
  setLatestAnalysis: (analysis: AnalysisResult) => void;
};

export const useAppStore = create<AppState>((set) => ({
  themeMode: 'system',
  setThemeMode: (themeMode) => set({ themeMode }),
  latestAnalysis: null,
  setLatestAnalysis: (latestAnalysis) => set({ latestAnalysis }),
}));
