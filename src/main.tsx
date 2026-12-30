import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

import './storefront.css';
import './season.css';
import './desktop.css';
try {
 const mode=localStorage.getItem('nkMotion')
 if(mode==='on'||mode==='off')document.documentElement.classList.add(mode==='on'?'play5':'paused5')
} catch {}
