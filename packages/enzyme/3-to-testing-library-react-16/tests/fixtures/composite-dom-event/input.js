import { mount } from 'enzyme';
it('keeps component event conversion for review', () => {
  const wrapper = mount(<Dropdown />);
  wrapper.find('button').simulate('click');
});
