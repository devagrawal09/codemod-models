import { styled as build } from 'styled-components';
const Red = build.button`color: ${({variant}) => variant ? 'red' : 'blue'};`;
const C = build(Red)`font-family: sans-serif;`;
const App = () => <Red variant="outlined" aria-label="test" />;
