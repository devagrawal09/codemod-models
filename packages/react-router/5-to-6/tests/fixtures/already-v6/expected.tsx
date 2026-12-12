import { Routes, Route, Navigate } from "react-router-dom";
export const App = () => <Routes><Route path="/" element={<Navigate to="/new" replace />} /></Routes>;
