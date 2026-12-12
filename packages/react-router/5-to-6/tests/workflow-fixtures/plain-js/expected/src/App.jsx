import { Routes, Route } from "react-router-dom";
export const App = () => <Routes><Route path="/about/*" element={<About />} /><Route path="/users/*" element={<Users />} /><Route path="*" element={<Home />} /></Routes>;
