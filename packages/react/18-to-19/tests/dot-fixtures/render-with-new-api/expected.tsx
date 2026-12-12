import { render } from 'react-dom';
import { createRoot } from 'react-dom/client';
createRoot(root).render(<App />);
render(<Other />, maybeSameRoot);
