import { createRoot } from "react-dom/client";
const reactRootContainer = document.querySelector("#application");
const reactRootElement = <main />;
const reactRootContainer2 = reactRootContainer;
if (!reactRootContainer2) {
  throw new Error("Cannot mount React root: target container was not found.");
}
createRoot(reactRootContainer2).render(reactRootElement);
