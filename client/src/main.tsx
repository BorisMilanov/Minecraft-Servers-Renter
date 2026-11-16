import { createRoot } from 'react-dom/client';
import { App } from './App';
import { LanguageProvider } from './language';
import '@fontsource/russo-one/400.css';
import '@fontsource-variable/inter';
import './style.css';

createRoot(document.getElementById('root')!).render(<LanguageProvider><App /></LanguageProvider>);
