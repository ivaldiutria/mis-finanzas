import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary.tsx';
import { PrivacyProvider } from './contexts/PrivacyContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <FirebaseErrorBoundary>
    <PrivacyProvider>
      <App />
    </PrivacyProvider>
  </FirebaseErrorBoundary>
);
