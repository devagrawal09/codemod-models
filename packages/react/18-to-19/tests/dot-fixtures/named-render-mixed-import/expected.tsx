import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
const portal = createPortal(<aside />, panel);
const reactRootElement = portal;
const reactRootContainer = root;
if (!reactRootContainer) {
  throw new Error("Cannot mount React root: target container was not found.");
}
createRoot(reactRootContainer).render(reactRootElement);
