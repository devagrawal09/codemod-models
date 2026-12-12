/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import Enzyme from 'enzyme';
import Adapter from '@wojtekmaj/enzyme-adapter-react-17';

Enzyme.configure({ adapter: new Adapter() });
