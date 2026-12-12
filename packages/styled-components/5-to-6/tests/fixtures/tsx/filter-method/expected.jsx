import scV6IsPropValid from '@emotion/is-prop-valid';
import styled from 'styled-components';
const Item = styled.div.withConfig({
  shouldForwardProp(prop) { return scV6IsPropValid(prop); },
})`color: cyan`;
