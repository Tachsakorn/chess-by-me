import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { GamesScreen } from '@/ui/screens/games/GamesScreen';
import { HomeScreen } from '@/ui/screens/home/HomeScreen';
import { AnalysisScreen } from '@/ui/analysis/AnalysisScreen';
import { MirrorPlayScreen } from '@/ui/mirror/MirrorPlayScreen';
import { MirrorSetupScreen } from '@/ui/mirror/MirrorSetupScreen';
import { ReviewScreen } from '@/ui/review/ReviewScreen';
import { ConnectScreen } from '@/ui/screens/connect/ConnectScreen';
import { OpenGameScreen } from '@/ui/screens/open/OpenGameScreen';
import { ShareScreen } from '@/ui/screens/open/ShareScreen';
import { SearchScreen } from '@/ui/screens/search/SearchScreen';
import { HomeScreenGuide } from '@/ui/screens/settings/HomeScreenGuide';
import { LicensesScreen } from '@/ui/screens/settings/LicensesScreen';
import { PrivacyScreen } from '@/ui/screens/settings/PrivacyScreen';
import { SettingsScreen } from '@/ui/screens/settings/SettingsScreen';
import { RailLayout } from '@/ui/components/SideRail';
import { PublicPuzzleScreen } from '@/ui/study/PublicPuzzleScreen';
import { StudyPuzzleScreen } from '@/ui/study/StudyPuzzleScreen';
import { StudyScreen } from '@/ui/study/StudyScreen';
import { WelcomeScreen } from '@/ui/screens/welcome/WelcomeScreen';
import { ErrorScreen } from './ErrorScreen';
import { RequireAccount } from './RequireAccount';

/**
 * Every screen has a real address (BRIEF-UI section 1) so the system back button and shared
 * links work.
 */
const screens: RouteObject[] = [
  {
    path: '/',
    element: (
      <RequireAccount>
        <HomeScreen />
      </RequireAccount>
    ),
  },
  // Without an account, My Games shows the games opened from elsewhere (Fable review 1.1 B4-03).
  { path: '/games', element: <GamesScreen /> },
  { path: '/review/:gameId', element: <ReviewScreen /> },
  // The analysis board (owner, 2026-11-26): its moves in the address, ?moves=e2e4,e7e5.
  { path: '/analysis', element: <AnalysisScreen /> },
  // Mirror mode (1.4): open without an account too, where the bot plays a level.
  { path: '/mirror', element: <MirrorSetupScreen /> },
  { path: '/mirror/play', element: <MirrorPlayScreen /> },
  // Study (R2): puzzles from the reader's own mistakes. The Courses screen it replaced sent
  // readers to /courses, which now opens Study.
  { path: '/study', element: <StudyScreen /> },
  { path: '/study/:puzzleId', element: <StudyPuzzleScreen /> },
  // Public puzzles of one topic (R5), for a reader with few of their own.
  { path: '/study/practice/:topic', element: <PublicPuzzleScreen /> },
  { path: '/courses', element: <Navigate to="/study" replace /> },
  { path: '/search', element: <SearchScreen /> },
  { path: '/settings', element: <SettingsScreen /> },
  { path: '/settings/licenses', element: <LicensesScreen /> },
  { path: '/settings/privacy', element: <PrivacyScreen /> },
  { path: '/settings/home-screen', element: <HomeScreenGuide /> },
  { path: '/connect', element: <ConnectScreen /> },
  // The landing page (owner, 2026-12-19): a first visit without an account opens here.
  { path: '/welcome', element: <WelcomeScreen /> },
  // Short game addresses (1.2): chessby.me/lichess/<id>, /chesscom/<id>, /chesscom/daily/<id>.
  { path: '/lichess/:id', element: <OpenGameScreen /> },
  { path: '/chesscom/:id', element: <OpenGameScreen /> },
  { path: '/chesscom/:kind/:id', element: <OpenGameScreen /> },
  // Shared to the installed app on Android (1.2, Web Share Target in manifest.webmanifest).
  { path: '/share', element: <ShareScreen /> },
  { path: '*', element: <Navigate to="/" replace /> },
];

/** One parent without an address catches an error in any screen (Fable review A3-02). */
export const routes: RouteObject[] = [
  // The side rail of a big screen (U7) is drawn once, around every screen.
  { errorElement: <ErrorScreen />, children: [{ element: <RailLayout />, children: screens }] },
];

export function createAppRouter() {
  return createBrowserRouter(routes);
}
