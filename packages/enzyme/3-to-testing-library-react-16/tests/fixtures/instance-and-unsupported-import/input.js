import Enzyme, { mount } from 'enzyme';
const wrapper = mount(<Component />, { attachTo: document.body });
wrapper.find(Component).instance();
Enzyme.configure(adapter);
