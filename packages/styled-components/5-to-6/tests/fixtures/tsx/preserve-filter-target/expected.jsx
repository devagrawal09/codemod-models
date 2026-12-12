import styled from 'styled-components';
import isPropValid from '@emotion/is-prop-valid';
const Item = styled('div').withConfig({
  shouldForwardProp: (p, /* v6 target */ node) => typeof node !== 'string' || isPropValid(p),
})`color: red`;
