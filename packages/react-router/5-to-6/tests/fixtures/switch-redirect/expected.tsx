import { Routes, Navigate, Route } from "react-router-dom";
export const App = () => <Routes><Route path="/old" element={<Navigate to="/new" replace />} /><Route path="*" element={<Navigate to="/new" />} /></Routes>;
