import '@fontsource/hedvig-letters-sans/latin.css';
import '@fontsource/hedvig-letters-sans/latin-ext.css';
import '@fontsource/hedvig-letters-serif/latin.css';
import '@fontsource/hedvig-letters-serif/latin-ext.css';
import './styles/base.css';
import './styles/closet.css';
import './styles/dialog.css';
import './styles/looks.css';
import './styles/planning.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(<StrictMode><App /></StrictMode>);
