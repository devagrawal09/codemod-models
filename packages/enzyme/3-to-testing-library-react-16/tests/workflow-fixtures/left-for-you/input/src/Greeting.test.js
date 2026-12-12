import React from 'react';
import { mount } from 'enzyme';

it('greets', () => {
  const wrapper = mount(<h1 className="title">Hello</h1>);
  expect(wrapper.find('h1.title').text()).toBe('Hello');
  expect(wrapper.find('h1').length).toBe(1);
});
