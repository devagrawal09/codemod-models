import styled from 'styled-components';
const Button = styled.button.withConfig({ shouldForwardProp: prop => prop !== 'compact' })`color: red`;
