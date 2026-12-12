import { styled } from 'styled-components';
const Item = styled.div.withConfig({
  shouldForwardProp: (prop, target) => typeof target === 'string' || prop !== 'primary',
})`color: green`;
