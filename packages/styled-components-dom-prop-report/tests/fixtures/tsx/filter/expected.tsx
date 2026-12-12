import styled, { StyleSheetManager as Sheet } from 'styled-components';
const Item = styled.div.withConfig({ shouldForwardProp: (prop, gate) => prop !== 'primary' })`color: ${p => p.primary};`;
const App = () => <Sheet stylisPlugins={[]}><Item primary="pink" /></Sheet>;
