import React from 'react';
import { shallow } from 'enzyme';
import Counter from './Counter';

it('counts', () => {
  const wrapper = shallow(<Counter />);
  wrapper.instance().increment();
  expect(wrapper.state('count')).toBe(1);
});
