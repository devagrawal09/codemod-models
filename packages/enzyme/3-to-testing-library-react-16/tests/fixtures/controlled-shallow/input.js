import { shallow } from 'enzyme';
const wrapper = shallow(<button onClick={() => value++}>Test</button>);
wrapper.find('button').simulate('click');
