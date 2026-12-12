import styled from 'styled-components';
const Item = styled.button<{ $variant: string }>`color: ${p => p.$variant};`;
const Wrapper = () => <Item $variant="green" title="ordinary" />;
