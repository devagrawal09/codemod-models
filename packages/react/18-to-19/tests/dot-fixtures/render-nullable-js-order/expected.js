import { createRoot } from "react-dom/client";
const reactRootElement = makeElementWithEffects();
const reactRootContainer = document.getElementById(getMountId());
if (!reactRootContainer) {
  throw new Error("Cannot mount React root: target container was not found.");
}
createRoot(reactRootContainer).render(reactRootElement);
