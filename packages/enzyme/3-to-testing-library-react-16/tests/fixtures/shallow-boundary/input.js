import { shallow } from 'enzyme';
const wrapper = shallow(<Parent />);
wrapper.find('span').text();
