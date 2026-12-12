import styled from 'styled-components';
import isPropValid from '@emotion/is-prop-valid';
const Item = styled('div').withConfig({
  shouldForwardProp: (p, fallback, node) => typeof node !== 'string' || fallback(p),
})`color: red`;
