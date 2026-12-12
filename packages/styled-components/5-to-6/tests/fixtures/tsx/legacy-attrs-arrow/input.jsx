import styled from 'styled-components';
const Item = styled.button.attrs({ type: 'button', title: props => props.label || 'Go' })`color: red`;
