import { Routes, Route } from "react-router-dom";
function Home() { return <h1>Home</h1>; }
function About() { return <h1>About</h1>; }
export const App = () => <Routes>
  <Route path="/" element={<Home />} />
  <Route path="/about" element={<About />} />
</Routes>;
