import styled from 'styled-components';
export const Banner = styled('article').attrs(p => ({ tone: p.$tone, role: 'status' }))`font-weight: bold;`;
const App = () => <Banner $tone="positive" />;
