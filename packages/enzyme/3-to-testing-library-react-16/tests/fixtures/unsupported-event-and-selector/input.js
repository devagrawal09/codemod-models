import { mount } from 'enzyme';
const wrapper = mount(<Parent />);
wrapper.find('div > input').simulate('change', { preventDefault, target });
wrapper.find('button').simulate('focus');
