import { createRoot } from "react-dom/client";
export const App = () => <main />;
const reactRootElement = <App />;
const reactRootContainer = document.getElementById("application");
if (!reactRootContainer) {
  throw new Error("Cannot mount React root: target container was not found.");
}
createRoot(reactRootContainer).render(reactRootElement);
