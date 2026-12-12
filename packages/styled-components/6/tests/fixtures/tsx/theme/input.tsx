import styled, { css as defineCSS, keyframes as animate, useTheme, ThemeProvider } from 'styled-components';
const spin = animate`to { transform: none; }`;
const segment = defineCSS`animation: ${spin};`;
const Item = styled.p`color: ${p=>p.theme.colors.accent}; ${segment}`;
const App = () => { const theme=useTheme(); return <ThemeProvider theme={theme}><Item/></ThemeProvider>; };
