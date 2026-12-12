import styled, {StyleSheetManager} from 'styled-components';
const Banner = styled.div`color: ${p => p.tone};`;
const View = () => <StyleSheetManager shouldForwardProp={(name, element) => name !== 'tone'}><Banner tone="error" /></StyleSheetManager>;
