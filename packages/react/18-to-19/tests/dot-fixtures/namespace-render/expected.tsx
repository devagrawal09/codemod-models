import { createRoot as createRoot2 } from "react-dom/client";
const createRoot = "existing binding";
const reactRootElement = "another existing binding";
const reactRootElement2 = makeElement();
const reactRootContainer = findContainer();
if (!reactRootContainer) {
  throw new Error("Cannot mount React root: target container was not found.");
}
createRoot2(reactRootContainer).render(reactRootElement2);
