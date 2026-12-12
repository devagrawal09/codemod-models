const { mount } = require('enzyme');
it('uses a form', () => {
  const wrapper = mount(<Form />);
  wrapper.find('input[name]').simulate('change', { target: { value: 'x' } });
  wrapper.find('button').simulate('click');
});
it('edits one input', () => {
  const wrapper = mount(<form><input id="name" /><button type="button">save</button></form>);
  wrapper.find('#name').simulate('change', { target: { value: 'x' } });
  wrapper.find('button').simulate('click');
});
