import styled from 'styled-components';
const Item = styled.button.attrs((props) => ({ type: 'button', title: (props.label || 'Go') }))`color: red`;
