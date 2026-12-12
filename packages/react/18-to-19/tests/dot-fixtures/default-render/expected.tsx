import { createRoot } from 'react-dom/client';
import App from './App';
const reactRootElement = <App />;
const reactRootContainer = document.getElementById('root')!;
if (!reactRootContainer) {
  throw new Error("Cannot mount React root: target container was not found.");
}
createRoot(reactRootContainer).render(reactRootElement);
