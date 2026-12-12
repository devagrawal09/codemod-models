'use client';
import base from 'styled-components';
const Button = base.button.withConfig({
  shouldForwardProp: (key, validate) => key !== 'compact' && validate(key),
})`color: red`;
