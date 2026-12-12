import { shallow } from 'enzyme';
it('counts static DOM', () => {
  const wrapper = shallow(<div><p className="main">Hi</p><p>Bye</p></div>);
  expect(wrapper.find('p').length).toBe(2);
  expect(wrapper.find('p.main').text()).toBe('Hi');
});
