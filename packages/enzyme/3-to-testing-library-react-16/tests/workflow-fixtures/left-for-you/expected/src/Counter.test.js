import React from 'react';
/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { shallow } from 'enzyme';
import Counter from './Counter';

it('counts', () => {
  const wrapper = shallow(<Counter />);
  wrapper.instance().increment();
  expect(wrapper.state('count')).toBe(1);
});
