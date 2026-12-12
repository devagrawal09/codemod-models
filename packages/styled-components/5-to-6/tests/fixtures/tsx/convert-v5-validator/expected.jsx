'use client';
import scV6IsPropValid from '@emotion/is-prop-valid';
import base from 'styled-components';
const Button = base.button.withConfig({
  shouldForwardProp: (key) => key !== 'compact' && scV6IsPropValid(key),
})`color: red`;
