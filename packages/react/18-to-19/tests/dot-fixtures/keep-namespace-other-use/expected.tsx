import * as ReactDOM from "react-dom";
import { createRoot } from "react-dom/client";
const reactRootElement = element;
const reactRootContainer = root;
if (!reactRootContainer) {
  throw new Error("Cannot mount React root: target container was not found.");
}
createRoot(reactRootContainer).render(reactRootElement);
const portal = ReactDOM.createPortal(element, overlay);
